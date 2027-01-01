import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {openDatabase} from '../server/db';
import {RentalService} from '../server/domain';
import {AgreementService} from '../server/agreements';
import {AgreementChangeService} from '../server/agreement-changes';
import {canPrint} from '../server/agreement-pdf';
import {businessKinds,choices,defaults,monthsIn,problems,ranges,startWith,useOf,writeAgreement,type Facts,type Options} from '../server/agreement-text';
import {DepositService} from '../server/deposits';
import {homeTemplate} from '../server/home-template';
import {JudgeService} from '../server/judge';
import {PaymentService} from '../server/payments';
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,n=0;const at=()=>'2027-01-05',agr=()=>new AgreementService(db.pg,at);
const T={id:'tenant',email:'tenant@example.invalid',emailVerified:true},F:Facts={landlord:'Aina',tenant:'Daniel',owner:'',label:'Seri Maya A-1',address:'1 Jalan Contoh, Ipoh',kind:'Condominium',start:'2027-01-01',last:'2028-12-31',rent:150000,payee:'',deposit:null};
const all=(f:Partial<Facts>,o:Partial<Options>)=>writeAgreement({...F,...f},{...defaults,...o}).clauses.map(c=>`${c.title}: ${c.text.join(' ')}`).join('\n');
async function tenancy(kind='Condominium',last='2028-12-31'){const p=await svc.createProperty('landlord',{label:`Unit ${++n}`,address:`${n} Jalan Contoh, Ipoh`,kind,role:'owner'}),tid=(await svc.createTenancy('landlord',{propertyId:p.id,startDate:'2027-01-01',endDate:last,rent:1500})).id,i=await svc.invite('landlord',tid,{email:T.email});await svc.respond(T as any,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});return tid as string}
const sign=async(tid:string)=>{for(const who of ['landlord','tenant']){const a=(await agr().view(who,tid)).agreement!;await agr().sign(who,a.id,{fullName:'Nama Contoh',sha256:a.sha256,agree:true})}};
before(async()=>{db=await openDatabase();svc=new RentalService(db.pg,'http://localhost:5199');for(const [id,name] of [['tenant','Daniel'],['landlord','Aina']])await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[id,name,`${id}@example.invalid`])});
after(()=>db.pg.close());
test('no choice can write a term the law does not allow, or lose the tenant’s protection',()=>{
 for(const kind of ['Condominium',...businessKinds])for(const style of [0,1,2])for(const months of [1,6,12,24,36]){
  const o={...defaults,...startWith(style,months),businessUse:'A bookshop'} as Options,text=all({kind},o);assert.deepEqual(problems(o,useOf(kind),months),[],`${style} ${months}`);
  for(const must of ['Only a court can order a tenant to leave.','does not change the locks','Either person can still go to court.','within 30 days after both people have signed','If the law gives either person stronger protection'])assert.ok(text.includes(must),must);
  assert.ok(canPrint(text)&&!/undefined|NaN|\bclause \d/.test(text));for(const [k,r] of Object.entries(ranges)){const v=o[k as 'minStay'];assert.ok(v>=r.min&&v<=r.max&&(v-r.min)%r.step===0,`${k} ${v}`)}
 }
 for(const [k,set] of Object.entries(choices))for(const v of Object.keys(set))assert.ok(!all({kind:'Office'},{businessUse:'Books',[k]:v}).includes('undefined'),`${k} ${v}`);
});
test('a home and a business get their own terms',()=>{
 const home=all({},{}),shop=all({kind:'Shop lot'},{businessUse:'Café with takeaway.',tenantCompany:'Contoh Sdn Bhd',tenantCompanyNo:'202701000001',fitOutWeeks:4});
 assert.ok(home.includes('Living in the home')&&!/licence|service tax|liability/i.test(home));assert.ok(!/Pets|Smoking/.test(shop));
 for(const x of ['only for: Café with takeaway.','Contoh Sdn Bhd (company no. 202701000001), represented by Daniel','4 December 2026','service tax','public liability insurance','back as they were'])assert.ok(shop.includes(x),x);
});
test('the signed agreement decides how often rent is paid',async()=>{
 const pay=new PaymentService(db.pg,at),tid=await tenancy();assert.match(all({},{payEvery:'3'}),/RM 1,500\.00 a month, paid 3 months at a time: RM 4,500\.00 in advance on 1 January 2027.*already paid for days after the last day is returned/);assert.match(all({},{payEvery:'12'}),/RM 18,000\.00/);assert.ok(!all({},{}).includes('at a time'));
 assert.match(problems({...defaults,payEvery:'12'},'home',6)[0],/rent payment/);assert.deepEqual(problems({...defaults,payEvery:'12'},'home',12),[]);
 await agr().write('landlord',tid,{...defaults,payEvery:'3'});let v=await pay.view('tenant',tid);assert.deepEqual([v.every,v.months.length],[1,24]);
 await sign(tid);v=await pay.view('tenant',tid);assert.deepEqual([v.every,v.months.length,v.months[0].amount,v.months[0].ends,v.owed],[3,8,450000,'2027-03-31',450000]);
 const jan=await pay.business('landlord','2027-01'),feb=await pay.business('landlord','2027-02'),row=(b:any)=>b.rows.find((r:any)=>r.tenancyId===tid);assert.equal(row(jan).amount,450000);assert.equal(row(jan).covered,false);
 assert.equal(row(feb).covered,true);assert.equal(row(feb).due,'2027-01-01');assert.equal(feb.due,feb.rows.filter((r:any)=>!r.covered).reduce((n:number,r:any)=>n+r.amount,0));assert.equal(feb.dueCount,feb.rows.filter((r:any)=>!r.covered).length);
 const short=await tenancy('Condominium','2027-06-30');await assert.rejects(()=>agr().write('landlord',short,{...defaults,payEvery:'12'}),/rent payment/);
});
test('sliders write the number that was chosen, and leaving early follows the choice',()=>{
 assert.match(all({},{lateRate:6,graceDays:5}),/unpaid 5 days after the due date.*interest of 6% a year/);assert.match(all({},{leave:'tenant',minStay:12,noticeMonths:2,exitCap:1}),/After the first 12 months, the tenant can end.*2 months’ written notice.*never more than 1 month’s rent.*The landlord cannot use this notice/);
 assert.match(all({},{leave:'both'}),/either person can end/);assert.match(all({},{renewal:'option',renewNotice:3,rentRise:5}),/at least 3 months before.*at most 5% higher/);assert.ok(all({last:'2030-01-01'},{}).includes('Form 15A')&&!all({last:'2029-12-31'},{}).includes('Form 15A'));
 assert.equal(monthsIn('2027-01-31','2027-02-27'),1);assert.equal(monthsIn('2027-01-01','2027-12-30'),11);
});
test('every setting changes the words it is about',()=>{
 const home:[Partial<Options>,RegExp][]=[[{included:['tv','fridge']},/It comes with: fridge, TV\./],[{keySets:3},/3 sets of keys/],[{parkingBays:2},/2 parking bays are included/],[{reportDays:21},/first 21 days/],[{urgentHours:72,repairDays:20},/within 72 hours and other repairs within 20 days/],[{viewings:0},/exception\.\n/],[{viewings:3},/last 3 months, the landlord can also/],[{quiet:'ten'},/Quiet hours: 10 pm to 7 am/],[{homeWork:'no'},/customers visiting: not allowed/],[{decorate:'small'},/walls: small holes are fine/],[{cleaning:'pro'},/shows the receipt/],[{transfer:'yes'},/employer’s letter/]];
 for(const [x,want] of home){assert.match(all({},x),want);assert.notEqual(all({},x),all({},{}),JSON.stringify(x))}
 const shop=(x:Partial<Options>)=>all({kind:'Office'},{businessUse:'Books',...x});assert.match(shop({serviceCharge:'tenant'}),/tenant pays the building’s monthly service charge/);assert.match(shop({hours:'day'}),/8 am to 10 pm/);assert.ok(!/employer|Quiet/.test(shop({transfer:'yes'})));assert.match(shop({included:['counter','bed']}),/comes with: counter\./);
});
test('the server checks what the screen checks',async()=>{
 const tid=await tenancy('Shop lot'),v=await agr().view('landlord',tid);assert.equal(v.use,'business');assert.equal(v.months,24);assert.equal(v.options.leave,'tenant');
 for(const [bad,why] of [[{},/what business/],[{businessUse:'Books',tenantCompany:'Contoh'},/both the tenant company/],[{businessUse:'Books',leave:'both',minStay:24},/shorter than the 24 months/]] as const)await assert.rejects(()=>agr().write('landlord',tid,{...defaults,...bad}),why);
 for(const bad of [{lateRate:11},{graceDays:15},{cureDays:3},{included:['gold']},{keySets:0},{quiet:'never'},{minStay:0},{leave:'landlord'}])await assert.rejects(()=>agr().write('landlord',tid,{...defaults,businessUse:'Books',...bad}));
 await agr().write('landlord',tid,{...defaults,businessUse:'Books'});assert.equal((await agr().view('tenant',tid)).agreement!.body.title,'Commercial tenancy agreement');await sign(tid);
 const ch=new AgreementChangeService(db.pg,at);assert.equal(((await ch.view('tenant',tid)) as any).use,'business');await assert.rejects(()=>ch.propose('landlord',tid,{items:{pets:'yes'},effectiveOn:'2027-01-05',fullName:'Nama Contoh',agree:true}),/only for homes/);
});
test('an agreement written before this change keeps its exact words and can still be signed and changed',async()=>{
 const tid=await tenancy(),facts={...F,label:`Unit ${n}`,address:`${n} Jalan Contoh, Ipoh`},body=JSON.stringify({title:'Tenancy agreement',facts,clauses:[{title:'Ending early',text:['The old words.']}]}),sha=createHash('sha256').update(body).digest('hex');
 const old={ownerName:'',furnishing:'partly',bills:'tenant',repairLimit:150,occupants:4,pets:'ask',smoking:'no',noticeMonths:2,dutyPayer:'tenant',extra:''};
 await db.pg.query("INSERT INTO agreements(id,tenancy_id,version,author_id,options,body,sha256,status) VALUES(gen_random_uuid(),$1,1,'landlord',$2,$3,$4,'offered')",[tid,JSON.stringify(old),body,sha]);
 const v=await agr().view('tenant',tid);assert.equal(v.agreement!.outdated,false);assert.equal(v.agreement!.body.clauses[0].text[0],'The old words.');assert.equal(v.options.leave,'agree');await sign(tid);
 const ch=new AgreementChangeService(db.pg,at);await ch.propose('landlord',tid,{items:{pets:'yes'},effectiveOn:'2027-01-05',fullName:'Nama Contoh',agree:true});assert.equal((await agr().view('tenant',tid)).agreement!.sha256,sha);
});
test('the larger deposit is only for business premises',async()=>{
 const dep=new DepositService(db.pg,new JudgeService(db.pg,at),at),home=await tenancy(),shop=await tenancy('Office');await assert.rejects(()=>dep.propose('landlord',home,{plan:'3+1'}),/only for shops/);await dep.propose('landlord',shop,{plan:'3+1'});assert.equal((await dep.view('tenant',shop)).deposit!.total,600000);await dep.respond('tenant',shop,{accept:true,plan:'3+1'});
 await agr().write('landlord',shop,{...defaults,businessUse:'Books'});assert.match(JSON.stringify((await agr().view('tenant',shop)).agreement!.body),/6,000\.00 \(3 \+ 1: 3 months security/);
});
test('a shop gets its own list of places to photograph',()=>{const l=homeTemplate({type:'business',bedrooms:1,bathrooms:1,furnished:'none',balcony:false,yard:true}).map(i=>i.label);assert.ok(l.includes('Entrance: shutter or gate')&&l.includes('Room: walls and floor')&&l.includes('Yard or loading area: whole area')&&!l.some(x=>/Kitchen|Living/.test(x)));assert.equal(new Set(l).size,l.length)});

test('shared pages open on the home someone lives in now',async()=>{
 const {sharedPick}=await import('../app/money-panels'),t=(id:string,status:string,phase:string)=>({id,status,phase});
 const rows=[t('next','mutually_confirmed','upcoming'),t('old','completed','completed'),t('now','mutually_confirmed','active')];
 assert.equal(sharedPick(rows,''),'now');assert.equal(sharedPick(rows,'old'),'old');assert.equal(sharedPick(rows.slice(0,2),''),'next');assert.equal(sharedPick([],''),'');
});
