import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import {agreementPDF,canPrint} from './agreement-pdf';
import {count,laterYears,longDay,monthsIn,useOf,type Body,type Facts} from './agreement-text';
import {malaysiaToday} from './dates';
import type {DatabasePort,QueryPort} from './db';
import {DomainError} from './domain';
import {addDays,addMonths,depositAmount,plans,ringgit,type Plan} from './money-rules';
import {offerReasons,type OfferReason} from './offer-rules';
import {checkText} from './review-text';
import {tenancyFor} from './tenancy-access';
export type OfferTerms={businessUse:string,fitOutWeeks:number,earnest:number,signDays:number,plan:Plan,rentSteps:number[],reasons:OfferReason[],ownerName:string};
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const person=()=>z.string().trim().min(3,'Enter your full name').max(100).regex(/\p{L}.*\p{L}/u,'Enter your full name');
const input=()=>z.object({businessUse:z.string().trim().min(3,'Say what business the tenant will run there').max(200),fitOutWeeks:z.number().int().min(0).max(12),earnest:z.number().min(1,'Enter the earnest deposit').max(1e6),signDays:z.number().int().min(7).max(60),
 plan:z.enum(Object.keys(plans) as [Plan,...Plan[]]),rentSteps:z.array(z.number().min(1).max(1e6)).max(9).default([]),reasons:z.array(z.enum(Object.keys(offerReasons) as [OfferReason,...OfferReason[]])).default([]).transform(v=>[...new Set(v)]),ownerName:z.string().trim().max(100).default(''),fullName:person()}).strict();
