import {plans,ringgit,type Plan} from './money-rules';
/** Shared by the form and the server, so a choice can never mean two different things. */
export const choices={
 furnishing:{none:'Not furnished',partly:'Partly furnished',fully:'Fully furnished'},
 bills:{tenant:'Tenant pays',landlord:'Landlord pays'},
 pets:{no:'Not allowed',ask:'Ask first',yes:'Allowed'},
 smoking:{no:'Not allowed',outside:'Outside only'},
 dutyPayer:{tenant:'Tenant',landlord:'Landlord',shared:'Half each'},
} as const;
export type Options={ownerName:string,furnishing:keyof typeof choices.furnishing,bills:keyof typeof choices.bills,repairLimit:number,occupants:number,pets:keyof typeof choices.pets,smoking:keyof typeof choices.smoking,noticeMonths:number,dutyPayer:keyof typeof choices.dutyPayer,extra:string};
export const defaults:Options={ownerName:'',furnishing:'partly',bills:'tenant',repairLimit:150,occupants:4,pets:'ask',smoking:'no',noticeMonths:2,dutyPayer:'tenant',extra:''};
export type Facts={landlord:string,tenant:string,owner:string,label:string,address:string,kind:string,start:string,last:string,rent:number,payee:string,deposit:{plan:Plan,total:number}|null};
export type Clause={title:string,text:string[]};
export type Body={title:string,facts:Facts,clauses:Clause[]};
export const longDay=(iso:string)=>new Date(iso+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'});
const nth=(n:number)=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');
/** Plain-English clauses, always built the same way from the tenancy and the choices. A starting point: a Malaysian lawyer has not checked it. */
export function writeAgreement(f:Facts,o:Options):Body{
 const landlord=f.owner?`${f.owner}, represented by ${f.landlord}`:f.landlord;
 const clauses:Clause[]=[
  {title:'The people',text:[`Landlord: ${landlord}.`,`Tenant: ${f.tenant}.`]},
  {title:'The home',text:[`${f.label}, ${f.address}. ${f.kind}, ${choices.furnishing[o.furnishing].toLowerCase()}.`,'The rooms and items are listed in the move-in record that both people can read and answer.']},
  {title:'How long',text:[`From ${longDay(f.start)} to ${longDay(f.last)}. A new period needs a new agreement.`]},
  {title:'Rent',text:[`${ringgit(f.rent)} each month, due on the ${nth(Number(f.start.slice(8)))}, or on the last day of a shorter month.`,f.payee?`Pay to the account held by ${f.payee}. The tenant keeps each payment slip.`:'The landlord gives the account details before the first payment. The tenant keeps each payment slip.']},
  {title:'Deposit',text:f.deposit?[`${ringgit(f.deposit.total)} (${f.deposit.plan}: ${plans[f.deposit.plan].detail}).`,'The deposit is not rent and cannot pay for the last months. It is returned after the tenancy is complete, less only what both people accept or what is decided under clause 12.']:['No deposit is agreed in this document. A deposit agreed later is recorded separately and needs both people to agree.']},
  {title:'Bills',text:[o.bills==='tenant'?'The tenant pays for electricity, water, internet and sewerage used during the tenancy. The landlord pays assessment tax, quit rent and maintenance fees.':'The landlord pays for electricity, water, internet and sewerage, and for assessment tax, quit rent and maintenance fees.']},
  {title:'Repairs',text:['The landlord keeps the structure, roof, wiring, pipes and supplied appliances working, and starts urgent repairs quickly after being told.',o.repairLimit?`The tenant pays for small repairs up to ${ringgit(o.repairLimit*100)} each, and for damage they or their guests cause. Normal wear from daily living is not damage.`:'The tenant pays only for damage they or their guests cause. Normal wear from daily living is not damage.']},
  {title:'Living in the home',text:[`Up to ${o.occupants} ${o.occupants===1?'person':'people'} may live here. Pets: ${choices.pets[o.pets].toLowerCase()}. Smoking: ${choices.smoking[o.smoking].toLowerCase()}.`,'The tenant does not rent the home to others, change the structure or use it for anything against the law. The landlord does not disturb the tenant’s peaceful use of the home.']},
  {title:'Visits',text:['The landlord asks at least 24 hours before a visit and agrees a time with the tenant. Emergencies such as fire or a burst pipe are the exception.']},
  {title:'Ending early',text:[`Either person can ask to end early with at least ${o.noticeMonths} ${o.noticeMonths===1?'month’s':'months’'} written notice. The tenancy ends early only when the other person agrees, or when the law allows it.`,'The landlord does not change the locks, remove belongings or cut water or electricity to make the tenant leave.']},
  {title:'Moving out',text:['Both people compare the home with the move-in record. The tenant returns the keys and leaves the home clean and empty of their belongings.']},
  {title:'If you disagree',text:['Both people first try to settle it using the records they share. If they use the fair decision step, nothing is final unless both accept or a reviewer decides. Either person can still go to court.']},
  {title:'Stamp duty',text:[`${o.dutyPayer==='shared'?'The landlord and the tenant each pay half of the stamp duty':`The ${o.dutyPayer} pays the stamp duty`}. This agreement is stamped within 30 days after both people have signed.`]},
  ...(o.extra?[{title:'Extra terms',text:o.extra.split(/\n+/).map(l=>l.trim()).filter(Boolean)}]:[]),
  {title:'Law and signatures',text:['The law of Malaysia applies. Both people agree to sign electronically. Changes count only when both agree in writing.']},
 ];
 return {title:'Tenancy agreement',facts:f,clauses};
}
const plain:Record<string,[string,(v:any)=>string]>={
 bills:['Electricity, water and internet',v=>choices.bills[v as 'tenant'].toLowerCase()],repairLimit:['Small repairs the tenant pays, for each repair',v=>v?`up to ${ringgit(v*100)}`:'none'],occupants:['Most people living there',v=>String(v)],
 pets:['Pets',v=>choices.pets[v as 'no'].toLowerCase()],smoking:['Smoking',v=>choices.smoking[v as 'no'].toLowerCase()],noticeMonths:['Notice to end early',v=>`${v} ${v===1?'month':'months'}`]};
/** A short signed note that changes only what it lists. */
export function writeChange(f:Facts,before:Options,items:Partial<Options>,x:{number:number,extra:string,signedOn:string,from:string}):Body{
 return {title:`Change ${x.number} to the tenancy agreement`,facts:f,clauses:[
  {title:'What this belongs to',text:[`The tenancy agreement for ${f.label}, ${f.address}, signed on ${longDay(x.signedOn)}.`,`The change starts on ${longDay(x.from)}.`]},
  ...(Object.keys(items).length?[{title:'What changes',text:Object.entries(items).map(([k,v])=>`${plain[k][0]}: ${plain[k][1](before[k as keyof Options])} becomes ${plain[k][1](v)}.`)}]:[]),
  ...(x.extra?[{title:'Also agreed',text:x.extra.split(/\n+/).map(l=>l.trim()).filter(Boolean)}]:[]),
  {title:'Everything else',text:['The rent, the dates and every other term stay the same. Both people agree to sign this change electronically.']},
 ]};
}
