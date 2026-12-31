import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import sharp from 'sharp';
import {openDatabase} from '../server/db';
import {RentalService} from '../server/domain';
import {AgreementService} from '../server/agreements';
import {canPrint} from '../server/agreement-pdf';
import {defaults} from '../server/agreement-text';
import {JourneyService} from '../server/journey';
import {addDays} from '../server/money-rules';
import type {Reading} from '../server/slip-reader';
import {ESetemAgent,loadStampConfig,readStampWebhook} from '../server/stamp-agent';
import {latePenalty,stampBy,stampDuty} from '../server/stamp-duty';
import {StampingService,practiceCertificate} from '../server/stamping';
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,agr:AgreementService,practice:StampingService,off:StampingService,today='2026-01-05',words='',n=0;
const people=['landlord','tenant','outsider'].map(id=>({id,email:`${id}@example.invalid`,emailVerified:true})),by=Object.fromEntries(people.map(p=>[p.id,p]));
const read=async():Promise<Reading>=>({amount:null,paidOn:null,reference:null,text:words,confidence:90,failed:false,by:'test'}),clock=()=>today;
before(async()=>{
 db=await openDatabase();svc=new RentalService(db.pg,'http://localhost:5199',undefined,clock);agr=new AgreementService(db.pg,clock);practice=new StampingService(db.pg,agr,null,true,clock,read);off=new StampingService(db.pg,agr,null,false,clock,read);
 for(const u of people)await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[u.id,'Name '+u.id,u.email]);
});
beforeEach(()=>{today='2026-01-05';words=''});after(()=>db.pg.close());
async function home(role='owner'){
 const p=await svc.createProperty('landlord',{label:'Unit '+(++n),address:'9 Jalan Contoh, Kuala Lumpur',kind:'Apartment',role}),t=await svc.createTenancy('landlord',{propertyId:p.id,startDate:'2026-01-01',endDate:'2027-12-31',rent:1400}),i=await svc.invite('landlord',t.id,{email:by.tenant.email});
 await svc.respond(by.tenant as any,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});return t.id as string;
}
const current=async(tid:string)=>(await agr.view('tenant',tid)).agreement!;
const sign=async(who:string,tid:string)=>{const a=await current(tid);return agr.sign(who,a.id,{fullName:'Full '+who,sha256:a.sha256,agree:true})};
const signed=async()=>{const tid=await home();await agr.write('landlord',tid,defaults);await sign('tenant',tid);await sign('landlord',tid);return tid};
const refused=(f:()=>Promise<unknown>,...status:number[])=>assert.rejects(f,(e:any)=>status.includes(e.status)||status.includes(422)&&e.name==='ZodError');
const pic=async()=>(await sharp({create:{width:40,height:40,channels:3,background:{r:++n%256,g:3,b:7}}}).png().toBuffer()).toString('base64');