const live="SELECT id,terms_version,terms,body,sha256,author_name,status,accepted_name,to_char(created_at AT TIME ZONE 'Asia/Kuala_Lumpur','YYYY-MM-DD HH24:MI') sent,to_char(accepted_at AT TIME ZONE 'Asia/Kuala_Lumpur','YYYY-MM-DD HH24:MI') accepted,to_char(sign_by,'YYYY-MM-DD') sign_by FROM offer_letters WHERE tenancy_id=$1 AND status IN ('offered','accepted')";
/** The main terms only. The tenancy agreement replaces this letter once both people have signed it. */
export function writeOffer(f:Facts,o:OfferTerms):Body{
 const years=[f.rent,...o.rentSteps.map(n=>Math.round(n*100))].map((rent,i,all)=>all.length===1?`${ringgit(rent)} each month.`:`${ringgit(rent)} each month from ${longDay(addMonths(f.start,12*i))}.`),late=o.reasons.map(k=>offerReasons[k].text);
 return {title:'Letter of offer to rent',facts:f,clauses:[
  {title:'The premises',text:[`${f.label}, ${f.address}. ${f.kind}.`,`To be used for: ${o.businessUse.replace(/\.+$/,'')}.`]},
  {title:'The people',text:[`Landlord: ${f.owner?`${f.owner}, represented by ${f.landlord}`:f.landlord}.`,'Tenant: the person who accepts this letter below.']},
  {title:'How long',text:[`From ${longDay(f.start)} to ${longDay(f.last)}.`,...(o.fitOutWeeks?[`The tenant can enter from ${longDay(addDays(f.start,-7*o.fitOutWeeks))} to prepare the premises, without rent, after the tenancy agreement is signed.`]:[])]},
  {title:'Rent and deposit',text:[...years,`Deposit: ${ringgit(depositAmount(f.rent,o.plan))} (${plans[o.plan].name}), set up with the tenancy agreement.`]},
  {title:'Earnest deposit',text:[`${ringgit(Math.round(o.earnest*100))}, paid straight to the landlord after this letter is accepted. It counts towards the first rent payment once both people have signed the tenancy agreement.`]},
  {title:'Time to sign',text:[`Both people sign the tenancy agreement within ${count(o.signDays,'day')} after this letter is accepted. Until then, the landlord does not offer the premises to anyone else.`]},
  {title:'When the earnest deposit is returned',text:['All of it is returned within 7 days if the tenancy agreement is not signed in time because:','The landlord changes their mind or asks for terms that go against this letter.',...late,
   'If the tenant changes their mind for any other reason, the landlord can keep the earnest deposit, but only as far as it is a reasonable amount for the time and cost lost.']},
  {title:'What this letter is',text:['It records the main terms. It is not the tenancy agreement, and it gives no right to move in. The law of Malaysia applies, and either person can ask a lawyer or a court.']}]};
}
/** Called inside the invitation, while the tenancy is locked. */
export async function acceptOffer(tx:QueryPort,tid:string,user:string,version:number,given:{fullName?:string,sha256?:string}|undefined,today:string){
 const l=(await tx.query(live+' FOR UPDATE',[tid])).rows[0];if(!l||l.status!=='offered')return false;if(l.terms_version!==version)throw new DomainError(409,'The terms changed after this letter was written. Ask for a new one.');
 const name=person().safeParse(given?.fullName);if(!name.success||given?.sha256!==l.sha256||digest(l.body)!==l.sha256)throw new DomainError(422,'Read the letter of offer and write your full name to accept it');if(!canPrint(name.data))throw new DomainError(422,'Write your name in English or Malay letters, as on your IC');
 const terms=l.terms as OfferTerms,signBy=addDays(today,terms.signDays);
 await tx.query("UPDATE offer_letters SET status='accepted',accepted_by=$2,accepted_name=$3,accepted_at=now(),sign_by=$4 WHERE id=$1",[l.id,user,name.data,signBy]);
 await tx.query("INSERT INTO direct_deposits(tenancy_id,kind,amount_minor) VALUES($1,'earnest',$2)",[tid,Math.round(terms.earnest*100)]);
 await tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,user,'Letter of offer accepted',`Sign the tenancy agreement by ${longDay(signBy)}.`]);return true;
}
/** A letter written for earlier terms must not travel with new ones. */
export async function offerStillFits(tx:QueryPort,tid:string,version:number){const l=(await tx.query(live,[tid])).rows[0];if(l&&l.terms_version!==version)throw new DomainError(409,'The terms changed. Write the letter of offer again, or remove it.')}
/** What the agreement form can start from. */
export async function offerStart(tx:QueryPort,tid:string){const l=(await tx.query(live,[tid])).rows[0];if(l?.status!=='accepted')return null;const t=l.terms as OfferTerms;return {businessUse:t.businessUse,fitOutWeeks:t.fitOutWeeks,rentSteps:t.rentSteps,...(t.reasons.includes('licence')?{licence:'leave' as const}:{})}}
const shown=(l:any)=>l&&{id:l.id,status:l.status,body:JSON.parse(l.body) as Body,sha256:l.sha256,terms:l.terms as OfferTerms,sent:l.sent,authorName:l.author_name,accepted:l.accepted,acceptedName:l.accepted_name,signBy:l.sign_by};
export class OfferLetterService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 private async draft(tx:QueryPort,actor:string,tid:string,lock=false){
  z.string().uuid().parse(tid);const t=(await tx.query(`SELECT t.id,t.status,t.version,t.rent_minor rent,to_char(t.start_date,'YYYY-MM-DD') AS start,to_char(t.end_date,'YYYY-MM-DD') AS last,p.label,p.address,p.kind,(SELECT name FROM auth_user WHERE id=t.creator_id) landlord,(SELECT c.role FROM claims c WHERE c.property_id=p.id AND c.user_id=t.creator_id) claim FROM tenancies t JOIN properties p ON p.id=t.property_id WHERE t.id=$1 AND t.creator_id=$2${lock?' FOR UPDATE OF t':''}`,[tid,actor])).rows[0];
  if(!t)throw new DomainError(404,'Tenancy not available');return t;
 }
 async view(actor:string,tid:string){
  z.string().uuid().parse(tid);const own=(await this.db.query('SELECT 1 FROM tenancies WHERE id=$1 AND creator_id=$2',[tid,actor])).rows.length>0;if(!own)await tenancyFor(this.db,actor,tid);
  const l=(await this.db.query(live,[tid])).rows[0];if(!own)return {letter:shown(l)||null,canWrite:false as const};
  const t=await this.draft(this.db,actor,tid),months=monthsIn(t.start,t.last);
  return {letter:shown(l)||null,outdated:l?.status==='offered'&&l.terms_version!==t.version,canWrite:t.status==='draft'&&useOf(t.kind)==='business',rent:t.rent,start:t.start,last:t.last,months,laterYears:laterYears(months),needsOwnerName:t.claim!=='owner'};
 }
 /** Before anyone joins, only the invited person can read the letter. */
 async forInvitation(user:{email:string},iid:string){
  const i=(await this.db.query("SELECT tenancy_id FROM invitations WHERE id=$1 AND email=$2 AND status='pending' AND expires_at>now()",[z.string().uuid().parse(iid),user.email])).rows[0];if(!i)throw new DomainError(404,'Invitation not available for this account');
  return {letter:shown((await this.db.query(live,[i.tenancy_id])).rows[0])||null};
 }
 async write(actor:string,tid:string,body:unknown){
  const {fullName,...o}=input().parse(body);if(checkText(o.businessUse).fix.some(f=>/threat|IC number/.test(f)))throw new DomainError(422,'Leave IC numbers and threats out of the letter');
  return this.db.transaction(async tx=>{
   const t=await this.draft(tx,actor,tid,true);if(t.status!=='draft')throw new DomainError(409,t.status==='invitation_sent'?'Revoke the pending invitation before changing the letter':'A letter of offer is written before the tenancy is confirmed');if(useOf(t.kind)!=='business')throw new DomainError(409,'Letters of offer are for shops, offices and warehouses');
   if(t.claim!=='owner'&&o.ownerName.length<3)throw new DomainError(422,'Enter the owner’s name, because you are not listed as the owner');
   const years=laterYears(monthsIn(t.start,t.last));if(o.rentSteps.length&&o.rentSteps.length!==years)throw new DomainError(422,'Enter the monthly rent for each year, or keep one rent for the whole period');if(addDays(this.today(),o.signDays)>t.last)throw new DomainError(422,'Choose fewer days to sign');
   const facts:Facts={landlord:t.landlord,tenant:'',owner:t.claim==='owner'?'':o.ownerName,label:t.label,address:t.address,kind:t.kind,start:t.start,last:t.last,rent:t.rent,payee:'',deposit:null},text=JSON.stringify(writeOffer(facts,o));if(!canPrint(text+fullName))throw new DomainError(422,'Use English or Malay letters. Other writing cannot be printed yet.');
   await tx.query("UPDATE offer_letters SET status='replaced' WHERE tenancy_id=$1 AND status='offered'",[tid]);const id=randomUUID();
   await tx.query('INSERT INTO offer_letters(id,tenancy_id,author_id,terms_version,terms,body,sha256,author_name) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,tid,actor,t.version,JSON.stringify(o),text,digest(text),fullName]);
   await tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,'Letter of offer written','It goes with the next invitation.']);return {id};
  });
 }
 async remove(actor:string,tid:string){return this.db.transaction(async tx=>{const t=await this.draft(tx,actor,tid,true);if(t.status!=='draft')throw new DomainError(409,'Revoke the pending invitation before removing the letter');await tx.query("UPDATE offer_letters SET status='replaced' WHERE tenancy_id=$1 AND status='offered'",[tid]);return {removed:true}})}
 async pdf(actor:string,tid:string,preview:boolean){
  const {letter:l}=await this.view(actor,tid);if(!l)throw new DomainError(404,'Letter not available');
  return agreementPDF(l.body,{version:1,sha256:l.sha256,signedOn:l.accepted?l.accepted.slice(0,10):null,signatures:[{side:'landlord',name:l.authorName,at:l.sent},...(l.accepted?[{side:'tenant',name:l.acceptedName,at:l.accepted}]:[])],preview});
 }
}
