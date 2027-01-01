import {CLAIM_DAYS,addDays,addMonths,averageMonthly,plans,ringgit,serviceTaxRate,type MoneyTerms,type Plan} from './money-rules';
/** Shared by the form and the server, so a choice can never mean two different things. */
export const choices={
 payEvery:{1:'Every month',2:'Every 2 months',3:'Every 3 months',6:'Every 6 months',12:'Once a year'},
 furnishing:{none:'Not furnished',partly:'Partly furnished',fully:'Fully furnished'},
 bills:{tenant:'Tenant pays',landlord:'Landlord pays'},
 pets:{no:'Not allowed',ask:'Ask first',yes:'Allowed'},
 smoking:{no:'Not allowed',outside:'Outside only'},
 sublet:{no:'Not allowed',ask:'Only if the landlord agrees in writing'},
 leave:{agree:'Only if both agree',tenant:'The tenant can, with notice',both:'Either person can, with notice'},
 renewal:{talk:'Both decide near the end',option:'The tenant can choose to renew'},
 dutyPayer:{tenant:'Tenant',landlord:'Landlord',shared:'Half each'},
 licence:{leave:'The tenant can leave',stay:'The tenancy continues'},
 signage:{ask:'Yes, after the landlord approves the design',no:'No signs outside'},
 reinstate:{original:'Put back as it was',keep:'Approved work can stay'},
 serviceTax:{added:'Added to the rent',included:'Included in the rent'},
 taxCharged:{no:'No',yes:'Yes'},
 liability:{yes:'Yes',no:'No'},
 quiet:{none:'No set hours',ten:'10 pm to 7 am',eleven:'11 pm to 7 am'},
 homeWork:{yes:'Allowed',no:'Not allowed'},
 decorate:{small:'Small holes are fine',ask:'Ask first',no:'Not allowed'},
 cleaning:{self:'The tenant cleans',pro:'The tenant pays a cleaner'},
 transfer:{yes:'Yes, with notice and a letter',no:'No'},
 serviceCharge:{landlord:'Landlord pays',tenant:'Tenant pays'},
 hours:{any:'Any hours allowed there',day:'8 am to 10 pm'},
} as const;
export const businessKinds=['Shop lot','Office','Warehouse or factory'] as const;
export type Use='home'|'business';
export const useOf=(kind:string):Use=>(businessKinds as readonly string[]).includes(kind)?'business':'home';
/** What can come with the place. The keys are saved, so never rename one. */
export const items={
 home:{aircon:'Air conditioner',heater:'Water heater',fridge:'Fridge',washer:'Washing machine',stove:'Stove and hood',bed:'Beds',wardrobe:'Wardrobes',sofa:'Sofa',table:'Dining table',tv:'TV',curtains:'Curtains',internet:'Internet router'},
 business:{aircon:'Air conditioner',counter:'Counter',shelves:'Shelves',desk:'Desks and chairs',partition:'Partitions',signboard:'Signboard',shutter:'Roller shutter',pantry:'Pantry',toilet:'Private toilet',cctv:'CCTV',alarm:'Alarm',lift:'Goods lift'},
} as const;
type Pick<K extends keyof typeof choices>=keyof typeof choices[K];
export type Options={payEvery:`${Pick<'payEvery'>}`,ownerName:string,furnishing:Pick<'furnishing'>,bills:Pick<'bills'>,repairLimit:number,occupants:number,pets:Pick<'pets'>,smoking:Pick<'smoking'>,noticeMonths:number,dutyPayer:Pick<'dutyPayer'>,extra:string,
 graceDays:number,lateRate:number,visitHours:number,airconMonths:number,guestNights:number,sublet:Pick<'sublet'>,cureDays:number,leave:Pick<'leave'>,minStay:number,exitCap:number,renewal:Pick<'renewal'>,renewNotice:number,rentRise:number,
 landlordCompany:string,tenantCompany:string,tenantCompanyNo:string,businessUse:string,fitOutWeeks:number,licence:Pick<'licence'>,signage:Pick<'signage'>,reinstate:Pick<'reinstate'>,serviceTax:Pick<'serviceTax'>,liability:Pick<'liability'>,
 included:string[],addedItems:string[],keySets:number,parkingBays:number,reportDays:number,urgentHours:number,repairDays:number,viewings:number,quiet:Pick<'quiet'>,homeWork:Pick<'homeWork'>,decorate:Pick<'decorate'>,cleaning:Pick<'cleaning'>,transfer:Pick<'transfer'>,serviceCharge:Pick<'serviceCharge'>,hours:Pick<'hours'>,rentSteps:number[],chargeAmount:number,taxCharged:Pick<'taxCharged'>,renovationDeposit:number};
