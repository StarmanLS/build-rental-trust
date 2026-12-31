// Adds a clearly fictional demo account for each side of a tenancy, then stops. npm run demo adds them and opens the preview.
// It creates new people and records only. Existing records are never changed.
import {createHash,randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {openDatabase,openPostgres} from '../server/db';
import {malaysiaToday} from '../server/dates';
import {AgreementService} from '../server/agreements';
import {defaults} from '../server/agreement-text';
import {StampingService} from '../server/stamping';
import {DepositService} from '../server/deposits';
import {RenewalService} from '../server/renewals';
import {RentalService} from '../server/domain';
import {moveInFor,recordHash,saveVersion} from '../server/handover';
import {homeTemplate} from '../server/home-template';
import {buildings,outsidePhoto} from './demo-buildings';
import {roomPhoto} from './example-room';
import {PropertyVerificationService} from '../server/property-verification';
import {accountKey,loadIdentityConfig} from '../server/identity-config';
import {JudgeService} from '../server/judge';
import {addDays,addMonths} from '../server/money-rules';
import {PaymentService} from '../server/payments';
import {topics} from '../server/review-questions';
import {ReviewService} from '../server/reviews';
import {RepairService} from '../server/repairs';
import {PassportService} from '../server/passport';
import type {Reading} from '../server/slip-reader';
import {exampleSlipSVG} from '../server/whatsapp';
if(process.env.NODE_ENV==='production')throw new Error('The demo account is for the local preview only.');
const base='http://localhost:5199';
if(!process.env.DATABASE_URL&&await fetch(base+'/api/v1/health').then(r=>r.ok,()=>false)){console.error('Rental Trust is already running. Stop it first, then run this again.');process.exit(1)}
const db=process.env.DATABASE_URL?await openPostgres(process.env.DATABASE_URL):await openDatabase('.local/postgres'),pg=db.pg,config=loadIdentityConfig(process.env,base,'x'.repeat(64));
try{
 if((await pg.query("SELECT 1 FROM test_identity_people WHERE subject='demo-tenant'")).rows.length)console.log('The demo account is already there.');
 else{
  const real=malaysiaToday();let now=real,reading:Partial<Reading>={},count=0;const clock=()=>now;
  const read=async():Promise<Reading>=>({amount:null,paidOn:null,reference:null,text:'',confidence:90,failed:false,by:'prepared for the demo',...reading});
  const person=async(subject:string,name:string,note:string,role:string)=>{const id=randomUUID(),email=`${subject}@example.invalid`;await pg.transaction(async tx=>{
   await tx.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[id,name,email]);await tx.query('INSERT INTO test_identity_people(subject,name,note) VALUES($1,$2,$3)',[subject,name,note]);
   await tx.query('INSERT INTO auth_account(id,account_id,provider_id,user_id,created_at,updated_at) VALUES($1,$2,$3,$4,now(),now())',[randomUUID(),accountKey(config,subject),config.providerId,id])});return {id,name,email,emailVerified:true,role}};
  const mei=await person('demo-tenant','Mei','Demo tenant','tenant'),farid=await person('demo-landlord','Farid','Demo landlord','landlord'),agency=await person('demo-agency','Bright Homes','Demo property agency','agent');
  const service=new RentalService(pg,base,undefined,clock),pay=new PaymentService(pg,clock,read),judge=new JudgeService(pg,clock,read),deposits=new DepositService(pg,judge,clock),agreements=new AgreementService(pg,clock),stamping=new StampingService(pg,agreements,null,true,clock),reviews=new ReviewService(pg,clock);
  for(const p of [mei,farid,agency]){await service.selectRole(p.id,{role:p.role});await service.completeSetup(p.id,{role:p.role,displayName:p.name,language:'en'})}
  const picture=async(svg:string)=>({imageBase64:(await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64')});
  const quote=(title:string,item:string,amount:number)=>`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="560" font-family="Arial,Helvetica,DejaVu Sans,sans-serif"><rect width="800" height="560" fill="#fff"/><text x="50" y="80" font-size="34" font-weight="bold" fill="#222">${title}</text><text x="50" y="130" font-size="22" fill="#717171">Example document, not real</text><text x="50" y="240" font-size="28" fill="#222">${item}</text><text x="50" y="330" font-size="34" font-weight="bold" fill="#222">Total RM ${amount}.00</text></svg>`;
  const places=new PropertyVerificationService(pg),outside=async(actor:string,pid:string,label:string)=>places.uploadPhoto(actor,pid,{filename:'outside.jpg',roomArea:'Outside',syntheticOnly:true,contentBase64:await outsidePhoto(label)});
  async function home(label:string,start:string,end:string,rent:number,plan:string){
   now=start;const p=await service.createProperty(farid.id,{label,address:buildings[label.replace(/ [\d-]+$/,'')],kind:'Condominium',role:'owner'});await outside(farid.id,p.id,label);const t=await service.createTenancy(farid.id,{propertyId:p.id,startDate:start,endDate:end,rent}),i=await service.invite(farid.id,t.id,{email:mei.email});
   await service.respond(mei as any,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});await pay.saveAccount(farid.id,t.id,{payeeName:'Farid Rahman',last4:'4321'});
   await deposits.propose(farid.id,t.id,{plan,agencyName:'Bright Homes',agencyEmail:agency.email});await deposits.respond(mei.id,t.id,{accept:true,plan});await deposits.payIn(mei.id,t.id);await agreement(t.id,true);return t.id as string;
  }
  // Written by Farid, signed by both, then stamped by the practice agent unless it is left for the demo.
  async function agreement(tid:string,stamped:boolean,signers=[farid,mei]){
   await agreements.write(farid.id,tid,defaults);const a=(await agreements.view(farid.id,tid)).agreement!;for(const p of signers)await agreements.sign(p.id,a.id,{fullName:p===farid?'Farid Rahman':'Mei Tan',sha256:a.sha256,agree:true});
   if(stamped){await stamping.send(mei as any,tid,{copies:1,agree:true});await stamping.practicePay(mei.id,tid);await stamping.refresh(mei.id,tid)}
  }
  // A photo record with drawn pictures. The dates are those of the story, so move-in and move-out are a year apart.
  async function record(tid:string,author:any,phase:'move_in'|'move_out',on:string,over:Record<string,[string,string]>={},answer=true,list=homeTemplate({type:'apartment',bedrooms:1,bathrooms:1,furnished:'part',balcony:false,yard:false})){
   const tenant=author===mei,photos:string[]=[],taken=on===real?new Date(Date.now()-6e5).toISOString():on+'T03:20:00Z';
   await pg.transaction(async tx=>{
    const items:any[]=[];for(const [n,i] of list.entries()){const {area,...rest}=i,seen=over[i.label],item:any={...rest,area,note:seen?.[1]||'',photos:[]};if(i.kind==='condition')item.condition=seen?.[0]||'good';if(i.kind==='keys')item.quantity=seen?Number(seen[0]):2;if(i.kind==='meter')item.reading=10432+n*137+(phase==='move_out'?2210:0);
     if(i.kind!=='keys'){const bytes=await roomPhoto(i.label,n,item.condition==='damaged'),id=randomUUID(),sha256=createHash('sha256').update(bytes).digest('hex');await tx.query('INSERT INTO handover_photos(id,tenancy_id,uploader_id,sha256,image_base64,created_at) VALUES($1,$2,$3,$4,$5,$6)',[id,tid,author.id,sha256,bytes.toString('base64'),taken]);photos.push(id);item.photos.push({id,sha256,at:taken,by:tenant?'tenant':'landlord'})}items.push(item)}
    const r=await saveVersion(tx,author.id,tid,{phase,observedOn:on,baselineId:phase==='move_out'?(await moveInFor(tx,tid)).id:null,items});await tx.query('UPDATE handover_photos SET handover_id=$1 WHERE id=ANY($2::uuid[])',[r.id,photos]);
    if(answer){for(const i of (await tx.query('SELECT items FROM handovers WHERE id=$1',[r.id])).rows[0].items)await tx.query("INSERT INTO handover_responses(id,handover_id,item_id,user_id,response,note,created_at) VALUES($1,$2,$3,$4,'acknowledged','',$5)",[randomUUID(),r.id,i.id,(tenant?farid:mei).id,on+'T09:00:00Z']);await tx.query('INSERT INTO handover_locks(handover_id,sha256,locked_at) VALUES($1,$2,$3)',[r.id,await recordHash(tx,r.id),on+'T09:00:00Z'])}
   });
  }
  async function rent(tid:string,due:string,amount:number,late=0,extra:Partial<Reading>={}){
   now=addDays(due,late);if(now>real)return;const reference='EX'+String(4100000000+ ++count);reading={amount:amount*100,paidOn:now,reference,text:'Recipient Farid Rahman XXXX 4321',...extra};
   const s=await pay.submit(mei.id,tid,await picture(exampleSlipSVG({amount:amount*100,paidOn:now,payee:'Farid Rahman',last4:'4321',reference})),count%2?'whatsapp':'app');if(s.status==='matched'&&late<2)await pay.answer(farid.id,s.id,{received:true});reading={};
   await pg.query('UPDATE payment_slips SET created_at=$2 WHERE id=$1',[s.id,now+'T04:00:00Z']);
  }
  const say=async(who:any,tid:string,body:string,daysAgo:number)=>{const before=new Date();await judge.say(who.id,tid,{body});await pg.query("UPDATE chat_messages SET created_at=created_at-make_interval(days=>$3) WHERE tenancy_id=$1 AND created_at>=$2",[tid,before,daysAgo])};
  const finish=async(tid:string,on:string)=>pg.query("UPDATE tenancies SET status='completed',closed_at=$2 WHERE id=$1",[tid,on+'T04:00:00Z']);

  // 1. A tenancy near its end: rent mostly paid, a slip to check, and a repair case with a suggested outcome.
  const s1=addMonths(real.slice(0,8)+'01',-10),a=await home('Vista Mutiara 8-2',s1,addDays(addMonths(s1,12),-1),1800,'2+0.5');
  await record(a,farid,'move_in',s1,{'Living room: walls and ceiling':['good','Freshly painted'],'Bathroom: walls and floor':['wear','Old grout'],'Access cards':['2','Blue cards']});
  for(let i=0;i<9;i++)await rent(a,addMonths(s1,i),1800,i===4?6:i%2);await rent(a,addMonths(s1,9),1800,3,{text:'Recipient name not clear'});
  await say(mei,a,'The water heater stopped working this morning.',20);await say(farid,a,'Sorry about that. My plumber can come on Saturday.',20);await say(mei,a,'He did not come, so I paid someone else. I kept the receipt.',12);await say(mei,a,'Can I use my deposit to pay the last two months of rent?',2);
  now=real;const repair=await judge.open(mei.id,a,{topic:'repair',item:'Water heater',amount:320,statement:'I paid a plumber after the first visit was missed.'});reading={amount:28000};await judge.addFile(mei.id,repair.id,await picture(quote('Example Plumbing: receipt','Water heater repair',280)));reading={};await judge.answer(farid.id,repair.id,{answer:'disagree',text:'I would have sent my own plumber the week after.'});

  // Repairs: one fixed and confirmed, one waiting for Mei to check the plan.
  const repairs=new RepairService(pg,clock),shot=async(place:string,damage=false)=>(await roomPhoto(place,3,damage)).toString('base64');
  now=addDays(real,-40);const lamp=await repairs.report(mei.id,a,{kind:'electric',area:'Bedroom',item:'Ceiling light',urgency:'routine',description:'The light flickers and then goes off.',photos:[await shot('light',true)]});await repairs.act(farid.id,lamp.id,{do:'offer',visitOn:addDays(real,-37),visitTime:'evening',payer:'landlord',cost:60,note:''});await repairs.act(mei.id,lamp.id,{do:'agree'});now=addDays(real,-37);await repairs.act(farid.id,lamp.id,{do:'done',note:'New lamp holder fitted.',photos:[await shot('light')]});await repairs.act(mei.id,lamp.id,{do:'confirm'});
  now=addDays(real,-1);const sink=await repairs.report(mei.id,a,{kind:'water',area:'Kitchen',item:'Sink pipe',urgency:'soon',description:'Water drips under the sink when the tap is open.',photos:[await shot('sink',true)]});await repairs.act(farid.id,sink.id,{do:'offer',visitOn:addDays(real,2),visitTime:'morning',payer:'landlord',cost:180,note:'My plumber will bring the parts.'});now=real;

  // Farid offers another year. Mei can accept, and the deposit moves across.
  await new RenewalService(pg,clock).propose(farid.id,a,{endDate:addDays(addMonths(s1,24),-1),rent:1850,note:'Happy for you to stay another year.'});

  // 2. Just completed: the landlord claims damage from the deposit and the tenant has not answered yet.
  const s2=addMonths(addDays(real,-2),-12),b=await home('Residensi Far East 3-5',s2,addDays(addMonths(s2,12),-1),1500,'1+1');
  await record(b,farid,'move_in',s2,{'Kitchen: cabinets and worktop':['good','Cabinets in good order']});for(let i=0;i<12;i++)await rent(b,addMonths(s2,i),1500,i%3);
  await record(b,farid,'move_out',addDays(real,-3),{'Living room: walls and ceiling':['wear','Light marks on the wall'],'Kitchen: cabinets and worktop':['damaged','Cabinet door broken']});await finish(b,addDays(real,-2));
  now=addDays(real,-1);const damage=await judge.open(farid.id,b,{topic:'damage',item:'Kitchen: cabinets and worktop',amount:900,statement:'The cabinet door is broken and must be replaced.'});reading={amount:65000};await judge.addFile(farid.id,damage.id,await picture(quote('Example Carpentry: quotation','Replace one cabinet door',650)));reading={};

  // 3. Finished well: the full deposit went back with interest, and both people wrote reviews.
  const s3=addMonths(real,-26),e3=addDays(addMonths(s3,12),-1),c=await home('UNA Residence 12-7',s3,e3,1300,'1+1');
  await record(c,farid,'move_in',s3);for(let i=0;i<12;i++)await rent(c,addMonths(s3,i),1300);await record(c,mei,'move_out',e3);await finish(c,e3);
  now=addDays(e3,2);const fill=(k:keyof typeof topics,n:number)=>Object.fromEntries(topics[k].map(([q],i)=>[q,i%4===3?n-1:n]));
  await reviews.submit(mei.id,c,{person:{answers:fill('landlord',5),rentAgain:'yes',comment:'Repairs were done quickly and visits were always agreed first.'},property:{answers:fill('property',4),comment:'Bright and quiet. The lift is slow in the morning.'},area:{answers:fill('area',4),comment:'Close to the train and good food. Busy on weekends.'}});
  await reviews.submit(farid.id,c,{person:{answers:fill('tenant',5),rentAgain:'yes',comment:'Paid on time and left the home clean.'}});await deposits.waive(farid.id,c);
  // 4. A new home, not moved in yet: Farid has signed the agreement and Mei can read, sign and stamp it.
  now=real;const s4=addDays(real,14),p4=await service.createProperty(farid.id,{label:'Orion Condominium 21-3',address:'Orion Condominium, Kuala Lumpur',kind:'Condominium',role:'owner'});await outside(farid.id,p4.id,'Orion Condominium 21-3');const t4=await service.createTenancy(farid.id,{propertyId:p4.id,startDate:s4,endDate:addDays(addMonths(s4,24),-1),rent:1400}),i4=await service.invite(farid.id,t4.id,{email:mei.email});
  await service.respond(mei as any,i4.id,{token:new URL(i4.link).hash.slice(1),decision:'accept'});await pay.saveAccount(farid.id,t4.id,{payeeName:'Farid Rahman',last4:'4321'});await deposits.propose(farid.id,t4.id,{plan:'2+0.5',agencyName:'Bright Homes',agencyEmail:agency.email});await deposits.respond(mei.id,t4.id,{accept:true,plan:'2+0.5'});await agreement(t4.id,false,[farid]);
  await record(t4.id,farid,'move_in',real,{'Living room: walls and ceiling':['good','Painted last week'],'Gate keys and remotes':['1','One remote']},false,homeTemplate({type:'apartment',bedrooms:1,bathrooms:1,furnished:'none',balcony:true,yard:false}));
  // 5. Mei shared their Passport with the agency, which opened it once.
  const passports=new PassportService(pg,base),sent=await passports.share(mei as any,{recipient:'Bright Homes',purpose:'Choosing a tenant for a new home',sections:['identity','history','reviews'],days:14});await passports.open(agency.id,sent.id,{token:new URL(sent.link!).hash.slice(1),accept:true});
  console.log('Added the demo account: Mei (tenant), Farid (landlord) and Bright Homes (property agency). The buildings are real places. The unit numbers, people, tenancies and money are fictional.');
 }
}finally{await pg.close()}
