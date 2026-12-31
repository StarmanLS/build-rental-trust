import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {malaysiaToday} from './dates';
import {DomainError} from './domain';
import {defaults} from './agreement-text';
import {addDays,ringgit} from './money-rules';
import type {NextStep} from './next-steps';
import {EARLY_DAYS,repairKinds,urgencies} from './repair-guide';
import {checkText} from './review-text';
import {cleanImage} from './slip-reader';
import {nameSQL,partySQL,tenancyFor,uuid,type Tenancy} from './tenancy-access';
type Row=Record<string,any>;
const note=z.string().trim().max(1000),photos=z.array(z.string()).max(3,'Add up to 3 photos'),keys=<T extends object>(o:T)=>Object.keys(o) as [string,...string[]];
const reportInput=z.object({kind:z.enum(keys(repairKinds)),area:z.string().trim().min(2,'Say which room').max(40),item:z.string().trim().min(2,'Say what needs repair').max(60),urgency:z.enum(keys(urgencies)),description:z.string().trim().min(10,'Say what is wrong and since when').max(1000),photos:photos.min(1,'Add a photo of the problem')}).strict();
const answer=z.discriminatedUnion('do',[
 z.object({do:z.literal('offer'),visitOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),visitTime:z.enum(['morning','afternoon','evening']),payer:z.enum(['landlord','tenant']),cost:z.number().min(0).max(1_000_000).nullable(),note}).strict(),
 z.object({do:z.literal('agree')}).strict(),z.object({do:z.literal('withdraw')}).strict(),z.object({do:z.literal('confirm')}).strict(),
 z.object({do:z.literal('change'),note:note.min(5,'Say what you would like instead')}).strict(),z.object({do:z.literal('decline'),note:note.min(10,'Give a reason')}).strict(),
 z.object({do:z.literal('done'),note,photos}).strict(),z.object({do:z.literal('not_fixed'),note:note.min(5,'Say what is still wrong'),photos}).strict()]);
/** Who may take each step, from which state, and where it leads. Nothing moves by itself. */
const steps:Record<string,{side:'tenant'|'landlord',from:string[],to:string,said:string}>={
 offer:{side:'landlord',from:['reported','offered','declined'],to:'offered',said:'Repair planned'},agree:{side:'tenant',from:['offered'],to:'agreed',said:'Repair visit agreed'},change:{side:'tenant',from:['offered'],to:'reported',said:'Another repair plan asked for'},
 decline:{side:'landlord',from:['reported','offered'],to:'declined',said:'Repair declined'},done:{side:'landlord',from:['agreed'],to:'done',said:'Repair marked as finished'},confirm:{side:'tenant',from:['done'],to:'closed',said:'Repair confirmed as fixed'},
 not_fixed:{side:'tenant',from:['done'],to:'reported',said:'Repair not fixed yet'},withdraw:{side:'tenant',from:['reported','offered','declined'],to:'withdrawn',said:'Repair report withdrawn'}};
