import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import type {AgreementService} from './agreements';
import {choices,useOf,type Body,type Options} from './agreement-text';
import {malaysiaToday} from './dates';
import {DomainError} from './domain';
import {cleanImage,readOnThisComputer,type SlipReader} from './slip-reader';
import type {Charges,OrderState,StampAgent} from './stamp-agent';
import {COPY_MINOR,latePenalty,stampBy,stampDuty} from './stamp-duty';
import {tenancyFor,uuid,type Tenancy} from './tenancy-access';
export const PRACTICE_FEE=5000;
type Signed={id:string,body:Body,options:Options,signedOn:string,version:number};
type Row={id:string,route:string,status:string,copies:number,charges:Charges|null,payment_url:string|null,certificate_url:string|null,reference:string|null,stamped_on:string|null,has_picture:boolean,details_match:boolean|null,notes:string[]};
const columns="id,route,status,copies,charges,payment_url,certificate_url,reference,to_char(stamped_on,'YYYY-MM-DD') stamped_on,image_base64 IS NOT NULL has_picture,details_match,notes";
const plain=(s:string)=>s.toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1');
/**
 * Stamping a signed agreement. Two ways: do it yourself in MyTax with every answer prepared, or send it to a stamping agent.
 * In the local preview a practice agent runs the same steps. It contacts nobody and its certificate says it is not real.
 */