test('stamp duty matches the worked example in LHDN’s guide, every band, the minimum and late penalties',()=>{
 assert.equal(stampDuty(140000,'2025-12-01','2027-11-30').duty,20400);assert.equal(stampDuty(150000,'2026-12-01','2028-11-30').duty,21600);
 assert.deepEqual(['2026-12-31','2027-01-01','2028-12-31','2029-01-01','2030-12-31','2031-01-01'].map(last=>stampDuty(150000,'2026-01-01',last).rate),[1,3,3,5,5,7]);
 assert.equal(stampDuty(10000,'2026-01-01','2026-12-31').duty,1000);assert.equal(stampDuty(150100,'2026-01-01','2026-12-31').blocks,73);
 assert.equal(stampBy('2026-01-01'),'2026-01-31');assert.deepEqual(['2026-01-31','2026-02-01','2026-04-30','2026-05-01'].map(d=>latePenalty(20400,'2026-01-01',d)),[0,5000,5000,10000]);assert.equal(latePenalty(100000,'2026-01-01','2026-02-01'),10000);
});
test('only the two people can read, only the landlord’s side writes, and both sign the same words',async()=>{
 const tid=await home();await refused(()=>agr.view('outsider',tid),404);await refused(()=>agr.write('tenant',tid,defaults),403);await refused(()=>agr.write('outsider',tid,defaults),404);await agr.write('landlord',tid,defaults);
 const a=await current(tid);assert.match(JSON.stringify(a.body),/RM 1,400\.00 each month, due on the 1st/);assert.match(JSON.stringify(a.body),/No deposit is agreed/);
 for(const f of [()=>agr.sign('outsider',a.id,{fullName:'Out Sider',sha256:a.sha256,agree:true}),()=>agr.askChange('outsider',a.id,{note:'Change it now'}),()=>agr.pdf('outsider',a.id,true)])await refused(f,404);
 await refused(()=>agr.sign('tenant',a.id,{fullName:'Full tenant',sha256:'0'.repeat(64),agree:true}),409);await refused(()=>agr.sign('tenant',a.id,{fullName:'Full tenant',sha256:a.sha256,agree:false}),422);
 assert.deepEqual(await sign('tenant',tid),{signed:false});assert.deepEqual(await sign('tenant',tid),{signed:false});assert.equal((await current(tid)).status,'offered');assert.deepEqual(await sign('landlord',tid),{signed:true});
 const done=await current(tid);assert.equal(done.signedOn,'2026-01-05');assert.equal(done.stampBy,'2026-02-04');assert.deepEqual(done.signatures.map((s:any)=>s.name),['Full tenant','Full landlord']);await refused(()=>agr.write('landlord',tid,{...defaults,pets:'yes'}),409);
});
test('a change makes a new version and drops the earlier signatures',async()=>{
 const tid=await home();await agr.write('landlord',tid,defaults);await sign('landlord',tid);const first=await current(tid);await agr.askChange('tenant',first.id,{note:'Please allow one cat.'});await refused(()=>sign('tenant',tid),409);
 assert.deepEqual(await agr.write('landlord',tid,{...defaults,pets:'yes'}),{version:2});const second=await current(tid);assert.equal(second.signatures.length,0);assert.match(JSON.stringify(second.body),/Pets: allowed/);
 await refused(()=>agr.sign('tenant',first.id,{fullName:'Full tenant',sha256:first.sha256,agree:true}),409);assert.deepEqual(await agr.write('landlord',tid,{...defaults,pets:'yes'}),{version:2});
});
test('IC numbers, unprintable letters and a missing owner are stopped before saving',async()=>{
 const tid=await home('property_manager');await refused(()=>agr.write('landlord',tid,defaults),422);await refused(()=>agr.write('landlord',tid,{...defaults,ownerName:'Owner Name',extra:'My IC is 900101-14-5678'}),422);await refused(()=>agr.write('landlord',tid,{...defaults,ownerName:'陈大文'}),422);
 await agr.write('landlord',tid,{...defaults,ownerName:'Owner Name'});assert.match(JSON.stringify((await current(tid)).body),/Owner Name, represented by Name landlord/);assert.ok(canPrint('Nor’ain – café'));
});
test('the PDF opens, carries both names and marks the preview',async()=>{
 const tid=await signed(),a=await current(tid),{bytes}=await agr.pdf('tenant',a.id,true);assert.equal(bytes.subarray(0,5).toString(),'%PDF-');const {PDFDocument}=await import('pdf-lib');assert.ok((await PDFDocument.load(bytes)).getPageCount()>=2);assert.notEqual((await agr.pdf('tenant',a.id,false)).bytes.length,bytes.length);
});
test('stamping in MyTax: the answers are prepared, IC and tax numbers are not asked for, and the certificate is compared',async()=>{
 const tid=await home();assert.deepEqual(await practice.view('tenant',tid),{side:'tenant',signed:false});await refused(()=>practice.view('outsider',tid),404);await refused(()=>practice.picture('outsider',tid),404);const image=await pic();
 await refused(()=>practice.record('tenant',tid,{reference:'L01D1213F4XJ001',stampedOn:'2026-01-05',imageBase64:image}),409);await agr.write('landlord',tid,defaults);await sign('tenant',tid);await sign('landlord',tid);
 const v=await practice.view('tenant',tid);assert.ok(v.signed);if(v.signed){assert.equal(v.estimate.total,20400);const form=JSON.stringify(v.form);assert.ok(!/\bIC\b|TIN/.test(form));for(const x of ['Full landlord','Full tenant','05/01/2026','31/12/2027','1400.00'])assert.ok(form.includes(x),x)}
 await refused(()=>practice.record('tenant',tid,{reference:'L01D1213F4XJ001',stampedOn:'2026-01-01',imageBase64:image}),422);const blurry=await practice.record('tenant',tid,{reference:'L01D1213F4XJ001',stampedOn:'2026-01-05',imageBase64:image});assert.equal(blurry.notes.length,2);
  // The reader sometimes sees one zero as both an O and a zero. A number that is really different still needs a look.
  {const a=await signed();words='Number LO01D1213F4XJ9O01 Duti RM 204.00';assert.equal((await practice.record('tenant',a,{reference:'L01D1213F4XJ901',stampedOn:'2026-01-05',imageBase64:image})).matches,true);const b=await signed();assert.equal((await practice.record('tenant',b,{reference:'L01D1213F4XJ801',stampedOn:'2026-01-05',imageBase64:image})).matches,false)}
 words='No. Adjudikasi: L01D1213F4XJ0O1 Duti RM 204.00';assert.deepEqual(await practice.record('tenant',tid,{reference:'L01D1213F4XJ001',stampedOn:'2026-01-05',imageBase64:image}),{matches:true,notes:[]});
 const other=await signed();await refused(()=>practice.record('tenant',other,{reference:'L01D1213F4XJ001',stampedOn:'2026-01-05',imageBase64:image}),409);
});
test('the practice agent goes from price to certificate, once, and works out a late penalty',async()=>{
 const tid=await signed();today='2026-02-10';assert.deepEqual(await practice.quote('tenant',tid,{copies:1}),{duty:20400,penalty:5000,copies:1000,fee:5000,total:31400});await refused(()=>practice.send(by.tenant,tid,{copies:0}),422);
 const both=await Promise.allSettled([practice.send(by.tenant,tid,{copies:1,agree:true}),practice.send(by.landlord,tid,{copies:0,agree:true})]);assert.ok(both.some(r=>r.status==='fulfilled'));assert.equal((await db.pg.query('SELECT 1 FROM stampings s JOIN agreements a ON a.id=s.agreement_id WHERE a.tenancy_id=$1',[tid])).rows.length,1);
 assert.equal((await practice.refresh('tenant',tid)).status,'awaiting_payment');await refused(()=>practice.practicePay('outsider',tid),404);await practice.practicePay('tenant',tid);await refused(()=>practice.record('tenant',tid,{reference:'L01D1213F4XJ777',stampedOn:'2026-02-10',imageBase64:'eA=='}),409,422);
 assert.equal((await practice.refresh('landlord',tid)).status,'stamped');assert.ok((await practice.picture('landlord',tid)).length>1000);await refused(()=>practice.send(by.tenant,tid,{copies:0,agree:true}),409);assert.match(practiceCertificate({reference:'X',signedOn:'Y',duty:1}),/Not issued by LHDN/);
});
test('without an agent the MyTax steps still work and nothing can be sent',async()=>{const tid=await signed(),v=await off.view('tenant',tid);assert.ok(v.signed&&v.agent===null);await refused(()=>off.quote('tenant',tid,{copies:0}),409);await refused(()=>off.send(by.tenant,tid,{copies:0,agree:true}),409);await refused(()=>off.practicePay('tenant',tid),404)});
test('the real agent gets one order per reference, a lost answer is retried safely, and strange links are dropped',async()=>{
 const calls:any[]=[];let fail=true,status='order_accepted';const order=(reference:string)=>({reference,status,charges:{stamp_duty:204,late_penalty:0,extra_copies:0,processing_fee:50,total:254},billing:{payment_url:'https://pay.example/1'},adjudication_no:status==='stamp_completed'?'L01':null,stamped_file_url:status==='stamp_completed'?'https://evil.example/x.pdf':null});
 const send:any=async(url:string,init:any)=>{const body=init.body&&JSON.parse(init.body);calls.push({url,auth:init.headers.Authorization,body});if(url.endsWith('/orders')&&fail)throw new Error('lost');if(url.endsWith('/quote'))return Response.json({items:[{ok:true,charges:order('x').charges}]});return Response.json(url.endsWith('/orders')?{results:[{ok:true,order:order(body.orders[0].reference)}],batch:{payment_url:'https://pay.example/2'}}:order(url.split('/').at(-1)!))};
 const live=new StampingService(db.pg,agr,new ESetemAgent('esk_test',send),false,clock,read),tid=await signed();assert.equal((await live.quote('tenant',tid,{copies:0})).total,25400);assert.equal(calls.length,1);assert.deepEqual([calls[0].body.monthly_rent,calls[0].body.tenancy_end,calls[0].auth],[1400,'2027-12-31','Bearer esk_test']);
 await refused(()=>live.send(by.tenant,tid,{copies:0,agree:true}),503);fail=false;assert.equal((await live.send(by.tenant,tid,{copies:0,agree:true})).status,'awaiting_payment');const refs=calls.filter(c=>c.url.endsWith('/orders')).map(c=>c.body.orders[0].reference);assert.equal(refs.length,2);assert.equal(refs[0],refs[1]);
 let v=await live.view('tenant',tid);assert.ok(v.signed&&v.stamping?.payment_url==='https://pay.example/2');status='stamp_completed';await live.fromAgent('RT-not-an-id');await live.fromAgent(refs[0]);v=await live.view('tenant',tid);assert.ok(v.signed&&v.stamping?.status==='stamped'&&v.stamping.reference==='L01'&&v.stamping.certificate_url===null);
 status='processing';await live.fromAgent(refs[0]);v=await live.view('tenant',tid);assert.ok(v.signed&&v.stamping?.status==='stamped');
});
test('agent settings must be complete, and only signed recent messages are read',()=>{
 assert.equal(loadStampConfig({ESETEM_API_KEY:'esk_x'} as any),null);assert.throws(()=>loadStampConfig({STAMPING_APPROVED:'1',ESETEM_API_KEY:'esk_x'} as any),/ESETEM_WEBHOOK_SECRET/);assert.throws(()=>loadStampConfig({STAMPING_APPROVED:'1',ESETEM_API_KEY:'x',ESETEM_WEBHOOK_SECRET:'s'} as any),/esk_/);
 const raw=Buffer.from('{"data":{"order":{"reference":"RT-1"}}}'),now=1_800_000_000_000,head=(ts:number,secret='s')=>({'x-esetem-timestamp':String(ts),'x-esetem-signature':'sha256='+createHmac('sha256',secret).update(ts+'.'+raw).digest('hex')});
 assert.equal(readStampWebhook(raw,head(now/1000),'s',now),'RT-1');for(const h of [head(now/1000,'wrong'),head(now/1000-301),{}])assert.throws(()=>readStampWebhook(raw,h,'s',now),(e:any)=>e.status===401);
});
test('the steps and reminders follow the agreement from writing to stamping',async()=>{
 const j=new JourneyService(db.pg,clock),tid=await home(),step=async(name:string)=>(await j.view('tenant',tid)).steps.find(s=>s.name===name)!,news=async(who:string)=>(await j.notices(who)).filter(s=>s.tenancyId===tid&&s.page==='Agreements').map(s=>s.title);
 assert.equal((await step('Agreement signed')).state,'now');assert.deepEqual(await news('tenant'),[]);await agr.write('landlord',tid,defaults);assert.deepEqual(await news('tenant'),['Read and sign the agreement']);await agr.askChange('tenant',(await current(tid)).id,{note:'Please allow a cat'});assert.deepEqual(await news('tenant'),[]);assert.deepEqual(await news('landlord'),['Answer the change your tenant asked for']);
 await agr.write('landlord',tid,{...defaults,pets:'yes'});await sign('tenant',tid);await sign('landlord',tid);assert.deepEqual(await news('tenant'),['Stamp the agreement']);assert.deepEqual(await news('landlord'),[]);assert.equal((await step('Agreement stamped')).state,'now');
 await practice.send(by.tenant,tid,{copies:0,agree:true});assert.deepEqual(await news('tenant'),['Pay for the stamping']);await practice.practicePay('tenant',tid);await practice.refresh('tenant',tid);assert.deepEqual(await news('tenant'),[]);assert.equal((await step('Agreement stamped')).state,'done');assert.equal(addDays('2026-01-05',30),'2026-02-04');
});
