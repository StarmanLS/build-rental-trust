import {createHash,randomInt,randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {malaysiaToday} from './dates';
import {DomainError} from './domain';
import {moneyTerms} from './agreement-text';
import {addDays,rentMonths,rentOwed} from './money-rules';
import {cleanImage,readOnThisComputer,type Reading,type SlipReader} from './slip-reader';
import {partySQL,tenancyFor,uuid,type Tenancy} from './tenancy-access';
const plain=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const open=['mutually_confirmed','ending'];
const image=z.object({imageBase64:z.string().min(4).max(2796204)}).strict();
/** How rent is paid, from the signed agreement. A renewed tenancy keeps the earlier rhythm and charges until its own agreement is signed, but not the earlier yearly rents. */
async function agreed(tx:QueryPort,tid:string){const r=(await tx.query("SELECT a.options,a.tenancy_id=$1 own FROM agreements a WHERE a.status='signed' AND (a.tenancy_id=$1 OR a.tenancy_id=(SELECT r.tenancy_id FROM renewals r WHERE r.new_tenancy_id=$1 LIMIT 1)) ORDER BY (a.tenancy_id=$1) DESC LIMIT 1",[tid])).rows[0],o=r?.options||{},terms=moneyTerms(o);return {every:Number(o.payEvery||1),terms:r&&!r.own?{...terms,steps:[]}:terms,signed:!!r?.own}}
/** Rent months and what has been paid. Slips count when their details match, or when the landlord says the money arrived. */
export async function rentFor(tx:QueryPort,t:Pick<Tenancy,'id'|'start'|'last'|'rent'>,today:string){
 const paid:{amount:number,paidOn:string}[]=(await tx.query("SELECT amount_minor amount,to_char(paid_on,'YYYY-MM-DD') \"paidOn\" FROM payment_slips WHERE tenancy_id=$1 AND status IN ('matched','received') ORDER BY paid_on,created_at",[t.id])).rows;
 // An earnest deposit the landlord received is part of the first rent once both have signed.
 const earnest=(await tx.query("SELECT amount_minor amount,to_char(sent_on,'YYYY-MM-DD') \"paidOn\" FROM direct_deposits WHERE tenancy_id=$1 AND kind='earnest' AND status='received'",[t.id])).rows[0];
 const {every,terms,signed}=await agreed(tx,t.id);if(earnest&&signed)paid.unshift(earnest);const months=rentMonths(t.start,t.last,t.rent,paid,today,every,terms),now=[...months].reverse().find(m=>m.due<=today)||months[0];return {every,months,usual:now&&{amount:now.amount,rent:now.parts?.rent??now.amount,charge:now.parts?.charge||0,tax:now.parts?.tax||0},owed:rentOwed(months,today),earnest:signed&&earnest||null,paid:paid.reduce((n,p)=>n+p.amount,0)};
}
export class PaymentService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday,private read:SlipReader=readOnThisComputer){}
 async view(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),today=this.today();
  const [rent,slips,account,link]=await Promise.all([rentFor(this.db,t,today),
   this.db.query("SELECT id,source,amount_minor,to_char(paid_on,'YYYY-MM-DD') paid_on,reference,status,reasons,read_by,answer_note,created_at FROM payment_slips WHERE tenancy_id=$1 ORDER BY created_at DESC",[tid]).then(r=>r.rows),
   this.db.query('SELECT payee_name,last4 FROM rent_accounts WHERE tenancy_id=$1',[tid]).then(r=>r.rows[0]||null),
   this.db.query("SELECT CASE WHEN phone IS NULL AND code_expires_at>now() THEN code END code,phone IS NOT NULL linked FROM whatsapp_links WHERE tenancy_id=$1 AND user_id=$2",[tid,actor]).then(r=>r.rows[0]||null)]);
  return {today,side:t.side,label:t.label,rent:t.rent,canPay:t.side==='tenant'&&!t.cancelled,...rent,slips,account,whatsapp:t.side==='tenant'?link:null};
 }
 /** Every rental of this landlord for one month: what was due and what came in. */
 async business(actor:string,month:string){
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))throw new DomainError(422,'Choose a month');
  const rows=(await this.db.query(`SELECT t.id FROM tenancies t WHERE t.creator_id=$1 AND t.status IN ('mutually_confirmed','ending','completed') AND EXISTS(SELECT 1 FROM participants m WHERE m.tenancy_id=t.id)`,[actor])).rows,out=[];
  for(const {id} of rows){const t=await tenancyFor(this.db,actor,id),{every,months}=await rentFor(this.db,t,this.today()),now=months.find(x=>x.due.startsWith(month)),m=now||(every>1?months.find(x=>x.due<month&&x.ends>=month):undefined);if(m)out.push({tenancyId:id,label:t.label,every,covered:!now,...m})}
  const due=out.filter(m=>!m.covered);
  const waiting=Number((await this.db.query("SELECT count(*) n FROM payment_slips s JOIN tenancies t ON t.id=s.tenancy_id WHERE t.creator_id=$1 AND s.status='needs_check'",[actor])).rows[0].n);
  return {month,rows:out,due:due.reduce((n,m)=>n+m.amount,0),received:due.reduce((n,m)=>n+m.paid,0),paidCount:due.filter(m=>m.state==='paid').length,dueCount:due.length,waiting};
 }
 async saveAccount(actor:string,tid:string,body:unknown){
  const x=z.object({payeeName:z.string().trim().min(3,'Enter the account holder’s name').max(100),last4:z.string().regex(/^\d{4}$/,'Enter the last 4 digits only').or(z.literal('')).default('')}).strict().parse(body);
  return this.db.transaction(async tx=>{const t=await tenancyFor(tx,actor,tid,true);if(t.side!=='landlord')throw new DomainError(403,'Only the landlord can set where rent is paid');
   await tx.query('INSERT INTO rent_accounts(tenancy_id,payee_name,last4) VALUES($1,$2,$3) ON CONFLICT(tenancy_id) DO UPDATE SET payee_name=EXCLUDED.payee_name,last4=EXCLUDED.last4,updated_at=now()',[tid,x.payeeName,x.last4||null]);return {saved:true}});
 }
 private reasons(r:Reading,t:Tenancy,account:any,reused:boolean,largest:number){
  const why:string[]=[],text=plain(r.text),today=this.today();
  if(r.failed)why.push('The slip says the transfer is pending or did not go through');
  if(!r.amount)why.push('The amount could not be read');else if(r.amount>Math.max(t.rent*3,largest))why.push('The amount is much higher than the rent');
  if(!r.paidOn)why.push('The payment date could not be read');else if(r.paidOn>today)why.push('The payment date is in the future');else if(r.paidOn<addDays(t.start,-31))why.push('The payment date is before this tenancy');
  if(!r.reference)why.push('The bank reference could not be read');else if(reused)why.push('This bank reference was already used on another slip');
  if(!account)why.push('The landlord has not saved the account that receives rent');
  else if(!` ${text} `.includes(` ${plain(account.payee_name)} `)&&!(account.last4&&new RegExp(`(?<!\\d)[\\dx*•-]*${account.last4}(?!\\d)`,'i').test(r.text)))why.push('The receiving account does not match the landlord’s');
  if(r.confidence<55)why.push('The picture is hard to read');
  return why;
 }
 async submit(actor:string,tid:string,body:unknown,source:'app'|'whatsapp'='app'){
  const x=image.parse(body),before=await tenancyFor(this.db,actor,tid);
  if(before.side!=='tenant')throw new DomainError(403,'Only the tenant can add a payment slip');if(before.cancelled)throw new DomainError(409,'This tenancy was cancelled');
  const png=await cleanImage(x.imageBase64),sha=createHash('sha256').update(png).digest('hex');
  if((await this.db.query('SELECT 1 FROM payment_slips WHERE tenancy_id=$1 AND sha256=$2',[tid,sha])).rows.length)throw new DomainError(409,'You have already sent this slip');
  const r=await this.read(png); // Slow, so it runs before the lock.
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true);
   if(r.reference)await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',[r.reference]);
   const reused=!!r.reference&&(await tx.query("SELECT 1 FROM payment_slips WHERE reference=$1 AND status<>'not_received' LIMIT 1",[r.reference])).rows.length>0;
   const account=(await tx.query('SELECT payee_name,last4 FROM rent_accounts WHERE tenancy_id=$1',[tid])).rows[0],why=this.reasons(r,t,account,reused,Math.max(0,...(await rentFor(tx,t,this.today())).months.map(m=>m.amount))),status=why.length?'needs_check':'matched',id=randomUUID();
   const saved=await tx.query('INSERT INTO payment_slips(id,tenancy_id,uploader_id,source,sha256,image_base64,amount_minor,paid_on,reference,status,reasons,read_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT(tenancy_id,sha256) DO NOTHING RETURNING id',[id,tid,actor,source,sha,png.toString('base64'),r.amount,r.paidOn,r.reference,status,JSON.stringify(why),r.by]);
   if(!saved.rows.length)throw new DomainError(409,'You have already sent this slip');
   await tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,'Payment slip added',status==='matched'?'Its details match this tenancy. The landlord can confirm that the money arrived.':'The landlord needs to check it.']);
   return {id,status,amount:r.amount,paidOn:r.paidOn,reference:r.reference,reasons:why};
  });
 }
 /** The landlord knows what reached the bank, so their answer settles a slip. They may complete details that could not be read. */
 async answer(actor:string,sid:string,body:unknown){
  uuid.parse(sid);const x=z.object({received:z.boolean(),amount:z.number().finite().min(.01).max(1e6).optional(),paidOn:z.string().date().optional(),note:z.string().trim().max(500).default('')}).strict().parse(body);
  return this.db.transaction(async tx=>{
   const tid=(await tx.query('SELECT tenancy_id FROM payment_slips WHERE id=$1',[sid])).rows[0]?.tenancy_id;if(!tid)throw new DomainError(404,'Slip not available');
   const t=await tenancyFor(tx,actor,tid,true).catch(()=>{throw new DomainError(404,'Slip not available')});if(t.side!=='landlord')throw new DomainError(403,'Only the landlord can confirm that money arrived');
   const s=(await tx.query("SELECT status,amount_minor,to_char(paid_on,'YYYY-MM-DD') paid_on FROM payment_slips WHERE id=$1",[sid])).rows[0];
   if(!x.received&&x.note.length<5)throw new DomainError(422,'Tell the tenant what you checked');
   const amount=s.amount_minor??(x.amount?Math.round(x.amount*100):null),paidOn=s.paid_on??x.paidOn??null;
   if(x.received&&(!amount||!paidOn))throw new DomainError(422,'Enter the amount and date from your bank statement');if(paidOn&&paidOn>this.today())throw new DomainError(422,'The payment date cannot be in the future');
   await tx.query('UPDATE payment_slips SET status=$1,amount_minor=$2,paid_on=$3,answered_by=$4,answered_at=now(),answer_note=$5 WHERE id=$6',[x.received?'received':'not_received',amount,paidOn,actor,x.note,sid]);
   await tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,x.received?'Rent received':'Payment not received',x.received?'The landlord confirmed that the money arrived.':'The landlord could not find this payment.']);
   return {status:x.received?'received':'not_received'};
  });
 }
 async picture(actor:string,sid:string){
  uuid.parse(sid);const s=(await this.db.query(`SELECT s.image_base64 FROM payment_slips s JOIN tenancies t ON t.id=s.tenancy_id WHERE s.id=$1 AND ${partySQL('$2')}`,[sid,actor])).rows[0];
  if(!s)throw new DomainError(404,'Slip not available');return Buffer.from(s.image_base64,'base64');
 }
 async linkCode(actor:string,tid:string){
  return this.db.transaction(async tx=>{const t=await tenancyFor(tx,actor,tid,true);if(t.side!=='tenant'||!open.includes(t.status))throw new DomainError(409,'Only the tenant of a current tenancy can link a phone');
   const letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',code='RENT-'+Array.from({length:8},()=>letters[randomInt(letters.length)]).join('');
   await tx.query("INSERT INTO whatsapp_links(tenancy_id,user_id,code,code_expires_at) VALUES($1,$2,$3,now()+interval '1 day') ON CONFLICT(tenancy_id,user_id) DO UPDATE SET code=EXCLUDED.code,code_expires_at=EXCLUDED.code_expires_at,phone=NULL,linked_at=NULL",[tid,actor,code]);return {code}});
 }
}
