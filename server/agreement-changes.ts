import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {agreementPDF,canPrint} from './agreement-pdf';
import {fullName,optionsInput,stopUnlawful} from './agreements';
import {defaults,useOf,writeChange,type Body,type Options} from './agreement-text';
import {malaysiaToday} from './dates';
import {DomainError} from './domain';
import {checkText} from './review-text';
import {tenancyFor,uuid,type Tenancy} from './tenancy-access';
const input=z.object({items:optionsInput.pick({bills:true,repairLimit:true,occupants:true,pets:true,smoking:true,noticeMonths:true}).partial().strict(),extra:z.string().trim().max(1000).default(''),effectiveOn:z.string().date(),fullName,agree:z.literal(true)}).strict();
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
/** Small changes to a signed agreement. Rent, dates and people are not changed here: that is a renewal and a new agreement. */
export class AgreementChangeService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 private event(tx:QueryPort,tid:string,actor:string,action:string,detail:string){return tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,action,detail])}
 private signatures(tx:QueryPort,id:string){return tx.query(`SELECT side,full_name name,to_char(signed_at AT TIME ZONE 'Asia/Kuala_Lumpur','YYYY-MM-DD HH24:MI') "at" FROM agreement_change_signatures WHERE change_id=$1 ORDER BY signed_at`,[id]).then(r=>r.rows)}
 private async base(tx:QueryPort,tid:string){
  const a=(await tx.query("SELECT id,options,body,to_char(signed_on,'YYYY-MM-DD') signed_on FROM agreements WHERE tenancy_id=$1 AND status='signed'",[tid])).rows[0];if(!a)return null;
  const rows=(await tx.query("SELECT id,number,proposer_id,items,body,sha256,to_char(effective_on,'YYYY-MM-DD') effective,to_char(signed_on,'YYYY-MM-DD') signed_on,status FROM agreement_changes WHERE agreement_id=$1 ORDER BY number",[a.id])).rows;
  return {a,rows,now:Object.assign({},defaults,a.options,...rows.filter(r=>r.status==='signed').map(r=>r.items)) as Options};
 }
 private open(t:Tenancy){return ['mutually_confirmed','ending'].includes(t.status)}
 async view(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),b=await this.base(this.db,tid);if(!b)return {side:t.side,signed:false as const};
  const rows=b.rows.filter(r=>r.status!=='withdrawn');
  return {side:t.side,signed:true as const,use:useOf(JSON.parse(b.a.body).facts.kind),options:b.now,today:this.today(),last:t.last,canPropose:this.open(t)&&!rows.some(r=>r.status==='pending'),changes:await Promise.all(rows.map(async r=>({id:r.id,number:r.number,mine:r.proposer_id===actor,status:r.status,body:JSON.parse(r.body) as Body,sha256:r.sha256,effectiveOn:r.effective,signedOn:r.signed_on,signatures:await this.signatures(this.db,r.id),open:this.open(t)&&r.status==='pending'})))};
 }
 /** The person who asks for the change signs it at the same time, so it is complete as soon as the other person signs. */
 async propose(actor:string,tid:string,body:unknown){
  const x=input.parse(body);if(checkText(x.extra).fix.some(f=>/threat|IC number/.test(f)))throw new DomainError(422,'Leave IC numbers and threats out of the change');
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true),b=await this.base(tx,tid);if(!b)throw new DomainError(409,'Both people must sign the agreement before it can be changed');if(!this.open(t))throw new DomainError(409,'An agreement can be changed only while the tenancy is active');
   if(b.rows.some(r=>r.status==='pending'))throw new DomainError(409,'A change is already waiting for a signature');
   if(x.effectiveOn<this.today()||x.effectiveOn<t.start||x.effectiveOn>t.last)throw new DomainError(422,'Choose a start date from today to the last day of the tenancy');
   const items=Object.fromEntries(Object.entries(x.items).filter(([k,v])=>v!==undefined&&v!==b.now[k as keyof Options]));if(!Object.keys(items).length&&!x.extra)throw new DomainError(422,'Choose something to change');
   stopUnlawful(x.extra,useOf(JSON.parse(b.a.body).facts.kind));
   if(useOf(JSON.parse(b.a.body).facts.kind)==='business'&&['pets','smoking','occupants'].some(k=>k in items))throw new DomainError(422,'That rule is only for homes');
   const number=(b.rows.at(-1)?.number||0)+1,text=JSON.stringify(writeChange(JSON.parse(b.a.body).facts,b.now,items,{number,extra:x.extra,signedOn:b.a.signed_on,from:x.effectiveOn}));if(!canPrint(text+x.fullName))throw new DomainError(422,'Use English or Malay letters. Other writing cannot be printed yet.');
   const id=randomUUID();await tx.query('INSERT INTO agreement_changes(id,agreement_id,number,proposer_id,items,body,sha256,effective_on) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,b.a.id,number,actor,JSON.stringify(items),text,digest(text),x.effectiveOn]);
   await tx.query('INSERT INTO agreement_change_signatures(change_id,user_id,side,full_name,sha256) VALUES($1,$2,$3,$4,$5)',[id,actor,t.side,x.fullName,digest(text)]);await this.event(tx,tid,actor,'Agreement change offered',`Change ${number}. Waiting for the other person.`);return {id,number};
  });
 }
 async respond(actor:string,id:string,body:unknown){
  const x=z.discriminatedUnion('decision',[z.object({decision:z.literal('sign'),fullName,sha256:z.string(),agree:z.literal(true)}).strict(),z.object({decision:z.literal('decline')}).strict(),z.object({decision:z.literal('withdraw')}).strict()]).parse(body);uuid.parse(id);
  if(x.decision==='sign'&&!canPrint(x.fullName))throw new DomainError(422,'Write your name in English or Malay letters, as on your IC');
  const tid=await this.tenancy(id);
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true),c=(await tx.query('SELECT number,proposer_id,status,body,sha256 FROM agreement_changes WHERE id=$1',[id])).rows[0];
   if((c.proposer_id===actor)!==(x.decision==='withdraw'))throw new DomainError(403,x.decision==='withdraw'?'Only the person who offered this change can withdraw it':'The other person needs to answer this change');
   if(c.status==='signed'&&x.decision==='sign')return {status:'signed'};if(c.status!=='pending'||!this.open(t))throw new DomainError(409,'This change can no longer be answered');
   if(x.decision!=='sign'){const status=x.decision==='decline'?'declined':'withdrawn';await tx.query('UPDATE agreement_changes SET status=$1 WHERE id=$2',[status,id]);await this.event(tx,tid,actor,`Agreement change ${status}`,'The signed agreement stays as it was.');return {status}}
   if(c.sha256!==x.sha256||digest(c.body)!==c.sha256)throw new DomainError(409,'The words have changed. Reload and read them again.');
   await tx.query('INSERT INTO agreement_change_signatures(change_id,user_id,side,full_name,sha256) VALUES($1,$2,$3,$4,$5)',[id,actor,t.side,x.fullName,c.sha256]);await tx.query("UPDATE agreement_changes SET status='signed',signed_on=$1 WHERE id=$2",[this.today(),id]);
   await this.event(tx,tid,actor,'Agreement change signed by both people',`Change ${c.number}.`);return {status:'signed'};
  });
 }
 private async tenancy(id:string){const tid=(await this.db.query('SELECT a.tenancy_id FROM agreement_changes c JOIN agreements a ON a.id=c.agreement_id WHERE c.id=$1',[id])).rows[0]?.tenancy_id;if(!tid)throw new DomainError(404,'Tenancy not available');return tid as string}
 async pdf(actor:string,id:string,preview:boolean){
  uuid.parse(id);await tenancyFor(this.db,actor,await this.tenancy(id));const c=(await this.db.query("SELECT number,body,sha256,to_char(signed_on,'YYYY-MM-DD') signed_on FROM agreement_changes WHERE id=$1",[id])).rows[0];
  return {name:`agreement-change-${c.number}.pdf`,bytes:await agreementPDF(JSON.parse(c.body),{version:c.number,sha256:c.sha256,signedOn:c.signed_on,signatures:await this.signatures(this.db,id) as any,preview})};
 }
}