/** The range of every slider. The server checks the same numbers. */
export const ranges={
 repairLimit:{min:0,max:1000,step:50},occupants:{min:1,max:12,step:1},noticeMonths:{min:1,max:6,step:1},graceDays:{min:0,max:14,step:1},lateRate:{min:0,max:10,step:1},visitHours:{min:24,max:72,step:12},airconMonths:{min:0,max:12,step:1},
 guestNights:{min:1,max:30,step:1},cureDays:{min:7,max:30,step:1},minStay:{min:1,max:36,step:1},exitCap:{min:1,max:3,step:1},renewNotice:{min:1,max:6,step:1},rentRise:{min:0,max:20,step:1},fitOutWeeks:{min:0,max:12,step:1},
 keySets:{min:1,max:8,step:1},parkingBays:{min:0,max:8,step:1},reportDays:{min:3,max:30,step:1},urgentHours:{min:24,max:72,step:12},repairDays:{min:7,max:30,step:1},viewings:{min:0,max:3,step:1},
} as const;
export type Slider=keyof typeof ranges;
const common={payEvery:'1',ownerName:'',furnishing:'partly',bills:'tenant',occupants:4,sublet:'no',dutyPayer:'tenant',extra:'',landlordCompany:'',tenantCompany:'',tenantCompanyNo:'',businessUse:'',fitOutWeeks:0,licence:'leave',signage:'ask',serviceTax:'added',exitCap:2,minStay:12,keySets:2,parkingBays:0,homeWork:'yes',serviceCharge:'landlord',hours:'any',chargeAmount:0,taxCharged:'no',renovationDeposit:0} as const;
export const defaults:Options={...common,rentSteps:[],repairLimit:150,pets:'ask',smoking:'no',noticeMonths:2,graceDays:7,lateRate:0,visitHours:24,airconMonths:6,guestNights:14,cureDays:14,leave:'agree',renewal:'talk',renewNotice:2,rentRise:10,reinstate:'original',liability:'yes',included:[],addedItems:[],reportDays:14,urgentHours:48,repairDays:14,viewings:2,quiet:'eleven',decorate:'ask',cleaning:'self',transfer:'no'};
/** Whole months in a period, both days included. */
export function monthsIn(start:string,last:string){let n=0;while(n<400&&addDays(addMonths(start,n+1),-1)<=last)n++;return n}
/** How many more years start after the first one. */
export const laterYears=(months:number)=>Math.max(0,Math.ceil(months/12)-1);
/** What the signed answers add to the basic rent, in sen. */
export const moneyTerms=(o:Partial<Options>):MoneyTerms=>({steps:(o.rentSteps||[]).map(n=>Math.round(n*100)),charge:o.serviceCharge==='tenant'?Math.round((o.chargeAmount||0)*100):0,tax:o.serviceTax==='added'&&o.taxCharged==='yes'});
export const styles=[
 {name:'Easy-going',detail:'More freedom for the tenant, and an easier way out for both of you.'},
 {name:'Balanced',detail:'A middle way on every question.'},
 {name:'Careful',detail:'Clearer limits and more certainty for the landlord. The tenant’s legal protection stays the same.'},
] as const;
/** One slider sets a starting point for every rule. Each answer can still be changed. */
export function startWith(style:number,months:number):Partial<Options>{
 const longest=Math.max(1,months-1);
 return [
  {repairLimit:100,pets:'yes',smoking:'outside',graceDays:10,lateRate:0,visitHours:48,airconMonths:0,guestNights:30,cureDays:21,leave:months>1?'both':'agree',minStay:Math.min(6,longest),noticeMonths:1,exitCap:1,renewal:'option',renewNotice:1,rentRise:5,reinstate:'keep',liability:'no',sublet:'ask',reportDays:21,urgentHours:24,repairDays:14,viewings:1,quiet:'none',decorate:'small',cleaning:'self',transfer:'yes'},
  {repairLimit:150,pets:'ask',smoking:'no',graceDays:7,lateRate:0,visitHours:24,airconMonths:6,guestNights:14,cureDays:14,leave:months>12?'tenant':'agree',minStay:Math.min(12,longest),noticeMonths:2,exitCap:2,renewal:'talk',renewNotice:2,rentRise:10,reinstate:'original',liability:'yes',sublet:'no',reportDays:14,urgentHours:48,repairDays:14,viewings:2,quiet:'eleven',decorate:'ask',cleaning:'self',transfer:'no'},
  {repairLimit:300,pets:'no',smoking:'no',graceDays:3,lateRate:8,visitHours:24,airconMonths:4,guestNights:7,cureDays:14,leave:'agree',minStay:Math.min(12,longest),noticeMonths:3,exitCap:3,renewal:'talk',renewNotice:3,rentRise:10,reinstate:'original',liability:'yes',sublet:'no',reportDays:7,urgentHours:48,repairDays:21,viewings:3,quiet:'ten',decorate:'no',cleaning:'pro',transfer:'no'},
 ][style] as Partial<Options>;
}
export type Facts={landlord:string,tenant:string,owner:string,label:string,address:string,kind:string,start:string,last:string,rent:number,payee:string,deposit:{plan:Plan,total:number}|null};
/** The part that people write themselves. */
export const EXTRA='Extra terms';
export type Clause={title:string,text:string[]};
export type Body={title:string,facts:Facts,clauses:Clause[],average?:number};
export const longDay=(iso:string)=>new Date(iso+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'});
const nth=(n:number)=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');
export const count=(n:number,one:string)=>`${n} ${one}${n===1?'':'s'}`;
const notice=(n:number)=>`${n} ${n===1?'month’s':'months’'}`;
/** What the form still needs before it can be sent, in plain words. */
export function problems(o:Options,use:Use,months:number):string[]{
 const out:string[]=[];if(use==='business'&&o.businessUse.trim().length<3)out.push('Say what business the tenant will run there.');
 if(o.rentSteps.length&&(o.rentSteps.length!==laterYears(months)||o.rentSteps.some(n=>!(n>0))))out.push('Enter the monthly rent for each year, or keep one rent for the whole period.');
 if(use==='home'&&(o.chargeAmount||o.renovationDeposit||o.taxCharged==='yes'))out.push('Service charge, service tax and a renovation deposit are only for business premises.');
 if(!!o.tenantCompany!==!!o.tenantCompanyNo)out.push('Enter both the tenant company’s name and its registration number, or neither.');
 if(Number(o.payEvery)>1&&Number(o.payEvery)>months)out.push(`Choose a rent payment that covers no more than the ${count(months,'month')} of this tenancy.`);
 if(o.leave!=='agree'&&o.minStay>=months)out.push(`Choose a minimum stay shorter than the ${count(months,'month')} of this tenancy, or let it end early only if both agree.`);return out;
}
/**
 * Plain-English clauses, always built the same way from the tenancy and the choices. The law behind each one is in docs/research/TENANCY-AGREEMENT-15.md.
 * A starting point: a Malaysian lawyer has not checked it.
 */
export function writeAgreement(f:Facts,o:Options):Body{
 const home=useOf(f.kind)==='home',place=home?'home':'premises',party=(company:string,no:string,person:string)=>company?`${company}${no?` (company no. ${no})`:''}, represented by ${person}`:person;
 const landlord=f.owner?`${f.owner}, represented by ${f.landlord}`:home?f.landlord:party(o.landlordCompany,'',f.landlord),kit=Object.entries(items[home?'home':'business']).filter(([k])=>o.included.includes(k)).map(([,v])=>v==='TV'||v==='CCTV'?v:v[0].toLowerCase()+v.slice(1)).concat(o.addedItems),long=f.last>addDays(addMonths(f.start,36),-1);
 const early=o.leave==='agree'?[`Either person can ask to end early with at least ${notice(o.noticeMonths)} written notice. The tenancy ends early only when the other person agrees, or when the law allows it.`,'A tenant who leaves without agreement may owe the landlord’s real loss, such as rent until a new tenant starts. The landlord takes reasonable steps to find one.']
  :[`After the first ${count(o.minStay,'month')}, ${o.leave==='both'?'either person':'the tenant'} can end the tenancy with at least ${notice(o.noticeMonths)} written notice, without giving a reason. Rent is due until the last day.`,`A tenant who leaves sooner owes the landlord’s real loss, such as rent until a new tenant starts, and never more than ${notice(o.exitCap)} rent. The landlord takes reasonable steps to find a new tenant.`,
   o.leave==='both'?'Neither person can use this notice to end the tenancy sooner.':'The landlord cannot use this notice. The landlord can end early only if the tenant agrees, or under “If a promise is broken”.'];
 const terms=moneyTerms(o),every=Number(o.payEvery),due=`due on the ${nth(Number(f.start.slice(8)))}, or on the last day of a shorter month`,years=[f.rent,...terms.steps].map((rent,i,all)=>{const to=addDays(addMonths(f.start,12*(i+1)),-1);return `${ringgit(rent)} each month from ${longDay(addMonths(f.start,12*i))} to ${longDay(i===all.length-1||to>f.last?f.last:to)}.`});
 const extraDeposit=!home&&o.renovationDeposit?[`Renovation deposit: ${ringgit(o.renovationDeposit*100)}, paid before any work starts and kept apart from the deposit above. It covers only the cost of finishing or removing the tenant’s work and putting right damage from it. The landlord returns the rest within 14 days after the tenant has met “Changes and signs”.`]:[];
 const clauses:Clause[]=[
  {title:'The people',text:[`Landlord: ${landlord}.`,`Tenant: ${home?f.tenant:party(o.tenantCompany,o.tenantCompanyNo,f.tenant)}.`,...(!home&&(o.tenantCompany||o.landlordCompany)?['A person who signs for a company confirms that the company has allowed them to.']:[])]},
  {title:home?'The home':'The premises',text:[`${f.label}, ${f.address}. ${f.kind}, ${choices.furnishing[o.furnishing].toLowerCase()}.`,...(kit.length?[`It comes with: ${kit.join(', ')}.`]:[]),'The condition of each room and item is in the move-in record that both people can read and answer.',`The tenant can add problems they find in the first ${count(o.reportDays,'day')}. Those are not charged to the tenant.`]},
  {title:'Keys and parking',text:[`The tenant receives ${count(o.keySets,'set')} of keys and access cards. A lost one is replaced at its real cost.`,o.parkingBays?`${count(o.parkingBays,'parking bay')} ${o.parkingBays===1?'is':'are'} included in the rent.`:'No parking bay is included.']},
  ...(home?[]:[{title:'The business',text:[`The premises are used only for: ${o.businessUse.trim().replace(/\.+$/,'')}.`,`Opening hours: ${o.hours==='any'?'any hours that the building and the licences allow':'8 am to 10 pm'}.`,'The tenant gets and keeps every business, signboard and trade licence. The landlord gives the documents that the authorities ask the owner for, but does not promise that a licence will be given.',
   o.licence==='leave'?'If an authority refuses a licence the business needs, and the tenant applied properly, the tenant can end the tenancy with one month’s written notice and pays rent until the last day.':'If an authority refuses a licence, the tenancy continues unless both people agree to end it.']}]),
  {title:'How long',text:[`From ${longDay(f.start)} to ${longDay(f.last)}.`,...(!home&&o.fitOutWeeks?[`The tenant can enter from ${longDay(addDays(f.start,-7*o.fitOutWeeks))} to prepare the premises. No rent is due for that time. The tenant pays for the electricity and water used, and every other rule here already applies.`]:[]),
   ...(long?['This period is longer than three years. In Peninsular Malaysia it needs a lease in Form 15A, registered at the land office. This document alone does not do that. Sabah and Sarawak have their own land laws.']:[])]},
  {title:'Rent',text:[...(terms.steps.length?[...years,o.payEvery==='1'?`Rent is ${due}.`:`Rent is paid ${every} months at a time, in advance, from ${longDay(f.start)}. A last period that is shorter costs less.`,...(every>1?['If the tenancy ends early, rent already paid for days after the last day is returned to the tenant, less anything the tenant owes.']:[])]:o.payEvery==='1'?[`${ringgit(f.rent)} each month, ${due}. The rent stays the same for the whole period.`]:[`${ringgit(f.rent)} a month, paid ${o.payEvery} months at a time: ${ringgit(f.rent*Number(o.payEvery))} in advance on ${longDay(f.start)}${addMonths(f.start,Number(o.payEvery))>f.last?'':`, then every ${o.payEvery} months`}. A last period that is shorter costs less. The rent stays the same for the whole period.`,'If the tenancy ends early, rent already paid for days after the last day is returned to the tenant, less anything the tenant owes.']),f.payee?`Pay to the account held by ${f.payee}. The tenant keeps each payment slip.`:'The landlord gives the account details before the first payment. The tenant keeps each payment slip.',
   o.lateRate?`Rent is late when it is unpaid ${count(o.graceDays,'day')} after the due date. From then the late amount earns simple interest of ${o.lateRate}% a year until it is paid. Nothing else is charged for being late.`:`Rent is late when it is unpaid ${count(o.graceDays,'day')} after the due date. No charge is added for being late.`,
   ...(home?[]:[terms.tax?`The landlord charges service tax on this rent. It is added to each payment at the rate in force, ${serviceTaxRate(f.start)}% when this was written, with a tax invoice.`:o.serviceTax==='added'?'If the law requires the landlord to charge service tax on this rent, it is added at the rate in force, with a tax invoice.':'The rent includes any service tax that the law requires the landlord to charge.'])]},
  {title:'Deposit',text:f.deposit?[`${ringgit(f.deposit.total)} (${plans[f.deposit.plan].name}: ${plans[f.deposit.plan].detail}).`,'The deposit is not rent and cannot pay for the last months. It can cover only unpaid rent, unpaid bills, and damage or cleaning beyond normal wear. The landlord lists each amount with its reason and proof.',
   `The landlord has ${CLAIM_DAYS} days after the tenancy is complete to ask for an amount. The rest is returned, less only what both people accept or what is decided under “If you disagree”.`,...extraDeposit]:[...extraDeposit,'No deposit is agreed in this document. A deposit agreed later is recorded separately and needs both people to agree.']},
  {title:'Bills',text:[`The ${o.bills} pays for electricity, water, internet and sewerage used during the tenancy.`,terms.charge?`The tenant pays ${ringgit(terms.charge)} each month for the building’s service charge, together with the rent. The landlord pays the building, the sinking fund, assessment tax and quit rent.`:!home&&o.serviceCharge==='tenant'?'The tenant pays the building’s monthly service charge at the amount on the building’s bill. The landlord pays the sinking fund, assessment tax and quit rent.':'The landlord pays assessment tax, quit rent, the sinking fund and the building’s maintenance fee.']},
  {title:'Repairs',text:['The landlord keeps the structure, roof, wiring, pipes and supplied appliances working.',`After being told, the landlord starts urgent repairs within ${o.urgentHours} hours and other repairs within ${count(o.repairDays,'day')}. Urgent means no water or electricity, a serious leak, a broken main lock or any danger.`,o.repairLimit?`The tenant pays for small repairs up to ${ringgit(o.repairLimit*100)} each, and for damage they or their ${home?'guests':'staff and customers'} cause. Normal wear from ${home?'daily living':'everyday business use'} is not damage.`:`The tenant pays only for damage they or their ${home?'guests':'staff and customers'} cause. Normal wear from ${home?'daily living':'everyday business use'} is not damage.`,
   ...(o.airconMonths?[`The landlord services any air conditioner before the tenant moves in. The tenant then has it serviced every ${o.airconMonths===1?'month':`${o.airconMonths} months`}. Other air conditioner repairs follow the rules above.`]:[])]},
  home?{title:'Living in the home',text:[`Up to ${o.occupants} ${o.occupants===1?'person':'people'} may live here. A guest who stays more than ${count(o.guestNights,'night')} in a row needs the landlord’s agreement. Pets: ${choices.pets[o.pets].toLowerCase()}. Smoking: ${choices.smoking[o.smoking].toLowerCase()}.`,`Renting the home or a room to others: ${choices.sublet[o.sublet].toLowerCase()}. Short stays for paying guests are not allowed.`,`Quiet hours: ${choices.quiet[o.quiet].toLowerCase()}. Working from home, without customers visiting: ${choices.homeWork[o.homeWork].toLowerCase()}. Nails, screws and paint on the walls: ${choices.decorate[o.decorate].toLowerCase()}.`]}
   :{title:'Changes and signs',text:['The tenant asks the landlord in writing before any building work, and gets the approvals the building and the authorities require. The structure is never changed.',`Signs outside: ${choices.signage[o.signage].toLowerCase()}. Letting others use the premises: ${choices.sublet[o.sublet].toLowerCase()}.`,
    o.reinstate==='original'?'Before leaving, the tenant removes their work and signs and puts the premises back as they were in the move-in record, except for normal wear.':'Work the landlord approved in writing can stay when the tenant leaves. The tenant removes their signs and repairs any damage from removing them.']},
  {title:'Using it well',text:[`The tenant keeps the ${place} clean, follows the building’s rules, and does not ${home?'change the structure, ':''}disturb neighbours or do anything against the law there. The landlord does not disturb the tenant’s peaceful use of the ${place}.`]},
  {title:'Visits',text:[`The landlord asks at least ${o.visitHours} hours before a visit and agrees a time with the tenant. Emergencies such as fire or a burst pipe are the exception.`,...(o.viewings?[`In the last ${count(o.viewings,'month')}, the landlord can also bring people who may rent or buy the ${place}, with the same notice.`]:[])]},
  {title:'Insurance and serious damage',text:[`The landlord insures the building. The tenant insures their own belongings${home?'':', stock and equipment'}${home||o.liability==='no'?'':', and keeps public liability insurance for the business'}.`,`If fire, flood or another event that is not the tenant’s fault makes the ${place} unusable, rent stops for the part that cannot be used. If it is not fixed within 60 days, either person can end the tenancy in writing.`]},
  {title:'Ending early',text:[...early,...(home&&o.transfer==='yes'?[`If the tenant’s employer moves their work to another state or country, the tenant can end the tenancy with at least ${notice(o.noticeMonths)} written notice and the employer’s letter. Nothing more is owed for leaving early.`]:[])]},
  {title:'If a promise is broken',text:[`If one person breaks this agreement, the other first explains in writing what is wrong and gives ${o.cureDays} days to put it right. If a serious problem is not put right in that time, including late rent, they can end the tenancy in writing.`,`Only a court can order a tenant to leave. The landlord does not change the locks, remove belongings or cut water or electricity to make the tenant leave.`]},
  {title:'Staying longer',text:[o.renewal==='option'?`The tenant can renew once for up to the same length by telling the landlord in writing at least ${count(o.renewNotice,'month')} before the last day, if no rent is late. The new rent is agreed by both people and is at most ${o.rentRise}% higher. If they cannot agree, it goes up by ${o.rentRise}%.`:`Both people say at least ${count(o.renewNotice,'month')} before the last day if they want to continue. Nobody has to renew.`,
   'A new period needs a new agreement. A tenant who stays after the last day without agreement may owe up to double rent, as the Civil Law Act 1956 allows.']},
  {title:`If the ${place} ${home?'is':'are'} sold`,text:['The landlord tells the tenant in writing, and sells only to a buyer who agrees to follow this agreement and take over the deposit.']},
  {title:'Moving out',text:[`Both people compare the ${place} with the move-in record. The tenant returns the keys and leaves the ${place} clean and empty of their belongings.`,...(o.cleaning==='pro'?['The tenant pays a cleaning company to clean it before returning the keys, and shows the receipt.']:[])]},
  {title:'If you disagree',text:['Both people first try to settle it using the records they share. If they use the fair decision step, nothing is final unless both accept or a reviewer decides. Either person can still go to court.']},
  {title:'Stamp duty',text:[`${o.dutyPayer==='shared'?'The landlord and the tenant each pay half of the stamp duty':`The ${o.dutyPayer} pays the stamp duty`}. This agreement is stamped within 30 days after both people have signed.`]},
  ...(o.extra?[{title:EXTRA,text:o.extra.split(/\n+/).map(l=>l.trim()).filter(Boolean)}]:[]),
  {title:'Law and signatures',text:['The law of Malaysia applies. If the law gives either person stronger protection than this agreement, the law wins. If one part cannot be used, the rest still counts.','Notices are in writing: a message in Rental Trust, an email or a letter. Both people agree to sign electronically. Changes count only when both agree in writing.']},
 ];
 const average=averageMonthly(f.start,f.last,f.rent,terms);return {title:home?'Tenancy agreement':'Commercial tenancy agreement',facts:f,clauses,...(average!==f.rent?{average}:{})};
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
