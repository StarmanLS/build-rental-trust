import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/db';
import {RentalService} from '../server/domain';
import {AgreementService} from '../server/agreements';
import {defaults} from '../server/agreement-text';
import {DirectDepositService} from '../server/direct-deposits';
import {LifecycleService} from '../server/lifecycle';
import {OfferLetterService} from '../server/offer-letters';
import {PaymentService} from '../server/payments';
let db:Awaited<ReturnType<typeof openDatabase>>,today='2027-01-10';const now=()=>today,user=(id:string)=>({id,email:`${id}@example.invalid`,emailVerified:true}) as any;
const rental=()=>new RentalService(db.pg,'http://localhost:5199',undefined,now),offers=()=>new OfferLetterService(db.pg,now),direct=()=>new DirectDepositService(db.pg,now),agreements=()=>new AgreementService(db.pg,now),pay=()=>new PaymentService(db.pg,now);
const letter={businessUse:'Bakery with takeaway',fitOutWeeks:4,earnest:3200,signDays:14,plan:'3+1',rentSteps:[3400],reasons:['licence'],fullName:'Farid Rahman'},fails=(status:number)=>(e:any)=>e.status===status||status===422&&e.name==='ZodError';
before(async()=>{db=await openDatabase();for(const id of ['tenant','landlord','other'])await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$1,$2,true,now(),now())',[id,`${id}@example.invalid`])});
after(()=>db.pg.close());
async function draft(kind='Shop lot'){const p=await rental().createProperty('landlord',{label:kind,address:'1 Jalan Ipoh, Ipoh',kind,role:'owner'});return (await rental().createTenancy('landlord',{propertyId:p.id,startDate:'2027-03-01',endDate:'2029-02-28',rent:3200})).id as string}
async function invite(tid:string){const i=await rental().invite('landlord',tid,{email:'tenant@example.invalid'});return {id:i.id,token:new URL(i.link).hash.slice(1)}}
async function accepted(){const tid=await draft();await offers().write('landlord',tid,letter);const i=await invite(tid),l=(await offers().forInvitation(user('tenant'),i.id)).letter!;await rental().respond(user('tenant'),i.id,{token:i.token,decision:'accept',offer:{fullName:'Mei Ling',sha256:l.sha256}});return tid}
async function signBoth(tid:string,more={}){await agreements().write('landlord',tid,{...defaults,businessUse:'Bakery',...more});const a=(await agreements().view('landlord',tid)).agreement!;for(const who of ['landlord','tenant'])await agreements().sign(who,a.id,{fullName:who+' name',sha256:a.sha256,agree:true})}
test('a letter is only for business premises, only from the landlord, and only the invited person can read it',async()=>{
 const home=await draft('Apartment');await assert.rejects(offers().write('landlord',home,letter),fails(409));const tid=await draft();await assert.rejects(offers().write('other',tid,letter),fails(404));await assert.rejects(offers().write('landlord',tid,{...letter,rentSteps:[3400,3600]}),fails(422));
 await offers().write('landlord',tid,letter);const i=await invite(tid);await assert.rejects(offers().forInvitation(user('other'),i.id),fails(404));await assert.rejects(offers().view('tenant',tid),fails(404));await assert.rejects(offers().write('landlord',tid,letter),fails(409));
 const words=(await offers().forInvitation(user('tenant'),i.id)).letter!.body.clauses.flatMap((c:any)=>c.text).join(' ');assert.match(words,/RM 3,400\.00 each month from 1 March 2028/);assert.match(words,/1 February 2027 to prepare/);assert.match(words,/refuses a licence/);assert.doesNotMatch(words,/head landlord/);
 await assert.rejects(rental().respond(user('tenant'),i.id,{token:i.token,decision:'accept'}),fails(422));assert.equal((await db.pg.query('SELECT status FROM tenancies WHERE id=$1',[tid])).rows[0].status,'invitation_sent');
});
test('accepting the letter sets the day to sign by, and the agreement starts from its answers',async()=>{
 const tid=await accepted(),l=(await offers().view('tenant',tid)).letter!;assert.deepEqual([l.status,l.signBy,l.acceptedName],['accepted','2027-01-24','Mei Ling']);assert.ok((await offers().pdf('tenant',tid,true)).length>1000);await assert.rejects(offers().view('other',tid),fails(404));
 const o=(await agreements().view('landlord',tid)).options;assert.deepEqual([o.businessUse,o.fitOutWeeks,o.rentSteps,o.licence],['Bakery with takeaway',4,[3400],'leave']);
 assert.ok((await direct().notices('landlord')).some(n=>n.title==='Write the tenancy agreement'&&n.due==='2027-01-24'));
});
test('changed terms need a new letter before the next invitation',async()=>{
 const tid=await draft();await offers().write('landlord',tid,letter);await new LifecycleService(db.pg,now).editTerms('landlord',tid,{startDate:'2027-03-01',endDate:'2029-02-28',rent:3000});await assert.rejects(invite(tid),fails(409));assert.equal((await offers().view('landlord',tid) as any).outdated,true);
 await offers().remove('landlord',tid);const i=await invite(tid);await rental().respond(user('tenant'),i.id,{token:i.token,decision:'accept'});assert.deepEqual((await direct().view('tenant',tid)).deposits,[]);
});
test('each person records only their own step, and the earnest deposit becomes part of the first rent',async()=>{
 const tid=await accepted();await assert.rejects(direct().act('landlord',tid,{do:'sent',kind:'earnest',on:today}),fails(403));await assert.rejects(direct().act('tenant',tid,{do:'sent',kind:'earnest',on:'2027-02-01'}),fails(422));await assert.rejects(direct().act('other',tid,{do:'sent',kind:'earnest',on:today}),fails(404));
 await direct().act('tenant',tid,{do:'sent',kind:'earnest',on:today});await assert.rejects(direct().act('tenant',tid,{do:'received',kind:'earnest'}),fails(403));await direct().act('landlord',tid,{do:'not_received',kind:'earnest'});assert.equal((await direct().view('tenant',tid)).deposits[0].status,'due');
 await direct().act('tenant',tid,{do:'sent',kind:'earnest',on:today});await direct().act('landlord',tid,{do:'received',kind:'earnest'});assert.equal((await pay().view('tenant',tid)).paid,0);
 await signBoth(tid,{rentSteps:[3400],serviceCharge:'tenant',chargeAmount:250,taxCharged:'yes',renovationDeposit:3000});const v=await pay().view('tenant',tid);
 assert.equal(v.paid,320000);assert.deepEqual(v.months[0].parts,{rent:320000,charge:25000,tax:19200});assert.equal(v.months[0].paid,320000);assert.equal(v.months[12].parts!.rent,340000);
 const d=(await direct().view('landlord',tid)).deposits;assert.equal(d[0].counted,true);assert.deepEqual(d[0].can,[]);assert.deepEqual([d[1].kind,d[1].amount,d[1].status],['renovation',300000,'due']);
 await direct().act('tenant',tid,{do:'sent',kind:'renovation',on:today});await direct().act('landlord',tid,{do:'received',kind:'renovation'});await assert.rejects(direct().act('landlord',tid,{do:'return',kind:'renovation',kept:500}),fails(422));await assert.rejects(direct().act('landlord',tid,{do:'return',kind:'renovation',kept:5000,reason:'Repairing the floor'}),fails(422));
 await direct().act('landlord',tid,{do:'return',kind:'renovation',kept:500,reason:'Repairing the floor'});await direct().act('tenant',tid,{do:'got_it',kind:'renovation'});assert.equal((await direct().view('tenant',tid)).deposits[1].status,'closed');
});
test('nothing is kept from the earnest deposit before the time to sign has passed',async()=>{
 const tid=await accepted();await direct().act('tenant',tid,{do:'sent',kind:'earnest',on:today});await direct().act('landlord',tid,{do:'received',kind:'earnest'});const keep={do:'return',kind:'earnest',kept:1000,reason:'The tenant changed their mind'};
 await assert.rejects(direct().act('landlord',tid,keep),fails(409));today='2027-01-25';await direct().act('landlord',tid,keep);assert.equal((await direct().view('tenant',tid)).deposits[0].kept,100000);today='2027-01-10';
});
