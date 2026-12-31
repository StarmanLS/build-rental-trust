import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {openDatabase} from '../server/db';
import {RentalService} from '../server/domain';
import {ExportService} from '../server/exports';
import {JourneyService} from '../server/journey';
import {JudgeService} from '../server/judge';
import {RenewalService} from '../server/renewals';
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,tid:string,today='2027-02-10';const at=()=>today,files=()=>new ExportService(db.pg,at),notices=async(id:string)=>(await new JourneyService(db.pg,at).notices(id)).filter(s=>s.title.startsWith('Renew'));
const T={id:'tenant',email:'tenant@example.invalid',emailVerified:true};
before(async()=>{db=await openDatabase();svc=new RentalService(db.pg,'http://localhost:5199');for(const [id,name] of [['tenant','Daniel'],['landlord','Aina'],['other','Other']])await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[id,name,`${id}@example.invalid`]);
 const p=await svc.createProperty('landlord',{label:'Garden, Block B; 3-5',address:'1 Jalan Contoh, Ipoh',kind:'Apartment',role:'owner'});tid=(await svc.createTenancy('landlord',{propertyId:p.id,startDate:'2027-01-01',endDate:'2027-12-31',rent:1500})).id;const i=await svc.invite('landlord',tid,{email:T.email});await svc.respond(T as any,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});
 await db.pg.query("INSERT INTO payment_slips(id,tenancy_id,uploader_id,source,sha256,image_base64,amount_minor,paid_on,reference,status,reasons,read_by) VALUES(gen_random_uuid(),$1,'tenant','app',repeat('a',64),'AAAA',150000,'2027-01-01','REF1','received','[]','this computer')",[tid]).catch(async()=>{const c=(await db.pg.query("SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conrelid='payment_slips'::regclass")).rows;throw new Error(JSON.stringify(c))})});
after(()=>db.pg.close());
test('each copy is for the two people of the tenancy only',async()=>{for(const f of [()=>files().rent('other',tid,true),()=>files().messages('other',tid),()=>files().calendar('other',tid)])await assert.rejects(f,(e:any)=>e.status===404);for(const who of ['tenant','landlord'])assert.equal((await PDFDocument.load(await files().rent(who,tid,true))).getTitle(),'Rent record')});
test('messages keep every language, their order and names, and cannot run code',async()=>{
 const j=new JudgeService(db.pg,at);await j.say('tenant',tid,{body:'Hello 你好 👋 <script>alert(1)</script>'});await j.say('landlord',tid,{body:'Selamat pagi'});const f=await files().messages('landlord',tid);assert.ok(f.includes('你好 👋 &lt;script&gt;')&&!f.includes('<script>'));assert.ok(f.indexOf('Daniel')<f.indexOf('Selamat pagi'));assert.match(f,/2 messages/);
});
test('the calendar has unpaid rent days from today and the last day, in the standard form',async()=>{
 const c=await files().calendar('tenant',tid),lines=c.split('\r\n');assert.ok(lines.every(l=>Buffer.byteLength(l)<=75));const flat=c.replace(/\r\n /g,'');assert.equal(flat.match(/SUMMARY:Rent due/g)?.length,10);assert.ok(!flat.includes('DATE:20270101')&&flat.includes('DTSTART;VALUE=DATE:20270301'));assert.ok(flat.includes('Last day of the tenancy (Garden\\, Block B\\; 3-5)'));
});
test('both people are reminded 90 days before the end, until an offer is made',async()=>{
 today='2027-10-01';assert.equal((await notices('tenant')).length,0);today='2027-10-02';for(const id of ['tenant','landlord'])assert.deepEqual((await notices(id)).map(n=>[n.page,n.due]),[['Agreements','2027-12-31']]);assert.equal((await notices('other')).length,0);
 const r=new RenewalService(db.pg,at);await r.propose('landlord',tid,{endDate:'2028-12-31',rent:1500,note:''});assert.equal((await notices('landlord')).length,0);const id=(await r.view('tenant',tid)).pending!.id;await r.respond('tenant',id,{decision:'decline'});assert.equal((await notices('tenant')).length,1);
});
