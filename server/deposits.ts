import {useOf} from './agreement-text';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {malaysiaToday} from './dates';
import {DomainError} from './domain';
import type {JudgeService} from './judge';
import {CLAIM_DAYS,addDays,depositAmount,interest,interestShares,type Plan} from './money-rules';
import {tenancyFor,uuid,type Tenancy} from './tenancy-access';
type Row={id:string,plan:Plan,total_minor:number,agency_name:string,agency_user_id:string|null,status:string,held_on:string|null,released_on:string|null,claims_waived_at:string|null,waits_for:boolean,moves_to:string|null};
/**
 * The deposit rules, run with pretend money. Holding real deposits and paying interest needs a licensed bank or trustee in Malaysia,
 * so no real payment can be made from here.
 */
export class DepositService{
 constructor(private db:DatabasePort,private judge:JudgeService,private today:()=>string=malaysiaToday){}
 private async row(tx:QueryPort,tid:string):Promise<Row|undefined>{return (await tx.query("SELECT id,plan,total_minor,agency_name,agency_user_id,status,to_char(held_on,'YYYY-MM-DD') held_on,to_char(released_on,'YYYY-MM-DD') released_on,claims_waived_at,EXISTS(SELECT 1 FROM deposits o WHERE o.id=d.carried_from AND o.status='held') waits_for,(SELECT n.tenancy_id FROM deposits n JOIN tenancies t ON t.id=n.tenancy_id WHERE n.carried_from=d.id AND t.status IN ('mutually_confirmed','ending') AND n.status IN ('agreed','held')) moves_to FROM deposits d WHERE d.tenancy_id=$1",[tid])).rows[0]}
 private async business(tx:QueryPort,tid:string){return useOf((await tx.query('SELECT p.kind FROM tenancies t JOIN properties p ON p.id=t.property_id WHERE t.id=$1',[tid])).rows[0].kind)==='business'}
 private event(tx:QueryPort,tid:string,actor:string|null,action:string,detail:string){return tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,action,detail])}
 private shares(d:Row,to:string){const n=(p:number)=>d.held_on?interest(d.total_minor,p,d.held_on,to):0;return {tenant:n(interestShares.tenant),landlord:n(interestShares.landlord),agency:d.agency_name?n(interestShares.agency):0,platform:n(interestShares.platform)}}
 async view(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),business=await this.business(this.db,tid),before=(await this.db.query('SELECT o.tenancy_id FROM deposits d JOIN deposits o ON o.id=d.carried_from WHERE d.tenancy_id=$1',[tid])).rows[0];if(before)await this.settle(before.tenancy_id);await this.settle(tid);
  const d=await this.row(this.db,tid),today=this.today();if(!d)return {side:t.side,label:t.label,business,offeredPlan:(await this.db.query("SELECT terms->>'plan' plan FROM offer_letters WHERE tenancy_id=$1 AND status='accepted'",[tid])).rows[0]?.plan as string|undefined,rent:t.rent,canPropose:t.status==='mutually_confirmed',deposit:null};
  const cases=(await this.db.query('SELECT id,item,amount_minor amount,status,final_minor final FROM judge_cases WHERE deposit_id=$1 ORDER BY created_at',[d.id])).rows,entries=(await this.db.query("SELECT kind,amount_minor amount,to_char(entry_on,'YYYY-MM-DD') \"on\" FROM deposit_entries WHERE deposit_id=$1 ORDER BY array_position(ARRAY['paid_in','moved_in','to_tenant','to_landlord','moved_on'],kind) NULLS LAST,array_position(ARRAY['interest_tenant','interest_landlord','interest_agency','interest_platform'],kind)",[d.id])).rows;
  const done=t.status==='completed',claimBy=done?addDays(t.closed!,CLAIM_DAYS):null,canClaim=done&&d.status==='held'&&!d.claims_waived_at&&today<=claimBy!;
  return {side:t.side,label:t.label,business,rent:t.rent,canPropose:t.status==='mutually_confirmed'&&['proposed','declined'].includes(d.status),deposit:{plan:d.plan,total:d.total_minor,agencyName:d.agency_name,status:d.status,heldOn:d.held_on,releasedOn:d.released_on,completed:done,waitsForLastPeriod:d.waits_for,movesOn:!!d.moves_to,claimBy,canClaim,cases,entries,interest:this.shares(d,d.released_on||today)}};
 }
 async propose(actor:string,tid:string,body:unknown){
  const x=z.object({plan:z.enum(['1+1','2+0.5','3+1']),agencyName:z.string().trim().max(100).default(''),agencyEmail:z.string().trim().toLowerCase().email().or(z.literal('')).default('')}).strict().parse(body);
  if(x.agencyEmail&&!x.agencyName)throw new DomainError(422,'Enter the agency’s name');
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true);if(t.side!=='landlord')throw new DomainError(403,'The landlord proposes the deposit');if(t.status!=='mutually_confirmed')throw new DomainError(409,'A deposit can be set up only for a confirmed tenancy');
   if(x.plan==='3+1'&&!await this.business(tx,tid))throw new DomainError(422,'This deposit is only for shops, offices and warehouses');
   const old=await this.row(tx,tid);if(old&&!['proposed','declined'].includes(old.status))throw new DomainError(409,'This deposit is already agreed');
   let agency:string|null=null;if(x.agencyEmail){agency=(await tx.query('SELECT id FROM auth_user WHERE lower(email)=$1 AND email_verified',[x.agencyEmail])).rows[0]?.id;if(!agency||agency===t.tenantId)throw new DomainError(422,'No agency account uses that email')}
   await tx.query("INSERT INTO deposits(id,tenancy_id,plan,total_minor,agency_name,agency_user_id,status) VALUES($1,$2,$3,$4,$5,$6,'proposed') ON CONFLICT(tenancy_id) DO UPDATE SET plan=EXCLUDED.plan,total_minor=EXCLUDED.total_minor,agency_name=EXCLUDED.agency_name,agency_user_id=EXCLUDED.agency_user_id,status='proposed'",[randomUUID(),tid,x.plan,depositAmount(t.rent,x.plan),x.agencyName,agency]);
   await this.event(tx,tid,actor,'Deposit proposed','The tenant can agree or decline.');return {status:'proposed'};
  });
 }
 async respond(actor:string,tid:string,body:unknown){
  const x=z.object({accept:z.boolean(),plan:z.enum(['1+1','2+0.5','3+1'])}).strict().parse(body);
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true),d=await this.row(tx,tid);if(t.side!=='tenant')throw new DomainError(403,'The tenant answers this proposal');if(d?.status!=='proposed'||t.status!=='mutually_confirmed')throw new DomainError(409,'There is no deposit proposal to answer');
   if(d.plan!==x.plan)throw new DomainError(409,'The proposal has changed. Reload and read it again.');
   const status=x.accept?'agreed':'declined';await tx.query('UPDATE deposits SET status=$1 WHERE id=$2',[status,d.id]);await this.event(tx,tid,actor,x.accept?'Deposit agreed':'Deposit declined','No money has moved.');return {status};
  });
 }
 async payIn(actor:string,tid:string){
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true),d=await this.row(tx,tid);if(t.side!=='tenant')throw new DomainError(403,'The tenant pays the deposit in');if(d?.status!=='agreed'||!['mutually_confirmed','ending'].includes(t.status))throw new DomainError(409,'This deposit is not ready to be paid in');
   if(d.waits_for)throw new DomainError(409,'Your deposit from the last period moves across, so there is nothing to pay in');
   const today=this.today();await tx.query("UPDATE deposits SET status='held',held_on=$1 WHERE id=$2",[today,d.id]);await tx.query("INSERT INTO deposit_entries(id,deposit_id,kind,amount_minor,entry_on) VALUES($1,$2,'paid_in',$3,$4)",[randomUUID(),d.id,d.total_minor,today]);
   await this.event(tx,tid,actor,'Deposit held','Pretend money for this demonstration. Interest starts today.');return {status:'held'};
  });
 }
 /** The landlord can return the deposit at once instead of waiting for the claim days to pass. */
 async waive(actor:string,tid:string){
  await this.db.transaction(async tx=>{const t=await tenancyFor(tx,actor,tid,true),d=await this.row(tx,tid);if(t.side!=='landlord')throw new DomainError(403,'Only the landlord can do this');if(d?.status!=='held'||t.status!=='completed')throw new DomainError(409,'The deposit can be returned once the tenancy is complete');
   await tx.query('UPDATE deposits SET claims_waived_at=COALESCE(claims_waived_at,now()) WHERE id=$1',[d.id])});
  await this.settle(tid);return {saved:true};
 }
 /** Pays out when nothing is left to decide: every case closed, and the claim days passed or given up. Safe to call at any time. */
 async settle(tid:string){
  await this.judge.settle(tid);if(!(await this.db.query("SELECT 1 FROM deposits d JOIN tenancies t ON t.id=d.tenancy_id WHERE d.tenancy_id=$1 AND d.status='held' AND t.status IN ('completed','cancelled')",[tid])).rows.length)return;
  await this.db.transaction(async tx=>{
   const owner=(await tx.query('SELECT creator_id FROM tenancies WHERE id=$1',[tid])).rows[0].creator_id,t:Tenancy=await tenancyFor(tx,owner,tid,true),d=await this.row(tx,tid),today=this.today();if(d?.status!=='held')return;
   if(t.status==='completed'){if(!d.claims_waived_at&&today<=addDays(t.closed!,CLAIM_DAYS))return;if((await tx.query("SELECT 1 FROM judge_cases WHERE deposit_id=$1 AND status<>'closed'",[d.id])).rows.length)return}else if(t.status!=='cancelled')return;
   const claimed=Number((await tx.query('SELECT COALESCE(sum(final_minor),0) n FROM judge_cases WHERE deposit_id=$1',[d.id])).rows[0].n),toLandlord=Math.min(d.total_minor,claimed),rest=d.total_minor-toLandlord,i=this.shares(d,today);
   // After a renewal, what is left becomes the deposit of the new period. The new tenancy is locked too, so it cannot be cancelled halfway.
   const next=rest&&d.moves_to?(await tx.query("SELECT n.id,n.tenancy_id FROM tenancies t JOIN deposits n ON n.tenancy_id=t.id WHERE t.id=$1 AND t.status IN ('mutually_confirmed','ending') AND n.status='agreed' FOR UPDATE",[d.moves_to])).rows[0]:null;
   for(const [kind,amount] of [[next?'moved_on':'to_tenant',rest],['to_landlord',toLandlord],['interest_tenant',i.tenant],['interest_landlord',i.landlord],['interest_agency',i.agency],['interest_platform',i.platform]] as const)await tx.query('INSERT INTO deposit_entries(id,deposit_id,kind,amount_minor,entry_on) VALUES($1,$2,$3,$4,$5)',[randomUUID(),d.id,kind,amount,today]);
   await tx.query("UPDATE deposits SET status='released',released_on=$1 WHERE id=$2",[today,d.id]);if(next){await tx.query("UPDATE deposits SET status='held',held_on=$1,total_minor=$2 WHERE id=$3",[today,rest,next.id]);await tx.query("INSERT INTO deposit_entries(id,deposit_id,kind,amount_minor,entry_on) VALUES($1,$2,'moved_in',$3,$4)",[randomUUID(),next.id,rest,today]);await this.event(tx,next.tenancy_id,null,'Deposit held','Moved from the last period. Interest starts again today.')}
   await this.event(tx,tid,null,next?'Deposit moved to the new period':'Deposit released',next?toLandlord?'Agreed or decided amounts went to the landlord. The rest moved to the new period.':'The full deposit moved to the new period.':toLandlord?'Agreed or decided amounts went to the landlord. The rest went to the tenant.':'The tenant received the full deposit.');
  });
 }
 /** An agency sees its own share and nothing about the two people. */
 async agency(actor:string){
  const rows=(await this.db.query("SELECT d.tenancy_id,p.label FROM deposits d JOIN tenancies t ON t.id=d.tenancy_id JOIN properties p ON p.id=t.property_id WHERE d.agency_user_id=$1 AND d.status IN ('held','released') ORDER BY d.held_on",[actor])).rows,out=[];
  for(const r of rows){await this.settle(r.tenancy_id);const d=(await this.row(this.db,r.tenancy_id))!;out.push({label:r.label,status:d.status,heldOn:d.held_on,releasedOn:d.released_on,total:d.total_minor,share:this.shares(d,d.released_on||this.today()).agency})}
  return out;
 }
}
