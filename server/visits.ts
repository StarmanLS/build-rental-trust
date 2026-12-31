import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {malaysiaToday} from './dates';
import {DomainError} from './domain';
import {HomeSearchService} from './homes';
import {publicTitle} from './listing-guide';
import {addDays} from './money-rules';
import {nameSQL} from './tenancy-access';
const uuid=z.string().uuid(),AHEAD=60,MOST_TIMES=40,MOST_ASKED=5;
const when=z.object({on:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),at:z.string().regex(/^(0[89]|1[0-9]):[03]0$/,'Choose a time between 8:00 am and 7:30 pm')}).strict();
const short=z.string().trim().max(300),said=z.enum(['happened','other_absent','i_missed']);
const cols="v.id,v.property_id,to_char(v.on_date,'YYYY-MM-DD') AS \"on\",v.at_time AS at,v.status,v.note,v.close_reason,v.host_said,v.tenant_said,v.matched";
/** Visits before renting: ask, confirm, cancel, and what happened. The tenant gets the full address only once the visit is confirmed. */
export class VisitService{
 constructor(private db:DatabasePort,private clock:()=>Date=()=>new Date()){}
 private now(){const d=this.clock();return malaysiaToday(d)+' '+new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kuala_Lumpur',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(d)}
 private check(x:{on:string,at:string}){if(x.on+' '+x.at<=this.now())throw new DomainError(422,'Choose a time that is still ahead');if(x.on>addDays(this.now().slice(0,10),AHEAD)||addDays(x.on,0)!==x.on)throw new DomainError(422,`Choose a day in the next ${AHEAD} days`)}
 private async owns(q:QueryPort,actor:string,pid:string){uuid.parse(pid);if(!(await q.query('SELECT 1 FROM claims WHERE property_id=$1 AND user_id=$2',[pid,actor])).rows.length)throw new DomainError(404,'Property not available')}
 private event(q:QueryPort,actor:string,action:string,detail:string){return q.query('INSERT INTO events(id,actor_id,action,detail) VALUES($1,$2,$3,$4)',[randomUUID(),actor,action,detail])}
 async addTimes(actor:string,pid:string,body:unknown){
  const x=z.object({times:z.array(when).min(1,'Choose at least one time').max(24)}).strict().parse(body);x.times.forEach(t=>this.check(t));
  return this.db.transaction(async tx=>{
   await this.owns(tx,actor,pid);await tx.query('SELECT 1 FROM properties WHERE id=$1 FOR UPDATE',[pid]);
   for(const t of x.times)await tx.query('INSERT INTO visit_times(id,property_id,on_date,at_time) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[randomUUID(),pid,t.on,t.at]);
   if((await tx.query("SELECT 1 FROM visit_times WHERE property_id=$1 AND to_char(on_date,'YYYY-MM-DD')||' '||at_time>$2",[pid,this.now()])).rows.length>MOST_TIMES)throw new DomainError(409,`Keep up to ${MOST_TIMES} open times for one home`);return {added:x.times.length};
  });
 }
 async removeTime(actor:string,id:string){uuid.parse(id);const r=await this.db.query('DELETE FROM visit_times t WHERE t.id=$1 AND EXISTS(SELECT 1 FROM claims c WHERE c.property_id=t.property_id AND c.user_id=$2) RETURNING id',[id,actor]);if(!r.rows.length)throw new DomainError(404,'This time was already removed');return {removed:true}}
 /** Times nobody has been given yet, and this person's own live visit to the home. */
 async open(actor:string,pid:string){
  await new HomeSearchService(this.db,()=>this.now().slice(0,10)).one(actor,pid);
  const [times,mine]=await Promise.all([this.free(pid),this.db.query(`SELECT ${cols} FROM visits v WHERE v.property_id=$1 AND v.tenant_id=$2 AND v.status IN ('asked','confirmed') AND v.tenant_said IS NULL AND v.host_said IS NULL`,[pid,actor])]);
  return {times:times.map(({on,at})=>({on,at})),mine:mine.rows[0]||null,today:this.now().slice(0,10)};
 }
 private async free(pid:string){return (await this.db.query("SELECT t.id,to_char(t.on_date,'YYYY-MM-DD') AS \"on\",t.at_time AS at FROM visit_times t WHERE t.property_id=$1 AND to_char(t.on_date,'YYYY-MM-DD')||' '||t.at_time>$2 AND NOT EXISTS(SELECT 1 FROM visits v WHERE v.property_id=t.property_id AND v.on_date=t.on_date AND v.at_time=t.at_time AND v.status='confirmed') ORDER BY 2,3",[pid,this.now()])).rows as {id:string,on:string,at:string}[]}
 async ask(actor:string,pid:string,body:unknown){
  const x=when.extend({note:short.default('')}).strict().parse(body);this.check(x);
  const home=await new HomeSearchService(this.db,()=>this.now().slice(0,10)).one(actor,pid);if(home.mine)throw new DomainError(409,'This is your own listing');
  return this.db.transaction(async tx=>{
   // The person, then the home: two requests from one person, or for one time, are taken one after the other.
   await tx.query('SELECT 1 FROM auth_user WHERE id=$1 FOR UPDATE',[actor]);await tx.query('SELECT 1 FROM properties WHERE id=$1 FOR UPDATE',[pid]);
   const live=(await tx.query("SELECT property_id FROM visits WHERE tenant_id=$1 AND status IN ('asked','confirmed') AND tenant_said IS NULL AND host_said IS NULL AND to_char(on_date,'YYYY-MM-DD')||' '||at_time>$2",[actor,this.now()])).rows;
   if(live.some(v=>v.property_id===pid))throw new DomainError(409,'You already asked to visit this home');if(live.length>=MOST_ASKED)throw new DomainError(409,`You have ${MOST_ASKED} visits planned. Finish or cancel one first.`);
   // A visit whose time passed without an answer no longer blocks a new one.
   await tx.query("UPDATE visits SET status='cancelled',close_reason='The time passed without an answer.' WHERE property_id=$1 AND tenant_id=$2 AND status='asked'",[pid,actor]);await tx.query("UPDATE visits SET tenant_said='i_missed' WHERE property_id=$1 AND tenant_id=$2 AND status='confirmed' AND tenant_said IS NULL AND host_said IS NULL",[pid,actor]);
   if((await tx.query("SELECT 1 FROM visits WHERE property_id=$1 AND on_date=$2 AND at_time=$3 AND status='confirmed'",[pid,x.on,x.at])).rows.length)throw new DomainError(409,'Someone else has this time. Choose another.');
   const host=(await tx.query("SELECT user_id FROM claims WHERE property_id=$1 AND status='document_reviewed' LIMIT 1",[pid])).rows[0].user_id,id=randomUUID();
   await tx.query('INSERT INTO visits(id,property_id,host_id,tenant_id,on_date,at_time,note) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,pid,host,actor,x.on,x.at,x.note]);await this.event(tx,actor,'Asked to visit a home',`${home.title}, ${x.on} ${x.at}`);return {id,status:'asked'};
  });
 }
 private async locked(tx:QueryPort,actor:string,id:string){uuid.parse(id);const p=(await tx.query('SELECT property_id FROM visits WHERE id=$1 AND (host_id=$2 OR tenant_id=$2)',[id,actor])).rows[0];if(!p)throw new DomainError(404,'Visit not available');await tx.query('SELECT 1 FROM properties WHERE id=$1 FOR UPDATE',[p.property_id]);const v=(await tx.query("SELECT v.*,to_char(v.on_date,'YYYY-MM-DD') AS day,p.label,p.kind FROM visits v JOIN properties p ON p.id=v.property_id WHERE v.id=$1 FOR UPDATE OF v",[id])).rows[0];return {...v,host:v.host_id===actor,past:v.day+' '+v.at_time<=this.now()}}
 async answer(actor:string,id:string,body:unknown){
  const x=z.object({accept:z.boolean(),text:short.default('')}).strict().parse(body);if(!x.accept&&x.text.length<5)throw new DomainError(422,'Say why, so they can choose another time');
  return this.db.transaction(async tx=>{
   const v=await this.locked(tx,actor,id);if(!v.host)throw new DomainError(403,'Only the person showing the home can answer');if(v.status!=='asked')throw new DomainError(409,'This request was already answered');
   if(!x.accept){await tx.query("UPDATE visits SET status='declined',closed_by=$2,close_reason=$3,answered_at=now() WHERE id=$1",[id,actor,x.text]);await this.event(tx,actor,'Visit request declined',v.label);return {status:'declined'}}
   if(v.past)throw new DomainError(409,'This time has passed');
   if((await tx.query("SELECT 1 FROM visits WHERE property_id=$1 AND on_date=$2 AND at_time=$3 AND status='confirmed'",[v.property_id,v.day,v.at_time])).rows.length)throw new DomainError(409,'You already confirmed someone else for this time');
   await tx.query("UPDATE visits SET status='confirmed',meeting=$2,answered_at=now() WHERE id=$1",[id,x.text]);await this.event(tx,actor,'Visit confirmed',`${v.label}, ${v.day} ${v.at_time}`);return {status:'confirmed'};
  });
 }
 async cancel(actor:string,id:string,body:unknown){
  const x=z.object({reason:short.default('')}).strict().parse(body);
  return this.db.transaction(async tx=>{const v=await this.locked(tx,actor,id);if(!['asked','confirmed'].includes(v.status)||v.host_said||v.tenant_said)throw new DomainError(409,'This visit is already closed');if(v.status==='confirmed'&&v.past)throw new DomainError(409,'This time has passed. Say what happened instead.');if(v.status==='confirmed'&&x.reason.length<5)throw new DomainError(422,'Give a short reason, so nobody is left waiting');
   await tx.query("UPDATE visits SET status='cancelled',closed_by=$2,close_reason=$3 WHERE id=$1",[id,actor,x.reason]);await this.event(tx,actor,'Visit cancelled',`${publicTitle(v.label,v.kind)}, ${v.day} ${v.at_time}`);return {status:'cancelled'}});
 }
 /** Each person says what happened. Neither answer is treated as proof on its own. */
 async outcome(actor:string,id:string,body:unknown){
  const x=z.object({said,matched:z.enum(['yes','partly','no']).optional()}).strict().parse(body);
  return this.db.transaction(async tx=>{const v=await this.locked(tx,actor,id);if(v.status!=='confirmed')throw new DomainError(409,'This visit was not confirmed');if(!v.past)throw new DomainError(409,'You can say what happened after the visit');if(v.host?v.host_said:v.tenant_said)throw new DomainError(409,'You already answered');
   if(v.host&&x.matched)throw new DomainError(422,'Only the visitor can say this');if(!v.host&&x.said==='happened'&&!x.matched)throw new DomainError(422,'Say if the home matched its listing');
   await tx.query(v.host?'UPDATE visits SET host_said=$2 WHERE id=$1':'UPDATE visits SET tenant_said=$2,matched=$3 WHERE id=$1',v.host?[id,x.said]:[id,x.said,x.said==='happened'?x.matched:null]);return {saved:true}});
 }
 async all(actor:string){
  const now=this.now(),rows=(await this.db.query(`SELECT ${cols},v.host_id=$1 AS host,p.label,p.kind,p.address,l.unit_details,v.meeting,v.closed_by=$1 closed_by_me,v.closed_by IS NULL lapsed,${nameSQL('CASE WHEN v.host_id=$1 THEN v.tenant_id ELSE v.host_id END')} other FROM visits v JOIN properties p ON p.id=v.property_id LEFT JOIN property_listings l ON l.property_id=p.id WHERE v.host_id=$1 OR v.tenant_id=$1 ORDER BY v.on_date DESC,v.at_time DESC LIMIT 200`,[actor])).rows;
  const homes=(await this.db.query('SELECT p.id,p.label,l.listing_status FROM claims c JOIN properties p ON p.id=c.property_id JOIN property_listings l ON l.property_id=p.id WHERE c.user_id=$1 AND l.listing_status<>\'withdrawn\' ORDER BY p.label',[actor])).rows;
  return {today:now.slice(0,10),now,homes:await Promise.all(homes.map(async h=>({...h,times:await this.free(h.id)}))),visits:rows.map((r:any)=>{const {label,address,unit_details,kind,meeting,...v}=r,past=`${v.on} ${v.at}`<=now,exact=v.host||v.status==='confirmed';
   return {...v,past,title:v.host?label:publicTitle(label,kind),address:exact?address:null,unit:exact?unit_details||null:null,meeting:exact?meeting:''}})};
 }
}