const LIVE=['mutually_confirmed','ending'];
export class RepairService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 private async limit(tid:string){const o=(await this.db.query("SELECT options,(SELECT json_agg(c.items ORDER BY c.number) FROM agreement_changes c WHERE c.agreement_id=a.id AND c.status='signed') changes FROM agreements a WHERE a.tenancy_id=$1 AND a.status='signed'",[tid])).rows[0];return o?Math.round(Number(o.options.repairLimit??defaults.repairLimit)*100):null}
 async view(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),[rows,history,pictures,limit]=await Promise.all([
   this.db.query("SELECT *,to_char(reported_on,'YYYY-MM-DD') reported_on,to_char(answer_by,'YYYY-MM-DD') answer_by,to_char(visit_on,'YYYY-MM-DD') visit_on FROM repairs WHERE tenancy_id=$1 ORDER BY created_at DESC",[tid]),
   this.db.query(`SELECT s.id,s.repair_id,s.action,s.note,s.plan,s.created_at,s.actor_id=$2 mine,${nameSQL('s.actor_id')} author FROM repair_steps s JOIN repairs r ON r.id=s.repair_id WHERE r.tenancy_id=$1 ORDER BY s.created_at,s.id`,[tid,actor]),
   this.db.query('SELECT p.id,p.step_id,p.created_at at FROM repair_photos p JOIN repairs r ON r.id=p.repair_id WHERE r.tenancy_id=$1 ORDER BY p.created_at,p.id',[tid]),this.limit(tid)]);
  const today=this.today();
  return {side:t.side,label:t.label,today,last:t.last,canReport:t.side==='tenant'&&LIVE.includes(t.status)&&today>=t.start,starts:today<t.start?t.start:null,limit,repairs:rows.rows.map((r:Row)=>({id:r.id,kind:r.kind,area:r.area,item:r.item,urgency:r.urgency,description:r.description,status:r.status,reportedOn:r.reported_on,answerBy:r.answer_by,late:r.status==='reported'&&today>r.answer_by,early:r.reported_on<=addDays(t.start,EARLY_DAYS),visitOn:r.visit_on,visitTime:r.visit_time,payer:r.payer,cost:r.cost_minor,can:this.can(r,t),
   steps:history.rows.filter((s:Row)=>s.repair_id===r.id).map((s:Row)=>({id:s.id,action:s.action,note:s.note,plan:s.plan,at:s.created_at,mine:s.mine,author:s.author,photos:pictures.rows.filter((p:Row)=>p.step_id===s.id).map((p:Row)=>({id:p.id,at:p.at}))}))}))};
 }
 private can(r:Row,t:Tenancy){if(t.cancelled)return [];const closing=t.status==='completed';return Object.entries(steps).filter(([k,s])=>s.side===t.side&&s.from.includes(r.status)&&(!closing||['done','confirm','not_fixed','withdraw'].includes(k))).map(([k])=>k)}
 private clean(...texts:string[]){const found=checkText(texts.join('\n')).fix;if(found.some(f=>/threat|IC number/.test(f)))throw new DomainError(422,'Leave IC numbers and threats out of the report')}
 private async step(tx:QueryPort,rid:string,actor:string,action:string,text:string,plan:unknown,images:Buffer[]){
  const id=randomUUID();await tx.query('INSERT INTO repair_steps(id,repair_id,actor_id,action,note,plan) VALUES($1,$2,$3,$4,$5,$6)',[id,rid,actor,action,text,plan?JSON.stringify(plan):null]);
  for(const b of images)await tx.query('INSERT INTO repair_photos(id,repair_id,step_id,uploader_id,sha256,image_base64) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),rid,id,actor,createHash('sha256').update(b).digest('hex'),b.toString('base64')]);
 }
 private event(tx:QueryPort,tid:string,actor:string,action:string,detail:string){return tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,action,detail])}
 async report(actor:string,tid:string,body:unknown){
  const x=reportInput.parse(body);this.clean(x.area,x.item,x.description);await tenancyFor(this.db,actor,tid);const images=await Promise.all(x.photos.map(p=>cleanImage(p,'jpeg')));
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true),today=this.today();if(t.side!=='tenant')throw new DomainError(403,'The tenant reports repairs');if(!LIVE.includes(t.status))throw new DomainError(409,'Repairs can be reported during the tenancy');if(today<t.start)throw new DomainError(409,'Repairs can be reported once the tenancy starts');
   if((await tx.query("SELECT 1 FROM repairs WHERE tenancy_id=$1 AND lower(area)=lower($2) AND lower(item)=lower($3) AND status NOT IN ('closed','withdrawn')",[tid,x.area,x.item])).rows.length)throw new DomainError(409,'This repair is already open. Add to that report instead.');
   const id=randomUUID();await tx.query('INSERT INTO repairs(id,tenancy_id,reporter_id,kind,area,item,urgency,description,reported_on,answer_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[id,tid,actor,x.kind,x.area,x.item,x.urgency,x.description,today,addDays(today,urgencies[x.urgency].days)]);
   await this.step(tx,id,actor,'report','',null,images);await this.event(tx,tid,actor,'Repair reported',`${x.area}: ${x.item}`);return {id};
  });
 }
 async act(actor:string,rid:string,body:unknown){
  uuid.parse(rid);const x=answer.parse(body),text='note' in x?x.note:'';this.clean(text);const found=(await this.db.query(`SELECT r.tenancy_id FROM repairs r JOIN tenancies t ON t.id=r.tenancy_id WHERE r.id=$2 AND ${partySQL('$1')}`,[actor,rid])).rows[0];if(!found)throw new DomainError(404,'Repair not available');
  const images='photos' in x?await Promise.all(x.photos.map(p=>cleanImage(p,'jpeg'))):[];
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,found.tenancy_id,true),r=(await tx.query('SELECT * FROM repairs WHERE id=$1',[rid])).rows[0],s=steps[x.do];
   if(s.side!==t.side)throw new DomainError(403,s.side==='landlord'?'The landlord does this step':'The tenant does this step');if(!this.can(r,t).includes(x.do))throw new DomainError(409,'This repair has moved on. Refresh and check it again.');
   let plan:Row|null=null;
   if(x.do==='offer'){const today=this.today();if(x.visitOn<today||x.visitOn>addDays(today,60))throw new DomainError(422,'Choose a visit date from today to 60 days ahead');if(x.payer==='tenant'&&!x.note)throw new DomainError(422,'Say why the tenant should pay');plan={visitOn:x.visitOn,visitTime:x.visitTime,payer:x.payer,cost:x.cost===null?null:Math.round(x.cost*100)}}
   if(plan)await tx.query('UPDATE repairs SET status=$2,visit_on=$3,visit_time=$4,payer=$5,cost_minor=$6 WHERE id=$1',[rid,s.to,plan.visitOn,plan.visitTime,plan.payer,plan.cost]);
   else if(x.do==='not_fixed')await tx.query('UPDATE repairs SET status=$2,visit_on=NULL,visit_time=NULL,answer_by=$3 WHERE id=$1',[rid,s.to,addDays(this.today(),urgencies[r.urgency].days)]);
   else if(x.do==='change')await tx.query('UPDATE repairs SET status=$2,visit_on=NULL,visit_time=NULL,payer=NULL,cost_minor=NULL WHERE id=$1',[rid,s.to]);
   else await tx.query('UPDATE repairs SET status=$2 WHERE id=$1',[rid,s.to]);
   await this.step(tx,rid,actor,x.do,text,plan,images);await this.event(tx,t.id,actor,s.said,`${r.area}: ${r.item}${plan?.cost?`, about ${ringgit(plan.cost)}`:''}`);return {status:s.to};
  });
 }
 async photo(actor:string,pid:string){
  uuid.parse(pid);const p=(await this.db.query(`SELECT p.sha256,p.image_base64 FROM repair_photos p JOIN repairs r ON r.id=p.repair_id JOIN tenancies t ON t.id=r.tenancy_id WHERE p.id=$2 AND ${partySQL('$1')}`,[actor,pid])).rows[0];if(!p)throw new DomainError(404,'Photo not available');
  const bytes=Buffer.from(p.image_base64,'base64');if(createHash('sha256').update(bytes).digest('hex')!==p.sha256)throw new DomainError(409,'This photo does not match its saved fingerprint');return bytes;
 }
 /** One line per repair that waits for this person. */
 async notices(actor:string):Promise<{steps:NextStep[],open:{tenant:number,landlord:number}}>{
  const today=this.today(),rows=(await this.db.query(`SELECT r.tenancy_id tid,r.area,r.item,r.status,r.urgency,to_char(r.answer_by,'YYYY-MM-DD') answer_by,to_char(r.visit_on,'YYYY-MM-DD') visit_on,p.label,t.creator_id=$1 landlord FROM repairs r JOIN tenancies t ON t.id=r.tenancy_id JOIN properties p ON p.id=t.property_id WHERE ${partySQL('$1')} AND t.status<>'cancelled' AND r.status NOT IN ('closed','withdrawn') ORDER BY (r.urgency='danger') DESC,r.created_at`,[actor])).rows,list:NextStep[]=[];
  for(const r of rows){const thing=`${r.area}: ${r.item}`,add=(title:string,due?:string)=>list.push({kind:'response',workspace:r.landlord?'manager':'tenant',page:'Repairs',tenancyId:r.tid,title,detail:`${thing} · ${r.label}`,...(due?{due}:{})});
   if(r.landlord&&r.status==='reported')add(r.urgency==='danger'?'Answer an urgent repair':'Answer a repair report',r.answer_by);if(r.landlord&&r.status==='agreed'&&today>=r.visit_on)add('Say when the repair is finished',r.visit_on);
   if(!r.landlord&&r.status==='offered')add('Check the repair plan',r.visit_on);if(!r.landlord&&r.status==='done')add('Check that the repair works');if(!r.landlord&&r.status==='declined')add('A repair was declined');}
  return {steps:list,open:{tenant:rows.filter(r=>!r.landlord).length,landlord:rows.filter(r=>r.landlord).length}};
 }
}
