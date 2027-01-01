import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import {malaysiaToday} from './dates';
import type {DatabasePort,QueryPort} from './db';
import {DomainError} from './domain';
import {jobKinds} from './job-kinds';
import {publicArea,publicTitle} from './listing-guide';
import {addDays,ringgit} from './money-rules';
import type {NextStep} from './next-steps';
import {checkText} from './review-text';
import {cleanImage} from './slip-reader';
import {nameSQL,uuid} from './tenancy-access';
const kind=z.enum(Object.keys(jobKinds) as [string,...string[]]),note=z.string().trim().max(500).default(''),on=z.string().date(),photos=z.array(z.string()).max(3,'Add up to 3 photos');
const profileInput=z.object({business:z.string().trim().min(2,'Enter your business name').max(80),kinds:z.array(kind).min(1,'Choose at least one kind of work').transform(v=>[...new Set(v)]),about:z.string().trim().max(300).default(''),companyNo:z.string().trim().max(30).default(''),licenceNo:z.string().trim().max(40).default('')}).strict();
const postInput=z.object({propertyId:uuid,repairId:uuid.optional(),kind,title:z.string().trim().min(4,'Give the job a short name').max(80),description:z.string().trim().min(10,'Say what needs to be done').max(1000),wantedBy:on,photos:photos.min(1,'Add a photo of the work')}).strict();
const offerInput=z.object({price:z.number().min(1,'Enter your price').max(1e6),startOn:on,note}).strict();
const act=z.discriminatedUnion('do',[z.object({do:z.literal('accept'),offerId:uuid}).strict(),z.object({do:z.literal('cancel'),note}).strict(),z.object({do:z.literal('withdraw')}).strict(),z.object({do:z.literal('step_back'),note:z.string().trim().min(5,'Give a reason').max(500)}).strict(),
 z.object({do:z.literal('done'),note,photos:photos.min(1,'Add a photo of the finished work')}).strict(),z.object({do:z.literal('not_done'),note:z.string().trim().min(5,'Say what is missing').max(500)}).strict(),z.object({do:z.literal('approve'),again:z.boolean()}).strict(),z.object({do:z.literal('paid'),on}).strict(),z.object({do:z.literal('got_paid')}).strict()]);
/** Who may take each step, from which state, and where it leads. "chosen" is the vendor whose offer was accepted. */
const steps:Record<string,{who:'owner'|'chosen'|'bidder',from:string[],to:string,said:string}>={
 accept:{who:'owner',from:['open'],to:'given',said:'Offer accepted'},cancel:{who:'owner',from:['open','given'],to:'cancelled',said:'Job cancelled'},withdraw:{who:'bidder',from:['open'],to:'open',said:'Offer withdrawn'},step_back:{who:'chosen',from:['given'],to:'open',said:'Vendor stepped back'},
 done:{who:'chosen',from:['given'],to:'done',said:'Work marked as finished'},not_done:{who:'owner',from:['done'],to:'given',said:'Work not finished yet'},approve:{who:'owner',from:['done'],to:'approved',said:'Work approved'},paid:{who:'owner',from:['approved'],to:'paid',said:'Vendor marked as paid'},got_paid:{who:'chosen',from:['paid'],to:'closed',said:'Payment confirmed by the vendor'}};
