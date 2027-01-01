import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {agreementPDF,canPrint} from './agreement-pdf';
import {choices,defaults,items,monthsIn,problems,ranges,startWith,useOf,writeAgreement,type Body,type Facts,type Options,type Slider,type Use} from './agreement-text';
import {malaysiaToday} from './dates';
import {coverPhoto,DomainError} from './domain';
import {agreedDates} from './key-dates';
import {offerStart} from './offer-letters';
import {legalCheck} from './legal-check';
import {checkText} from './review-text';
import {stampBy} from './stamp-duty';
import {tenancyFor,uuid,type Tenancy} from './tenancy-access';
const oneOf=<T extends object>(o:T)=>z.enum(Object.keys(o) as [string,...string[]]) as unknown as z.ZodType<keyof T>;
const slide=(k:Slider)=>z.number().int().min(ranges[k].min).max(ranges[k].max),later=(k:Slider)=>slide(k).default(defaults[k]),pick=<K extends keyof typeof choices&keyof Options>(k:K)=>oneOf(choices[k]).default(defaults[k] as any),name=(max:number)=>z.string().trim().max(max).default('');
export const optionsInput=z.object({
 ownerName:z.string().trim().max(100).default(''),furnishing:oneOf(choices.furnishing),bills:oneOf(choices.bills),repairLimit:slide('repairLimit'),
 occupants:slide('occupants'),pets:oneOf(choices.pets),smoking:oneOf(choices.smoking),noticeMonths:slide('noticeMonths'),dutyPayer:oneOf(choices.dutyPayer),extra:z.string().trim().max(3000).default(''),
 graceDays:later('graceDays'),lateRate:later('lateRate'),visitHours:later('visitHours'),airconMonths:later('airconMonths'),guestNights:later('guestNights'),cureDays:later('cureDays'),minStay:later('minStay'),exitCap:later('exitCap'),renewNotice:later('renewNotice'),rentRise:later('rentRise'),fitOutWeeks:later('fitOutWeeks'),
 sublet:pick('sublet'),leave:pick('leave'),renewal:pick('renewal'),licence:pick('licence'),signage:pick('signage'),reinstate:pick('reinstate'),serviceTax:pick('serviceTax'),liability:pick('liability'),
 payEvery:z.enum(['1','2','3','6','12']).default('1'),quiet:pick('quiet'),homeWork:pick('homeWork'),decorate:pick('decorate'),cleaning:pick('cleaning'),transfer:pick('transfer'),serviceCharge:pick('serviceCharge'),hours:pick('hours'),
 keySets:later('keySets'),parkingBays:later('parkingBays'),reportDays:later('reportDays'),urgentHours:later('urgentHours'),repairDays:later('repairDays'),viewings:later('viewings'),
 addedItems:z.array(z.string().trim().min(2).max(40)).max(20).default([]).transform(v=>v.filter((x,i)=>v.findIndex(y=>y.toLowerCase()===x.toLowerCase())===i)),
 included:z.array(z.enum([...new Set([...Object.keys(items.home),...Object.keys(items.business)])] as [string,...string[]])).max(12).default([]).transform(v=>[...new Set(v)]),
 rentSteps:z.array(z.number().min(1).max(1e6)).max(9).default([]),chargeAmount:z.number().min(0).max(1e5).default(0),taxCharged:pick('taxCharged'),renovationDeposit:z.number().min(0).max(1e6).default(0),
 landlordCompany:name(100),tenantCompany:name(100),tenantCompanyNo:name(30),businessUse:name(200),
}).strict();
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const row="SELECT id,version,options,body,sha256,status,change_note,to_char(signed_on,'YYYY-MM-DD') signed_on,created_at FROM agreements WHERE tenancy_id=$1 AND status IN ('offered','signed')";
export const fullName=z.string().trim().min(3).max(100).regex(/\p{L}.*\p{L}/u,'Enter your full name');
export type Advice={verdict:'fine'|'care'|'stop',why:string,instead:string};
export type Adviser=(rule:string,use:Use)=>Promise<Advice|null>;
/** Both people would sign these words, so a term the law does not allow is never sent. */
export function stopUnlawful(text:string,use:Use){const f=legalCheck(text,use).find(f=>f.level==='stop');if(f)throw new DomainError(422,`Change this rule first: “${f.line.slice(0,120)}” ${f.why} (${f.law})`)}
const checkInput=z.object({text:z.string().trim().min(3).max(300)}).strict();
/**
 * One agreement at a time for a confirmed tenancy. The landlord's side writes it, both people sign the same exact words,
 * and any change makes a new version without signatures.
 */
