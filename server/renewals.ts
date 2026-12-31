import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {malaysiaToday} from './dates';
import {DomainError} from './domain';
import {overlaps} from './lifecycle';
import {addDays,addMonths,ringgit} from './money-rules';
import {checkText} from './review-text';
import {tenancyFor,uuid,type Tenancy} from './tenancy-access';
const GRACE_DAYS=30,MAX_MONTHS=120;
/** The same two people agree a new period. It becomes its own tenancy, because it needs its own agreement and stamping. */
export class RenewalService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 private event(tx:QueryPort,tid:string,actor:string,action:string,detail:string){return tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,action,detail])}
 private async next(tx:QueryPort,tid:string){return (await tx.query("SELECT t.id,to_char(t.start_date,'YYYY-MM-DD') AS start,to_char(t.end_date,'YYYY-MM-DD') AS last,t.rent_minor rent FROM renewals r JOIN tenancies t ON t.id=r.new_tenancy_id WHERE r.tenancy_id=$1 AND t.status<>'cancelled'",[tid])).rows[0]||null}
 private why(t:Tenancy,next:unknown){return next?'This tenancy is already renewed':t.status==='ending'?'An earlier end date is agreed, so this tenancy cannot be renewed':t.status!=='mutually_confirmed'?'Only an active tenancy can be renewed':this.today()<t.start?'This tenancy has not started yet':this.today()>addDays(t.last,GRACE_DAYS)?`A tenancy can be renewed up to ${GRACE_DAYS} days after its last day. Set up a new tenancy instead.`:''}
 async view(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),next=await this.next(this.db,tid),why=this.why(t,next),start=addDays(t.last,1);
  const p=why?null:(await this.db.query("SELECT id,proposer_id,to_char(end_date,'YYYY-MM-DD') \"end\",rent_minor rent,note FROM renewals WHERE tenancy_id=$1 AND status='pending'",[tid])).rows[0];
  const previous=(await this.db.query("SELECT t.id,to_char(t.start_date,'YYYY-MM-DD') AS start,to_char(COALESCE(t.agreed_end_date,t.end_date),'YYYY-MM-DD') AS last FROM renewals r JOIN tenancies t ON t.id=r.tenancy_id WHERE r.new_tenancy_id=$1",[tid])).rows[0]||null;
  const held=(await this.db.query("SELECT 1 FROM deposits WHERE tenancy_id=$1 AND status='held'",[tid])).rows.length>0;
  return {side:t.side,label:t.label,rent:t.rent,start,suggestedEnd:addDays(addMonths(start,12),-1),canPropose:!why&&!p,pending:p?{id:p.id,mine:p.proposer_id===actor,end:p.end,rent:p.rent,note:p.note}:null,next,previous,depositHeld:held};
 }
 async propose(actor:string,tid:string,body:unknown){
  const x=z.object({endDate:z.string().date(),rent:z.number().finite().min(1).max(100000),note:z.string().trim().max(500).default('')}).strict().parse(body);
  if(checkText(x.note).fix.some(f=>/threat|IC number/.test(f)))throw new DomainError(422,'Leave IC numbers and threats out of the note');
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true),why=this.why(t,await this.next(tx,tid)),start=addDays(t.last,1);if(why)throw new DomainError(409,why);
   if(x.endDate<=start||x.endDate>=addMonths(start,MAX_MONTHS))throw new DomainError(422,'Choose an end date after the new start date, up to 10 years later');
   if((await tx.query("SELECT 1 FROM renewals WHERE tenancy_id=$1 AND status='pending'",[tid])).rows.length)throw new DomainError(409,'A renewal is already waiting for an answer');
   const id=randomUUID();await tx.query('INSERT INTO renewals(id,tenancy_id,proposer_id,end_date,rent_minor,note) VALUES($1,$2,$3,$4,$5,$6)',[id,tid,actor,x.endDate,Math.round(x.rent*100),x.note]);
   await this.event(tx,tid,actor,'Renewal offered',`${ringgit(Math.round(x.rent*100))} each month. Nothing has changed yet.`);return {id};
  });
 }
 async respond(actor:string,rid:string,body:unknown){
  const x=z.object({decision:z.enum(['accept','decline','withdraw'])}).strict().parse(body);uuid.parse(rid);
  const tid=(await this.db.query('SELECT tenancy_id FROM renewals WHERE id=$1',[rid])).rows[0]?.tenancy_id;if(!tid)throw new DomainError(404,'Renewal not available');
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true).catch(e=>{throw e instanceof DomainError&&e.status===404?new DomainError(404,'Renewal not available'):e}),r=(await tx.query("SELECT proposer_id,status,to_char(end_date,'YYYY-MM-DD') \"end\",rent_minor,new_tenancy_id FROM renewals WHERE id=$1",[rid])).rows[0];
   if((r.proposer_id===actor)!==(x.decision==='withdraw'))throw new DomainError(403,x.decision==='withdraw'?'Only the person who offered this can withdraw it':'The other person needs to answer this');
   if(r.status==='accepted'&&x.decision==='accept')return {status:'accepted',tenancyId:r.new_tenancy_id};if(r.status!=='pending')throw new DomainError(409,'This renewal was already answered');
   if(x.decision!=='accept'){const status=x.decision==='decline'?'declined':'withdrawn';await tx.query('UPDATE renewals SET status=$1,responded_at=now() WHERE id=$2',[status,rid]);await this.event(tx,tid,actor,`Renewal ${status}`,'The tenancy continues as it was.');return {status}}
   const why=this.why(t,await this.next(tx,tid)),start=addDays(t.last,1);if(why)throw new DomainError(409,why);
   const property=(await tx.query('SELECT property_id FROM tenancies WHERE id=$1',[tid])).rows[0].property_id;await tx.query('SELECT 1 FROM properties WHERE id=$1 FOR UPDATE',[property]);
   if(await overlaps(tx,property,tid,start,r.end))throw new DomainError(409,'Another confirmed tenancy covers these dates');
   const id=randomUUID();await tx.query("INSERT INTO tenancies(id,property_id,creator_id,start_date,end_date,rent_minor,status) VALUES($1,$2,$3,$4,$5,$6,'mutually_confirmed')",[id,property,t.landlordId,start,r.end,r.rent_minor]);
   await tx.query("INSERT INTO participants(tenancy_id,user_id,role,accepted_version) VALUES($1,$2,'tenant',1)",[id,t.tenantId]);
   await tx.query('INSERT INTO rent_accounts(tenancy_id,payee_name,last4) SELECT $1,payee_name,last4 FROM rent_accounts WHERE tenancy_id=$2',[id,tid]);
   // The deposit stays where it is until the first period is finished, then what is left moves across. See DepositService.settle.
   const moved=(await tx.query("INSERT INTO deposits(id,tenancy_id,plan,total_minor,agency_name,agency_user_id,status,carried_from) SELECT $1,$2,plan,total_minor,agency_name,agency_user_id,'agreed',id FROM deposits WHERE tenancy_id=$3 AND status='held' ON CONFLICT(carried_from) DO UPDATE SET tenancy_id=EXCLUDED.tenancy_id RETURNING id",[randomUUID(),id,tid])).rows.length>0;
   await tx.query("UPDATE renewals SET status='accepted',new_tenancy_id=$1,responded_at=now() WHERE id=$2",[id,rid]);
   await this.event(tx,tid,actor,'Tenancy renewed',moved?'The deposit moves to the new period when this one is complete.':'Both people agreed to a new period.');await this.event(tx,id,actor,'Tenancy mutually confirmed','A new period agreed by the same two people. This is not independent verification.');return {status:'accepted',tenancyId:id};
  });
 }
}