type Row=Record<string,any>;
/** Counted from finished jobs here. It is not a check of the business. */
const record=`(SELECT count(*)::int FROM jobs d JOIN job_offers w ON w.id=d.offer_id WHERE w.vendor_id=v.user_id AND d.status IN ('approved','paid','closed')) finished,(SELECT count(*)::int FROM jobs d JOIN job_offers w ON w.id=d.offer_id WHERE w.vendor_id=v.user_id AND d.again) again`;
const columns="j.id,j.owner_id,j.property_id,j.kind,j.title,j.description,j.status,j.offer_id,j.again,j.created_at,to_char(j.wanted_by,'YYYY-MM-DD') wanted_by,to_char(j.paid_on,'YYYY-MM-DD') paid_on,p.label,p.address,p.kind property_kind";
export class JobService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 private clean(...texts:string[]){if(checkText(texts.join('\n')).fix.some(f=>/threat|IC number/.test(f)))throw new DomainError(422,'Leave out IC numbers and threats')}
 private event(tx:QueryPort,actor:string,action:string,detail:string){return tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,NULL,$2,$3,$4)',[randomUUID(),actor,action,detail])}
 private async keep(tx:QueryPort,jid:string,actor:string,phase:string,images:Buffer[]){for(const b of images)await tx.query('INSERT INTO job_photos(id,job_id,uploader_id,phase,sha256,image_base64) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),jid,actor,phase,createHash('sha256').update(b).digest('hex'),b.toString('base64')])}
 private step(tx:QueryPort,jid:string,actor:string,action:string,text=''){return tx.query('INSERT INTO job_steps(id,job_id,actor_id,action,note) VALUES($1,$2,$3,$4,$5)',[randomUUID(),jid,actor,action,text])}
 private async details(rows:Row[]){const ids=rows.map(r=>r.id);if(!ids.length)return {photos:[],steps:[]};const [p,s]=await Promise.all([this.db.query('SELECT id,job_id,uploader_id,phase,created_at at FROM job_photos WHERE job_id=ANY($1::uuid[]) ORDER BY created_at,id',[ids]),this.db.query("SELECT id,job_id,actor_id,action,note,created_at at FROM job_steps WHERE job_id=ANY($1::uuid[]) ORDER BY created_at,id",[ids])]);return {photos:p.rows,steps:s.rows}}
 private shape(j:Row,more:{photos:Row[],steps:Row[]},actor:string,can:string[]){const owner=j.owner_id===actor,mine=more.steps.filter(s=>s.job_id===j.id),since=owner?0:mine.findLastIndex(s=>s.action==='accept'),pick=(phase:string)=>more.photos.filter(p=>p.job_id===j.id&&p.phase===phase&&(owner||phase==='before'||p.uploader_id===actor)).map(p=>({id:p.id,at:p.at})),last=mine.slice(Math.max(0,since)).filter(s=>['not_done','done','step_back'].includes(s.action)).at(-1); // A new vendor never reads what an earlier one wrote.
  return {id:j.id,kind:j.kind,title:j.title,description:j.description,status:j.status,wantedBy:j.wanted_by,paidOn:j.paid_on,postedAt:j.created_at,before:pick('before'),after:pick('after'),note:last?.note?{text:last.note,mine:last.actor_id===actor}:null,can}}
 /** Only the person who posted a job sees the offers, side by side. */
 async posted(actor:string){
  const rows=(await this.db.query(`SELECT ${columns} FROM jobs j JOIN properties p ON p.id=j.property_id WHERE j.owner_id=$1 ORDER BY j.created_at DESC`,[actor])).rows,more=await this.details(rows);
  const offers=rows.length?(await this.db.query(`SELECT o.id,o.job_id,o.price_minor price,to_char(o.start_on,'YYYY-MM-DD') start,o.note,o.status,v.business,v.about,v.company_no,v.licence_no,${record} FROM job_offers o JOIN vendors v ON v.user_id=o.vendor_id WHERE o.job_id=ANY($1::uuid[]) AND o.status<>'withdrawn' ORDER BY o.price_minor,o.created_at`,[rows.map(r=>r.id)])).rows:[];
  return {today:this.today(),jobs:rows.map(j=>({...this.shape(j,more,actor,Object.keys(steps).filter(k=>steps[k].who==='owner'&&steps[k].from.includes(j.status))),label:j.label,offers:offers.filter(o=>o.job_id===j.id).map(o=>({id:o.id,price:o.price,start:o.start,note:o.note,status:o.status,business:o.business,about:o.about,companyNo:o.company_no,licenceNo:o.licence_no,finished:o.finished,again:o.again}))}))};
 }
 private async vendor(tx:QueryPort,actor:string){return (await tx.query(`SELECT v.business,v.kinds,v.about,v.company_no "companyNo",v.licence_no "licenceNo",${record} FROM vendors v WHERE v.user_id=$1`,[actor])).rows[0]}
 /** A vendor sees the town and the work. The address comes only with an accepted offer, and never how many others replied or what they asked. */
 async work(actor:string){
  const me=await this.vendor(this.db,actor);if(!me)return {today:this.today(),profile:null,open:[],mine:[]};
  const rows=(await this.db.query(`SELECT ${columns},o.id my_offer,o.price_minor,to_char(o.start_on,'YYYY-MM-DD') start_on,o.note offer_note,o.status offer_status,${nameSQL('j.owner_id')} owner FROM jobs j JOIN properties p ON p.id=j.property_id LEFT JOIN job_offers o ON o.job_id=j.id AND o.vendor_id=$1 WHERE (o.id IS NOT NULL OR (j.status='open' AND j.owner_id<>$1 AND $2::jsonb ? j.kind)) ORDER BY j.created_at DESC`,[actor,JSON.stringify(me.kinds)])).rows,more=await this.details(rows);
  const list=rows.map(j=>{const chosen=j.offer_id&&j.offer_id===j.my_offer,bid=j.my_offer&&j.offer_status!=='withdrawn',can=Object.keys(steps).filter(k=>steps[k].from.includes(j.status)&&(steps[k].who==='chosen'?chosen:steps[k].who==='bidder'&&j.offer_status==='sent')).concat(j.status==='open'&&j.owner_id!==actor?['offer']:[]),x=this.shape(j,more,actor,can);
   const title=publicTitle(j.label,j.property_kind);return {...x,...(chosen?{}:{after:[],note:null,paidOn:null,status:j.status==='open'?'open':'taken'}),area:publicArea(j.address,title),place:j.property_kind,...(chosen?{address:`${j.label}, ${j.address}`,owner:j.owner}:{}),offer:bid?{price:j.price_minor,start:j.start_on,note:j.offer_note,status:j.offer_status}:null,mine:!!bid}});
  return {today:this.today(),profile:me,open:list.filter(j=>!j.mine&&j.status==='open'),mine:list.filter(j=>j.mine)};
 }
 async saveProfile(actor:string,body:unknown){
  const x=profileInput.parse(body);this.clean(x.business,x.about);if(!(await this.db.query("SELECT 1 FROM user_roles WHERE user_id=$1 AND role='vendor'",[actor])).rows.length)throw new DomainError(403,'Choose the vendor workspace first');
  await this.db.query('INSERT INTO vendors(user_id,business,kinds,about,company_no,licence_no) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(user_id) DO UPDATE SET business=EXCLUDED.business,kinds=EXCLUDED.kinds,about=EXCLUDED.about,company_no=EXCLUDED.company_no,licence_no=EXCLUDED.licence_no,updated_at=now()',[actor,x.business,JSON.stringify(x.kinds),x.about,x.companyNo,x.licenceNo]);return {saved:true};
 }
 async post(actor:string,body:unknown){
  const x=postInput.parse(body),today=this.today();this.clean(x.title,x.description);if(x.wantedBy<today||x.wantedBy>addDays(today,180))throw new DomainError(422,'Choose a date from today to 180 days ahead');
  const mine=async(tx:QueryPort)=>(await tx.query('SELECT 1 FROM claims WHERE property_id=$1 AND user_id=$2',[x.propertyId,actor])).rows.length>0;if(!await mine(this.db))throw new DomainError(404,'Property not available');
  if(x.repairId&&!(await this.db.query('SELECT 1 FROM repairs r JOIN tenancies t ON t.id=r.tenancy_id WHERE r.id=$1 AND t.creator_id=$2 AND t.property_id=$3',[x.repairId,actor,x.propertyId])).rows.length)throw new DomainError(404,'Repair not available');
  const images=await Promise.all(x.photos.map(p=>cleanImage(p,'jpeg')));
  return this.db.transaction(async tx=>{const id=randomUUID();if(Number((await tx.query("SELECT count(*) n FROM jobs WHERE owner_id=$1 AND status='open'",[actor])).rows[0].n)>=20)throw new DomainError(409,'Close some open jobs first');
   await tx.query('INSERT INTO jobs(id,owner_id,property_id,repair_id,kind,title,description,wanted_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,actor,x.propertyId,x.repairId||null,x.kind,x.title,x.description,x.wantedBy]);await this.keep(tx,id,actor,'before',images);await this.step(tx,id,actor,'post');await this.event(tx,actor,'Job posted',x.title);return {id}});
 }
 async offer(actor:string,jid:string,body:unknown){
  uuid.parse(jid);const x=offerInput.parse(body);this.clean(x.note);const today=this.today();if(x.startOn<today||x.startOn>addDays(today,180))throw new DomainError(422,'Choose a start date from today to 180 days ahead');
  return this.db.transaction(async tx=>{
   const me=await this.vendor(tx,actor),j=(await tx.query('SELECT owner_id,kind,title,status FROM jobs WHERE id=$1 FOR UPDATE',[jid])).rows[0];if(!me||!j||j.owner_id===actor||!me.kinds.includes(j.kind)&&!(await tx.query('SELECT 1 FROM job_offers WHERE job_id=$1 AND vendor_id=$2',[jid,actor])).rows.length)throw new DomainError(404,'Job not available');if(j.status!=='open')throw new DomainError(409,'This job no longer takes offers');
   await tx.query("INSERT INTO job_offers(id,job_id,vendor_id,price_minor,start_on,note) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(job_id,vendor_id) DO UPDATE SET price_minor=EXCLUDED.price_minor,start_on=EXCLUDED.start_on,note=EXCLUDED.note,status='sent',created_at=clock_timestamp()",[randomUUID(),jid,actor,Math.round(x.price*100),x.startOn,x.note]);await this.event(tx,actor,'Offer sent',j.title);return {sent:true}});
 }
 async act(actor:string,jid:string,body:unknown){
  uuid.parse(jid);const x=act.parse(body),text='note' in x?x.note:'';this.clean(text);
  const role=async(tx:QueryPort,lock='')=>{const j=(await tx.query(`SELECT j.*,o.vendor_id chosen_id FROM jobs j LEFT JOIN job_offers o ON o.id=j.offer_id WHERE j.id=$1${lock}`,[jid])).rows[0],bid=j&&(await tx.query("SELECT id,status FROM job_offers WHERE job_id=$1 AND vendor_id=$2",[jid,actor])).rows[0];if(!j||j.owner_id!==actor&&!bid)throw new DomainError(404,'Job not available');return {j,is:{owner:j.owner_id===actor,chosen:j.chosen_id===actor,bidder:bid?.status==='sent'} as Record<string,boolean>}};
  const first=await role(this.db);if(!first.is[steps[x.do].who]&&steps[x.do].who!=='bidder')throw new DomainError(403,steps[x.do].who==='owner'?'The person who posted the job does this step':'The chosen vendor does this step');
  const images='photos' in x?await Promise.all(x.photos.map(p=>cleanImage(p,'jpeg'))):[];
  return this.db.transaction(async tx=>{
   const {j,is}=await role(tx,' FOR UPDATE OF j'),s=steps[x.do],today=this.today();if(!is[s.who]||!s.from.includes(j.status))throw new DomainError(409,'This job has moved on. Refresh and check it again.');
   let detail=j.title;
   if(x.do==='accept'){const o=(await tx.query("SELECT id,price_minor FROM job_offers WHERE id=$1 AND job_id=$2 AND status='sent'",[x.offerId,jid])).rows[0];if(!o)throw new DomainError(409,'This offer is no longer available');await tx.query("UPDATE job_offers SET status=CASE WHEN id=$2 THEN 'accepted' ELSE 'not_chosen' END WHERE job_id=$1 AND status='sent'",[jid,o.id]);await tx.query('UPDATE jobs SET offer_id=$2 WHERE id=$1',[jid,o.id]);detail+=`, ${ringgit(o.price_minor)}`}
   if(x.do==='withdraw')await tx.query("UPDATE job_offers SET status='withdrawn' WHERE job_id=$1 AND vendor_id=$2",[jid,actor]);
   // The job opens again, and offers that were passed over can be chosen after all.
   if(x.do==='step_back'){await tx.query("UPDATE job_offers SET status=CASE WHEN vendor_id=$2 THEN 'withdrawn' ELSE 'sent' END WHERE job_id=$1 AND status IN ('accepted','not_chosen')",[jid,actor]);await tx.query('UPDATE jobs SET offer_id=NULL WHERE id=$1',[jid])}
   if(x.do==='cancel')await tx.query("UPDATE job_offers SET status='not_chosen' WHERE job_id=$1 AND status='sent'",[jid]);
   if(x.do==='approve')await tx.query('UPDATE jobs SET again=$2 WHERE id=$1',[jid,x.again]);if(x.do==='paid'){if(x.on>today)throw new DomainError(422,'The payment date cannot be in the future');await tx.query('UPDATE jobs SET paid_on=$2 WHERE id=$1',[jid,x.on])}
   await tx.query('UPDATE jobs SET status=$2 WHERE id=$1',[jid,s.to]);await this.keep(tx,jid,actor,'after',images);await this.step(tx,jid,actor,x.do,text);await this.event(tx,actor,s.said,detail);return {status:s.to};
  });
 }
 /** Photos of the place are for the owner and for vendors who could do the work. Photos of the finished work stay between the two. */
 async photo(actor:string,pid:string){
  uuid.parse(pid);const p=(await this.db.query("SELECT p.sha256,p.image_base64 FROM job_photos p JOIN jobs j ON j.id=p.job_id LEFT JOIN job_offers c ON c.id=j.offer_id WHERE p.id=$2 AND (j.owner_id=$1 OR p.uploader_id=$1 OR (p.phase='before' AND (c.vendor_id=$1 OR EXISTS(SELECT 1 FROM job_offers o WHERE o.job_id=j.id AND o.vendor_id=$1 AND o.status='sent') OR (j.status='open' AND EXISTS(SELECT 1 FROM vendors v WHERE v.user_id=$1 AND v.kinds ? j.kind)))))",[actor,pid])).rows[0];if(!p)throw new DomainError(404,'Photo not available');
  const bytes=Buffer.from(p.image_base64,'base64');if(createHash('sha256').update(bytes).digest('hex')!==p.sha256)throw new DomainError(409,'This photo does not match its saved fingerprint');return bytes;
 }
 async notices(actor:string):Promise<NextStep[]>{
  const rows=(await this.db.query(`SELECT j.title,j.status,j.owner_id=$1 mine,o.vendor_id=$1 chosen,to_char(o.start_on,'YYYY-MM-DD') start_on,p.label,p.address,(SELECT count(*)::int FROM job_offers x WHERE x.job_id=j.id AND x.status='sent') offers FROM jobs j JOIN properties p ON p.id=j.property_id LEFT JOIN job_offers o ON o.id=j.offer_id WHERE (j.owner_id=$1 OR o.vendor_id=$1) AND j.status NOT IN ('closed','cancelled') ORDER BY j.created_at`,[actor])).rows,out:NextStep[]=[];
  for(const r of rows){const add=(workspace:'manager'|'vendor',title:string,due?:string)=>out.push({kind:'response',workspace,page:workspace==='vendor'?'My work':'Services',title,detail:`${r.title} · ${r.label}`,...(due?{due}:{})});
   if(r.mine){if(r.status==='open'&&r.offers)add('manager',r.offers===1?'Look at an offer':`Compare ${r.offers} offers`);if(r.status==='done')add('manager','Check the finished work');if(r.status==='approved')add('manager','Pay the vendor')}
   if(r.chosen){if(r.status==='given')add('vendor','Do the accepted job',r.start_on);if(r.status==='paid')add('vendor','Check that the payment arrived')}}
  return out;
 }
}