export class AgreementService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday,private adviser:Adviser|null=null){}
 private event(tx:QueryPort,tid:string,actor:string,action:string,detail:string){return tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,action,detail])}
 private signatures(tx:QueryPort,id:string){return tx.query(`SELECT side,full_name name,to_char(signed_at AT TIME ZONE 'Asia/Kuala_Lumpur','YYYY-MM-DD HH24:MI') "at" FROM agreement_signatures WHERE agreement_id=$1 ORDER BY signed_at`,[id]).then(r=>r.rows)}
 private async facts(tx:QueryPort,t:Tenancy,o:Options):Promise<{owns:boolean,facts:Facts}>{
  const r=(await tx.query(`SELECT p.address,p.kind,(SELECT name FROM auth_user WHERE id=t.creator_id) landlord,(SELECT name FROM auth_user WHERE id=$2) tenant,a.payee_name,d.plan,d.total_minor,d.status,(SELECT c.role FROM claims c WHERE c.property_id=p.id AND c.user_id=t.creator_id) claim FROM tenancies t JOIN properties p ON p.id=t.property_id LEFT JOIN rent_accounts a ON a.tenancy_id=t.id LEFT JOIN deposits d ON d.tenancy_id=t.id WHERE t.id=$1`,[t.id,t.tenantId])).rows[0];
  return {owns:r.claim==='owner',facts:{landlord:r.landlord,tenant:r.tenant,owner:r.claim==='owner'?'':o.ownerName,label:t.label,address:r.address,kind:r.kind,start:t.start,last:t.last,rent:t.rent,payee:r.payee_name||'',deposit:['agreed','held'].includes(r.status)?{plan:r.plan,total:r.total_minor}:null}};
 }
 /** After a renewal, start from the choices in the last period, with the changes both people signed. */
 private async earlier(tid:string):Promise<Options|undefined>{const r=(await this.db.query("SELECT a.options,(SELECT json_agg(c.items ORDER BY c.number) FROM agreement_changes c WHERE c.agreement_id=a.id AND c.status='signed') items FROM renewals r JOIN agreements a ON a.tenancy_id=r.tenancy_id AND a.status='signed' WHERE r.new_tenancy_id=$1",[tid])).rows[0];return r&&Object.assign({},r.options,...(r.items||[]),{rentSteps:[],renovationDeposit:0,fitOutWeeks:0})}
 private open(t:Tenancy){return ['mutually_confirmed','ending'].includes(t.status)}
 async view(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),a=(await this.db.query(row,[tid])).rows[0],{facts,owns}=await this.facts(this.db,t,defaults),signatures=a?await this.signatures(this.db,a.id):[];
  // A deposit or account agreed later is not in the sent words, so say so instead of changing them. Only the facts are compared: better wording later does not make an old version wrong.
  const old=a&&JSON.parse(a.body).facts,outdated=!!a&&a.status==='offered'&&Object.keys(old).some(k=>k!=='owner'&&JSON.stringify(old[k])!==JSON.stringify((facts as any)[k]));
  const months=monthsIn(t.start,t.last),before=a?.options||await this.earlier(tid),offer=a?null:await offerStart(this.db,tid);
  return {today:this.today(),keyDates:await agreedDates(this.db,t),side:t.side,label:t.label,canWrite:t.side==='landlord'&&this.open(t)&&a?.status!=='signed',canSign:this.open(t)&&a?.status==='offered'&&!signatures.some(s=>s.side===t.side),aiHelp:!!this.adviser,photoId:(await this.db.query(`SELECT ${coverPhoto} id FROM tenancies t JOIN properties p ON p.id=t.property_id WHERE t.id=$1`,[tid])).rows[0].id as string|null,needsOwnerName:!owns,facts,use:useOf(facts.kind),months,options:{...defaults,...(before||startWith(1,months)),...offer} as Options,
   agreement:a?{id:a.id,version:a.version,status:a.status,body:JSON.parse(a.body) as Body,sha256:a.sha256,changeNote:a.change_note,signedOn:a.signed_on,stampBy:a.signed_on?stampBy(a.signed_on):null,createdAt:a.created_at,signatures,outdated}:null};
 }
 /** Checks one rule. The fixed check always runs. The AI, when it is switched on, sees only the rule and whether it is for a home or a business. */
 async check(actor:string,tid:string,body:unknown){
  const {text}=checkInput.parse(body),t=await tenancyFor(this.db,actor,tid),use=useOf((await this.facts(this.db,t,defaults)).facts.kind),findings=legalCheck(text,use);
  if(!this.adviser)return {findings,ai:null,aiState:'off' as const};if(checkText(text).fix.length)throw new DomainError(422,checkText(text).fix[0]);
  const x=await this.adviser(text,use),bad=!x||legalCheck(x.instead,use).some(f=>f.level==='stop')||!canPrint(x.instead);return {findings,ai:bad?null:x,aiState:bad?'failed' as const:'done' as const};
 }
 async write(actor:string,tid:string,body:unknown){
  const o=optionsInput.parse(body);if(checkText([o.extra,o.businessUse,...o.addedItems].join('\n')).fix.some(f=>/threat|IC number/.test(f)))throw new DomainError(422,'Leave IC numbers and threats out of the agreement');
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true);if(t.side!=='landlord')throw new DomainError(403,'The landlord’s side writes the agreement. You can ask for changes.');if(!this.open(t))throw new DomainError(409,'An agreement can be written only while the tenancy is active');
   const old=(await tx.query(row,[tid])).rows[0];if(old?.status==='signed')throw new DomainError(409,'Both people have signed. A signed agreement cannot be replaced here.');
   const {facts,owns}=await this.facts(tx,t,o);if(!owns&&o.ownerName.length<3)throw new DomainError(422,'Enter the owner’s name, because you are not listed as the owner');
   stopUnlawful([o.extra,...o.addedItems].join('\n'),useOf(facts.kind));const wrong=problems(o,useOf(facts.kind),monthsIn(t.start,t.last))[0];if(wrong)throw new DomainError(422,wrong);const text=JSON.stringify(writeAgreement(facts,o));if(!canPrint(text))throw new DomainError(422,'Use English or Malay letters for names, the address and extra terms, as on an IC. Other writing cannot be printed yet.');
   if(old?.body===text&&!old.change_note)return {version:old.version};
   if(old)await tx.query("UPDATE agreements SET status='replaced' WHERE id=$1",[old.id]);
   const version=(await tx.query('SELECT COALESCE(max(version),0)+1 n FROM agreements WHERE tenancy_id=$1',[tid])).rows[0].n;
   await tx.query("INSERT INTO agreements(id,tenancy_id,version,author_id,options,body,sha256,status) VALUES($1,$2,$3,$4,$5,$6,$7,'offered')",[randomUUID(),tid,version,actor,JSON.stringify(o),text,digest(text)]);
   await this.event(tx,tid,actor,'Agreement sent',`Version ${version} is ready to read and sign.`);return {version};
  });
 }
 async askChange(actor:string,id:string,body:unknown){
  const x=z.object({note:z.string().trim().min(5).max(1000)}).strict().parse(body);if(checkText(x.note).fix.some(f=>/threat|IC number/.test(f)))throw new DomainError(422,'Leave out IC numbers and threats');
  return this.change(actor,id,async(tx,t,a)=>{
   if(t.side!=='tenant')throw new DomainError(403,'The tenant asks for changes');if((await this.signatures(tx,a.id)).some(s=>s.side==='tenant'))throw new DomainError(409,'You have already signed this version');
   await tx.query('UPDATE agreements SET change_note=$1 WHERE id=$2',[x.note,a.id]);await this.event(tx,t.id,actor,'Agreement change asked',`Version ${a.version}.`);return {saved:true};
  });
 }
 /** The person sends back the fingerprint of the words they read, so nobody can sign a version they have not seen. */
 async sign(actor:string,id:string,body:unknown){
  const x=z.object({fullName,sha256:z.string(),agree:z.literal(true)}).strict().parse(body);if(!canPrint(x.fullName))throw new DomainError(422,'Write your name in English or Malay letters, as on your IC');
  return this.change(actor,id,async(tx,t,a)=>{
   if(a.sha256!==x.sha256||digest(a.body)!==a.sha256)throw new DomainError(409,'The agreement has changed. Reload and read it again.');if(a.change_note)throw new DomainError(409,'A change was asked for. The landlord needs to send a new version first.');
   const before=await this.signatures(tx,a.id);if(before.some(s=>s.side===t.side))return {signed:before.length===2};
   await tx.query('INSERT INTO agreement_signatures(agreement_id,user_id,side,full_name,sha256) VALUES($1,$2,$3,$4,$5)',[a.id,actor,t.side,x.fullName,a.sha256]);const both=before.length===1;
   if(both)await tx.query("UPDATE agreements SET status='signed',signed_on=$1 WHERE id=$2",[this.today(),a.id]);
   await this.event(tx,t.id,actor,both?'Agreement signed by both people':'Agreement signed',both?`Version ${a.version}. Stamp it by ${stampBy(this.today())}.`:`Version ${a.version}. Waiting for the other person.`);return {signed:both};
  });
 }
 private async change<T>(actor:string,id:string,fn:(tx:QueryPort,t:Tenancy,a:any)=>Promise<T>){
  uuid.parse(id);const tid=(await this.db.query('SELECT tenancy_id FROM agreements WHERE id=$1',[id])).rows[0]?.tenancy_id;if(!tid)throw new DomainError(404,'Agreement not available');
  return this.db.transaction(async tx=>{const t=await tenancyFor(tx,actor,tid,true),a=(await tx.query(row,[tid])).rows[0];if(a?.id!==id||a.status!=='offered'||!this.open(t))throw new DomainError(409,a?.id===id?'This agreement can no longer be changed':'There is a newer version. Reload and read it.');return fn(tx,t,a)});
 }
 async pdf(actor:string,id:string,preview:boolean){
  uuid.parse(id);const a=(await this.db.query("SELECT id,tenancy_id,version,body,sha256,to_char(signed_on,'YYYY-MM-DD') signed_on FROM agreements WHERE id=$1",[id])).rows[0];if(!a)throw new DomainError(404,'Agreement not available');await tenancyFor(this.db,actor,a.tenancy_id);
  return {name:`tenancy-agreement-v${a.version}.pdf`,bytes:await agreementPDF(JSON.parse(a.body),{version:a.version,sha256:a.sha256,signedOn:a.signed_on,signatures:await this.signatures(this.db,id) as any,preview})};
 }
}
