import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {malaysiaToday} from './dates';
import {DomainError} from './domain';
const uuid=z.string().uuid(),day=z.string().date();
const note=z.string().trim().max(500).default('');
export const lastDay='COALESCE(t.agreed_end_date,t.end_date)';
/** Calculated from the dates each time it is read. $today is a Malaysia date, passed as the numbered parameter. */
export const phaseSQL=(today:string)=>`CASE WHEN t.status='mutually_confirmed' AND ${today}::date<t.start_date THEN 'upcoming' WHEN t.status IN ('mutually_confirmed','ending') AND ${today}::date>${lastDay} THEN 'term_ended' WHEN t.status='mutually_confirmed' THEN 'active' ELSE t.status END`;
/** A request that its own dates have overtaken can no longer be accepted. */
export const lapsedSQL=(today:string)=>`((x.kind='cancel' AND ${today}::date>=t.start_date) OR (x.kind='end_early' AND ${today}::date>t.end_date))`;
/** Statuses in which two people already hold a confirmed record together. */
export const sharedStatuses=['mutually_confirmed','ending','completed','cancelled'];
const shown=(iso:string)=>new Date(iso+'T00:00:00Z').toLocaleDateString('en-MY',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
type Row={id:string,property_id:string,creator_id:string,status:string,version:number,start:string,end:string,agreed:string|null,last:string,other_id:string|null};

/** True when another confirmed or ending tenancy already covers any of these days. Lock the property first. */
export async function overlaps(tx:QueryPort,propertyId:string,tenancyId:string,start:string,end:string){
 return (await tx.query(`SELECT 1 FROM tenancies t WHERE t.property_id=$1 AND t.id<>$2 AND t.status IN ('mutually_confirmed','ending') AND t.start_date<=$4::date AND ${lastDay}>=$3::date LIMIT 1`,[propertyId,tenancyId,start,end])).rows.length>0;
}
/** Both sides record what they agreed. Nothing here is a legal termination, a finding of fault or a deposit decision. */
export class LifecycleService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 private async load(tx:QueryPort,actor:string,tid:string):Promise<Row>{
  uuid.parse(tid);
  const t=(await tx.query(`SELECT t.id,t.property_id,t.creator_id,t.status,t.version,to_char(t.start_date,'YYYY-MM-DD') AS start,to_char(t.end_date,'YYYY-MM-DD') AS "end",to_char(t.agreed_end_date,'YYYY-MM-DD') agreed,to_char(${lastDay},'YYYY-MM-DD') AS last,(SELECT p.user_id FROM participants p WHERE p.tenancy_id=t.id LIMIT 1) other_id FROM tenancies t WHERE t.id=$1 AND (t.creator_id=$2 OR EXISTS(SELECT 1 FROM participants p WHERE p.tenancy_id=t.id AND p.user_id=$2)) FOR UPDATE OF t`,[tid,actor])).rows[0];
  if(!t)throw new DomainError(404,'Tenancy not available');return t;
 }
 private async event(tx:QueryPort,actor:string,tid:string,action:string,detail:string){await tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,action,detail])}
 async editTerms(actor:string,tid:string,body:unknown){
  const x=z.object({startDate:day,endDate:day,rent:z.number().finite().min(1).max(100000)}).strict().refine(v=>v.endDate>v.startDate,'End date must follow start date').parse(body);
  return this.db.transaction(async tx=>{
   const t=await this.load(tx,actor,tid);if(t.creator_id!==actor)throw new DomainError(403,'Only the person who created this draft can edit it');
   if(t.status==='invitation_sent')throw new DomainError(409,'Revoke the pending invitation before editing the terms');
   if(t.status!=='draft')throw new DomainError(409,'Confirmed terms cannot be edited');
   await tx.query('UPDATE tenancies SET start_date=$1,end_date=$2,rent_minor=$3,version=version+1 WHERE id=$4',[x.startDate,x.endDate,Math.round(x.rent*100),tid]);
   await this.event(tx,actor,tid,'Tenancy draft edited',`Version ${t.version+1}. Earlier invitations cannot be used for the new terms.`);
   return {version:t.version+1,overlapWarning:await overlaps(tx,t.property_id,tid,x.startDate,x.endDate)};
  });
 }
 async cancelDraft(actor:string,tid:string){
  return this.db.transaction(async tx=>{
   const t=await this.load(tx,actor,tid);if(t.creator_id!==actor)throw new DomainError(403,'Only the person who created this draft can cancel it');
   if(t.status==='cancelled')return {status:'cancelled',replayed:true};
   if(!['draft','invitation_sent'].includes(t.status))throw new DomainError(409,'The other person must agree before a confirmed tenancy is cancelled');
   await tx.query("UPDATE invitations SET status='revoked' WHERE tenancy_id=$1 AND status='pending'",[tid]);
   await tx.query("UPDATE tenancies SET status='cancelled',closed_at=now() WHERE id=$1",[tid]);await this.event(tx,actor,tid,'Tenancy draft cancelled','Any pending invitation was revoked.');return {status:'cancelled'};
  });
 }
 async propose(actor:string,tid:string,body:unknown){
  const reason=z.string().trim().min(5,'Add a short reason').max(500);
  const x=z.discriminatedUnion('kind',[z.object({kind:z.literal('cancel'),reason}).strict(),z.object({kind:z.literal('end_early'),reason,endDate:day}).strict(),z.object({kind:z.literal('complete'),reason:note}).strict()]).parse(body),today=this.today();
  return this.db.transaction(async tx=>{
   const t=await this.load(tx,actor,tid);this.check(t,x.kind,today,x.kind==='end_early'?x.endDate:null);
   await tx.query(`UPDATE tenancy_proposals SET status='lapsed',responded_at=now() WHERE id IN (SELECT x.id FROM tenancy_proposals x JOIN tenancies t ON t.id=x.tenancy_id WHERE t.id=$1 AND x.status='pending' AND ${lapsedSQL('$2')})`,[tid,today]);
   if((await tx.query("SELECT 1 FROM tenancy_proposals WHERE tenancy_id=$1 AND status='pending'",[tid])).rows.length)throw new DomainError(409,'A request on this tenancy is already awaiting a response');
   const id=randomUUID();await tx.query('INSERT INTO tenancy_proposals(id,tenancy_id,proposer_id,kind,end_date,reason) VALUES($1,$2,$3,$4,$5,$6)',[id,tid,actor,x.kind,x.kind==='end_early'?x.endDate:null,x.reason]);
   await this.event(tx,actor,tid,{cancel:'Cancellation requested',end_early:'Earlier end date proposed',complete:'Completion requested'}[x.kind],(x.kind==='end_early'?`Proposed end date: ${shown(x.endDate)}. `:'')+'Awaiting the other person’s response. Nothing has changed yet.');
   return {id,status:'pending'};
  });
 }
 private check(t:Row,kind:string,today:string,endDate:string|null){
  if(kind==='complete'){
   if(!['mutually_confirmed','ending'].includes(t.status))throw new DomainError(409,'Only a confirmed tenancy can be completed');
   if(today<t.last)throw new DomainError(409,`This tenancy can be completed on or after ${shown(t.last)}`);return;
  }
  if(t.status!=='mutually_confirmed')throw new DomainError(409,t.status==='ending'?'An end date is already agreed for this tenancy':'Only a confirmed tenancy can be changed this way');
  if(kind==='cancel'){if(today>=t.start)throw new DomainError(409,'This tenancy has started. Propose an earlier end date instead.');return}
  if(today<t.start)throw new DomainError(409,'This tenancy has not started. Ask to cancel it instead.');
  if(today>t.end)throw new DomainError(409,'The end date has passed. Confirm that the tenancy is complete instead.');
  if(!endDate||endDate<t.start||endDate>=t.end)throw new DomainError(422,`Choose an end date from ${shown(t.start)} and before ${shown(t.end)}`);
 }
 private async proposal(tx:QueryPort,actor:string,pid:string){
  uuid.parse(pid);const found=(await tx.query('SELECT tenancy_id FROM tenancy_proposals WHERE id=$1',[pid])).rows[0];if(!found)throw new DomainError(404,'Request not available');
  // The tenancy is locked first, so two responses are always handled one after the other.
  let t:Row;try{t=await this.load(tx,actor,found.tenancy_id)}catch(e){throw e instanceof DomainError?new DomainError(404,'Request not available'):e}
  return {t,p:(await tx.query("SELECT *,to_char(end_date,'YYYY-MM-DD') wanted FROM tenancy_proposals WHERE id=$1",[pid])).rows[0]};
 }
 async respond(actor:string,pid:string,body:unknown){
  const x=z.object({decision:z.enum(['accept','decline']),note}).strict().parse(body),today=this.today(),wanted=x.decision==='accept'?'accepted':'declined';
  return this.db.transaction(async tx=>{
   const {t,p}=await this.proposal(tx,actor,pid);
   if(p.proposer_id===actor)throw new DomainError(403,'The other person needs to respond to your request');
   if(p.status===wanted)return {status:wanted,tenancyStatus:t.status,replayed:true};
   if(p.status!=='pending')throw new DomainError(409,'This request is no longer awaiting a response');
   if(wanted==='accepted')this.check(t,p.kind,today,p.wanted);
   await tx.query('UPDATE tenancy_proposals SET status=$1,responder_id=$2,response_note=$3,responded_at=now() WHERE id=$4',[wanted,actor,x.note,pid]);
   let status=t.status;
   if(wanted==='accepted'){
    status={cancel:'cancelled',end_early:'ending',complete:'completed'}[p.kind as 'cancel'];
    await tx.query("UPDATE tenancies SET status=$1,agreed_end_date=COALESCE($2::date,agreed_end_date),closed_at=CASE WHEN $1 IN ('cancelled','completed') THEN now() END WHERE id=$3",[status,p.wanted,t.id]);
   }
   const what={cancel:['Tenancy cancelled by both people','Cancellation declined'],end_early:['Earlier end date agreed','Earlier end date declined'],complete:['Tenancy completed','Completion declined']}[p.kind as 'cancel'];
   await this.event(tx,actor,t.id,what[wanted==='accepted'?0:1],wanted==='accepted'?(p.kind==='end_early'?`Both people agreed the end date ${shown(p.wanted)}. `:'')+'A record of what both people said, not a legal decision.':'The tenancy continues as it was.');
   return {status:wanted,tenancyStatus:status};
  });
 }
 async withdraw(actor:string,pid:string){
  return this.db.transaction(async tx=>{
   const {t,p}=await this.proposal(tx,actor,pid);if(p.proposer_id!==actor)throw new DomainError(403,'Only the person who sent this request can withdraw it');
   if(p.status==='withdrawn')return {status:'withdrawn',replayed:true};if(p.status!=='pending')throw new DomainError(409,'This request is no longer awaiting a response');
   await tx.query("UPDATE tenancy_proposals SET status='withdrawn',responded_at=now() WHERE id=$1",[pid]);await this.event(tx,actor,t.id,'Request withdrawn','The tenancy continues as it was.');return {status:'withdrawn'};
  });
 }
 async openDispute(actor:string,tid:string,body:unknown){
  const x=z.object({reason:z.string().trim().min(10,'Describe what you disagree about, in at least 10 characters').max(1000)}).strict().parse(body);
  return this.db.transaction(async tx=>{
   const t=await this.load(tx,actor,tid);if(!t.other_id||!sharedStatuses.includes(t.status))throw new DomainError(409,'A disagreement needs a tenancy that both people confirmed');
   if((await tx.query("SELECT 1 FROM tenancy_disputes WHERE tenancy_id=$1 AND opened_by=$2 AND status='open'",[tid,actor])).rows.length)throw new DomainError(409,'You already have an open disagreement on this tenancy');
   const id=randomUUID();await tx.query('INSERT INTO tenancy_disputes(id,tenancy_id,opened_by,reason) VALUES($1,$2,$3,$4)',[id,tid,actor,x.reason]);
   await this.event(tx,actor,tid,'Disagreement recorded','One person’s account. The tenancy and everyone’s access stay the same.');return {id,status:'open'};
  });
 }
 async resolveDispute(actor:string,did:string,body:unknown){
  uuid.parse(did);const x=z.object({note}).strict().parse(body);
  return this.db.transaction(async tx=>{
   const d=(await tx.query('SELECT * FROM tenancy_disputes WHERE id=$1 FOR UPDATE',[did])).rows[0];if(!d)throw new DomainError(404,'Record not available');
   const member=(await tx.query('SELECT 1 FROM tenancies t WHERE t.id=$1 AND (t.creator_id=$2 OR EXISTS(SELECT 1 FROM participants p WHERE p.tenancy_id=t.id AND p.user_id=$2))',[d.tenancy_id,actor])).rows.length;if(!member)throw new DomainError(404,'Record not available');
   if(d.opened_by!==actor)throw new DomainError(403,'Only the person who opened this can mark it resolved');if(d.status==='resolved')return {status:'resolved',replayed:true};
   await tx.query("UPDATE tenancy_disputes SET status='resolved',resolution_note=$1,resolved_at=now() WHERE id=$2",[x.note,did]);await this.event(tx,actor,d.tenancy_id,'Disagreement marked resolved','Marked by the person who opened it.');return {status:'resolved'};
  });
 }
}