export class StampingService{
 constructor(private db:DatabasePort,private agreements:AgreementService,private agent:StampAgent|null,private practice:boolean,private today:()=>string=malaysiaToday,private read:SlipReader=readOnThisComputer){}
 private event(tx:QueryPort,tid:string,actor:string|null,action:string,detail:string){return tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,action,detail])}
 private async signed(tx:QueryPort,tid:string):Promise<Signed|null>{const a=(await tx.query("SELECT id,body,options,version,to_char(signed_on,'YYYY-MM-DD') signed_on FROM agreements WHERE tenancy_id=$1 AND status='signed'",[tid])).rows[0];return a?{id:a.id,body:JSON.parse(a.body),options:a.options,signedOn:a.signed_on,version:a.version}:null}
 private async row(tx:QueryPort,agreementId:string):Promise<Row|undefined>{return (await tx.query(`SELECT ${columns} FROM stampings WHERE agreement_id=$1`,[agreementId])).rows[0]}
 private estimate(a:Signed,copies:number):Charges{const f=a.body.facts,{duty}=stampDuty(a.body.average??f.rent,f.start,f.last),penalty=latePenalty(duty,a.signedOn,this.today()),c=copies*COPY_MINOR;return {duty,penalty,copies:c,fee:0,total:duty+penalty+c}}
 async view(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),a=await this.signed(this.db,tid);if(!a)return {side:t.side,signed:false as const};
  const f=a.body.facts,s=await this.row(this.db,a.id),calc=stampDuty(a.body.average??f.rent,f.start,f.last);
  // MyTax writes dates as day/month/year and needs the names as signed.
  const names=Object.fromEntries((await this.db.query('SELECT side,full_name FROM agreement_signatures WHERE agreement_id=$1',[a.id])).rows.map(r=>[r.side,r.full_name])),dmy=(iso:string)=>iso.split('-').reverse().join('/');
  return {side:t.side,signed:true as const,agreementId:a.id,signedOn:a.signedOn,stampBy:stampBy(a.signedOn),today:this.today(),calc,estimate:this.estimate(a,0),copyMinor:COPY_MINOR,dutyPayer:a.options.dutyPayer,
   agent:this.practice?{name:'Practice agent',practice:true,fee:PRACTICE_FEE}:this.agent?{name:this.agent.name,practice:false,fee:null}:null,
   form:[
    {part:'General',rows:[['Type of stamping','Permohonan Penyeteman','Sewa / Pajakan'],['Document name','Nama Surat Cara','Perjanjian Sewa'],['Date signed','Tarikh Surat Cara',dmy(a.signedOn)]]},
    {part:'Part A: the people',rows:[['Landlord','Tuan Tanah',f.owner||names.landlord],['Tenant','Penyewa',names.tenant]]},
    {part:'Part B: rent and term',rows:[['Description','Deskripsi Surat Cara','Perjanjian Sewa / Pajakan - Bayaran Sewa Tetap Dalam Tempoh Penyewaan'],['Start date','Tarikh Mula',dmy(f.start)],['End date','Tarikh Tamat',dmy(f.last)],[a.body.average?'Average for each month':'Rent each month','Amaun Sewa',((a.body.average??f.rent)/100).toFixed(2)]]},
    {part:'Part C: the home',rows:[['Address','Alamat Harta',f.address],['Type of property','Jenis Harta',useOf(f.kind)==='business'?'Komersial':'Kediaman'],['Building','Jenis Bangunan',f.kind],['Furniture','Perabot',choices.furnishing[a.options.furnishing]]]},
   ],
   stamping:s?{...s,agreementId:undefined}:null};
 }
 private async start<T>(actor:string,tid:string,fn:(tx:QueryPort,t:Tenancy,a:Signed,s?:Row)=>Promise<T>){return this.db.transaction(async tx=>{const t=await tenancyFor(tx,actor,tid,true),a=await this.signed(tx,tid);if(!a)throw new DomainError(409,'Both people sign the agreement before it is stamped');return fn(tx,t,a,await this.row(tx,a.id))})}
 /** After doing it in MyTax: keep the certificate number and picture, and compare them. */
 async record(actor:string,tid:string,body:unknown){
  const x=z.object({reference:z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{7,29}$/,'Enter the adjudication number as shown on the certificate'),stampedOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),imageBase64:z.string()}).strict().parse(body);
  await tenancyFor(this.db,actor,tid);const png=await cleanImage(x.imageBase64),text=await this.read(png).then(r=>r.text,()=>'');
  return this.start(actor,tid,async(tx,t,a,s)=>{
   if(x.stampedOn>this.today()||x.stampedOn<a.signedOn)throw new DomainError(422,'The stamping date must be from the signing date to today');
   if(s?.route==='agent'&&s.status!=='cancelled')throw new DomainError(409,'This agreement is already with the stamping agent');if(s?.details_match)throw new DomainError(409,'The stamping is already recorded');
   const {duty}=this.estimate(a,0),notes:string[]=[],amount=(duty/100).toFixed(2);
   if(![text,text.replace(/O0|0O/g,'0')].some(t=>plain(t).includes(plain(x.reference))))notes.push('The certificate number could not be found on the picture');
   if(!text.replace(/[,\s]/g,'').includes(amount))notes.push(`The expected duty of RM ${amount} could not be found on the picture`);
   if((await tx.query('SELECT 1 FROM stampings WHERE reference=$1 AND agreement_id<>$2',[x.reference,a.id])).rows.length)throw new DomainError(409,'This certificate number is already used for another agreement');
   await tx.query(`INSERT INTO stampings(id,agreement_id,route,requested_by,status,reference,stamped_on,image_base64,details_match,notes) VALUES($1,$2,'self',$3,'stamped',$4,$5,$6,$7,$8)
    ON CONFLICT(agreement_id) DO UPDATE SET route='self',requested_by=EXCLUDED.requested_by,status='stamped',copies=0,charges=NULL,payment_url=NULL,certificate_url=NULL,reference=EXCLUDED.reference,stamped_on=EXCLUDED.stamped_on,image_base64=EXCLUDED.image_base64,details_match=EXCLUDED.details_match,notes=EXCLUDED.notes,updated_at=now()`,[randomUUID(),a.id,actor,x.reference,x.stampedOn,png.toString('base64'),!notes.length,JSON.stringify(notes)]);
   await this.event(tx,t.id,actor,'Stamp certificate added',notes.length?'Some details need a look.':'The number and duty match the picture. LHDN has not confirmed it to us.');return {matches:!notes.length,notes};
  });
 }
 private order(a:Signed,id:string,copies:number){const f=a.body.facts;return {reference:'RT-'+id,agreementDate:a.signedOn,rent:f.rent,start:f.start,last:f.last,copies}}
 private needAgent(){if(!this.practice&&!this.agent)throw new DomainError(409,'No stamping agent is connected yet. Use the MyTax steps.')}
 async quote(actor:string,tid:string,body:unknown){
  const {copies}=z.object({copies:z.number().int().min(0).max(10)}).strict().parse(body);await tenancyFor(this.db,actor,tid);this.needAgent();const a=await this.signed(this.db,tid);if(!a)throw new DomainError(409,'Both people sign the agreement before it is stamped');
  if(this.practice){const e=this.estimate(a,copies);return {...e,fee:PRACTICE_FEE,total:e.total+PRACTICE_FEE}}return this.agent!.quote(this.order(a,randomUUID(),copies));
 }
 /** Saved first, then sent, with one fixed reference. A retry after a lost answer finds the same order and never makes a second one. */
 async send(user:{id:string,email:string},tid:string,body:unknown){
  const {copies}=z.object({copies:z.number().int().min(0).max(10),agree:z.literal(true)}).strict().parse(body);this.needAgent();
  const {a,s}=await this.start(user.id,tid,async(tx,t,a,s)=>{
   if(s&&!['cancelled','sending'].includes(s.status))throw new DomainError(409,s.status==='stamped'?'This agreement is already stamped':'This agreement is already with the stamping agent');
   if(s?.status==='sending')return {a,s};
   if(s)await tx.query('DELETE FROM stampings WHERE id=$1',[s.id]);const id=randomUUID();await tx.query("INSERT INTO stampings(id,agreement_id,route,requested_by,status,copies) VALUES($1,$2,'agent',$3,'sending',$4)",[id,a.id,user.id,copies]);
   await this.event(tx,t.id,user.id,'Sent for stamping',this.practice?'Practice agent. Nothing left this computer.':`Sent to ${this.agent!.name}.`);return {a,s:(await this.row(tx,a.id))!};
  });
  let o:OrderState;
  if(this.practice){const e=this.estimate(a,s.copies);o={status:'awaiting_payment',charges:{...e,fee:PRACTICE_FEE,total:e.total+PRACTICE_FEE},paymentUrl:null,certificateUrl:null,adjudicationNo:null}}
  else{
   const name=(await this.db.query('SELECT full_name FROM agreement_signatures WHERE agreement_id=$1 AND user_id=$2',[a.id,user.id])).rows[0].full_name,{bytes}=await this.agreements.pdf(user.id,a.id,false);
   try{o=await this.agent!.create({...this.order(a,s.id,s.copies),customer:{name,email:user.email},pdf:bytes})}catch(e){if(e instanceof DomainError&&e.status===422)await this.db.query("DELETE FROM stampings WHERE id=$1 AND status='sending'",[s.id]);throw e}
  }
  await this.save(s.id,o);return {status:o.status};
 }
 private async save(id:string,o:OrderState,image?:Buffer){
  await this.db.transaction(async tx=>{
   const s=(await tx.query('SELECT s.status,s.route,a.tenancy_id FROM stampings s JOIN agreements a ON a.id=s.agreement_id WHERE s.id=$1 FOR UPDATE OF s',[id])).rows[0];if(!s||s.route!=='agent'||s.status==='stamped'&&o.status!=='stamped')return;
   await tx.query("UPDATE stampings SET status=$2,charges=$3,payment_url=$4,certificate_url=$5,reference=$6,stamped_on=CASE WHEN $2='stamped' THEN COALESCE(stamped_on,$7::date) END,image_base64=COALESCE($8,image_base64),updated_at=now() WHERE id=$1",[id,o.status,JSON.stringify(o.charges),o.paymentUrl,o.certificateUrl,o.adjudicationNo,this.today(),image?.toString('base64')||null]);
   if(s.status!=='stamped'&&o.status==='stamped')await this.event(tx,s.tenancy_id,null,'Agreement stamped',this.practice?'Practice only. No duty was paid to LHDN.':`Reported by ${this.agent!.name}.`);
  });
 }
 /** Asks the agent for the latest state. The practice agent moves one step each time. */
 async refresh(actor:string,tid:string){
  await tenancyFor(this.db,actor,tid);const a=await this.signed(this.db,tid),s=a&&await this.row(this.db,a.id);if(!s||s.route!=='agent'||['stamped','cancelled','sending'].includes(s.status))return {status:s?.status||null};
  if(!this.practice){this.needAgent();const o=await this.agent!.find('RT-'+s.id);await this.save(s.id,o);return {status:o.status}}
  if(s.status!=='processing')return {status:s.status};
  const reference='PRACTICE'+s.id.replace(/-/g,'').slice(0,8).toUpperCase(),o:OrderState={status:'stamped',charges:s.charges!,paymentUrl:null,certificateUrl:null,adjudicationNo:reference};
  await this.save(s.id,o,await sharp(Buffer.from(practiceCertificate({reference,signedOn:a!.signedOn,duty:s.charges!.duty}))).png().toBuffer());return {status:o.status};
 }
 async practicePay(actor:string,tid:string){
  if(!this.practice)throw new DomainError(404,'Record not available');await tenancyFor(this.db,actor,tid);const a=await this.signed(this.db,tid),s=a&&await this.row(this.db,a.id);if(s?.status!=='awaiting_payment')throw new DomainError(409,'There is nothing to pay');
  await this.save(s.id,{status:'processing',charges:s.charges!,paymentUrl:null,certificateUrl:null,adjudicationNo:null});return {status:'processing'};
 }
 async fromAgent(reference:string){const id=reference.replace(/^RT-/,'');if(!this.agent||!uuid.safeParse(id).success||!(await this.db.query("SELECT 1 FROM stampings WHERE id=$1 AND route='agent'",[id])).rows.length)return;await this.save(id,await this.agent.find(reference))}
 async picture(actor:string,tid:string){await tenancyFor(this.db,actor,tid);const a=await this.signed(this.db,tid),r=a&&(await this.db.query('SELECT image_base64 i FROM stampings WHERE agreement_id=$1',[a.id])).rows[0];if(!r?.i)throw new DomainError(404,'Certificate not available');return Buffer.from(r.i,'base64')}
}
/** A made-up certificate for the preview. It does not copy LHDN's design. */
export function practiceCertificate(x:{reference:string,signedOn:string,duty:number}){
 const row=(y:number,k:string,v:string)=>`<text x="50" y="${y}" font-size="24" fill="#717171">${k}</text><text x="50" y="${y+40}" font-size="32" fill="#222">${v}</text>`;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="620" font-family="Arial,Helvetica,DejaVu Sans,sans-serif"><rect width="800" height="620" fill="#fff"/><text x="50" y="80" font-size="34" font-weight="bold" fill="#222">Practice stamp record</text><text x="50" y="130" font-size="24" fill="#8a5a00">Not real. Not issued by LHDN. No duty was paid.</text>${row(220,'Number',x.reference)}${row(340,'Agreement signed',x.signedOn)}${row(460,'Stamp duty','RM '+(x.duty/100).toFixed(2))}</svg>`;
}
