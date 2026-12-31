// Opt-in check against a dedicated PostgreSQL test database. No default database is used.
import sharp from 'sharp';
import {AgreementService} from '../server/agreements';
import {defaults} from '../server/agreement-text';
import {StampingService} from '../server/stamping';
import {HandoverService} from '../server/handover';
import {HomeRecordService} from '../server/home-record';
import {RepairService} from '../server/repairs';
import {PassportService} from '../server/passport';
import {RenewalService} from '../server/renewals';
import {PaymentService} from '../server/payments';
import {JudgeService} from '../server/judge';
import {DepositService} from '../server/deposits';
import {Pool} from 'pg';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {openPostgres} from '../server/db';
import {DomainError,RentalService} from '../server/domain';
import {LifecycleService} from '../server/lifecycle';
import {ReviewService} from '../server/reviews';
import {topics} from '../server/review-questions';
import {ContactEmailService} from '../server/identity-accounts';
const url=process.env.RENTAL_TEST_DATABASE_URL;
if(!url)throw new Error('Set RENTAL_TEST_DATABASE_URL to a dedicated test database. No connection attempted.');
const schema='rental_test_'+randomBytes(8).toString('hex');
const admin=new Pool({connectionString:url});let db:Awaited<ReturnType<typeof openPostgres>>|undefined;
try{
 await admin.query(`CREATE SCHEMA ${schema}`);
 const scoped=new URL(url);scoped.searchParams.set('options',`-c search_path=${schema}`);
 db=await openPostgres(scoped.toString());const s=new RentalService(db.pg,'http://localhost:5199');
 await db.pg.query("INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES('m','Test Manager','pg-manager@example.invalid',true,now(),now()),('t','Test Tenant','pg-tenant@example.invalid',true,now(),now())");
 await s.selectRole('m',{role:'landlord'});await s.selectRole('m',{role:'tenant'});
 const p=await s.createProperty('m',{label:'Postgres Test',address:'Synthetic only',kind:'Apartment',role:'owner'});
 const t=await s.createTenancy('m',{propertyId:p.id,startDate:'2027-01-01',endDate:'2027-12-31',rent:2000});
 const i=await s.invite('m',t.id,{email:'pg-tenant@example.invalid'});
 const link=(await db.pg.query('SELECT link FROM mail LIMIT 1')).rows[0].link;
 await s.respond({id:'t',email:'pg-tenant@example.invalid',emailVerified:true},i.id,{token:new URL(link).hash.slice(1),decision:'accept'});
 assert.equal((await s.dashboard({id:'m',email:'pg-manager@example.invalid'})).roles.length,2);
 assert.equal((await s.dashboard({id:'t',email:'pg-tenant@example.invalid'})).tenancies[0].status,'mutually_confirmed');
 // Two people confirm the same contact email at the same moment: exactly one succeeds.
 const contact=new ContactEmailService(db.pg,'http://localhost:5199');
 for(let round=0;round<10;round++){
  const email=`race-${round}@example.invalid`,people=[`a${round}`,`b${round}`],links:{id:string|null,token:string}[]=[];
  for(const id of people){
   await db.pg.query('INSERT INTO auth_user(id,name,email,created_at,updated_at) VALUES($1,$1,$2,now(),now())',[id,id+'@contact-pending.invalid']);
   await contact.request({id,emailVerified:false},{email});
   const u=new URL((await db.pg.query('SELECT link FROM mail WHERE recipient=$1 ORDER BY created_at DESC LIMIT 1',[email])).rows[0].link);links.push({id:u.searchParams.get('confirm-email'),token:u.hash.slice(1)});
  }
  const results=await Promise.allSettled(people.map((id,i)=>contact.confirm({id},links[i])));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const lost=results.find(r=>r.status==='rejected') as PromiseRejectedResult;assert.ok(lost.reason instanceof DomainError&&lost.reason.status===409,String(lost.reason));
 }
 // Two tenants accept overlapping tenancies on one property at the same moment: exactly one is confirmed.
 const life=new LifecycleService(db.pg,()=>'2027-06-01');
 for(const id of ['x','y'])await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$1,$2,true,now(),now())',[id,`pg-${id}@example.invalid`]);
 for(let round=0;round<15;round++){
  const home=await s.createProperty('m',{label:`Race home ${round}`,address:`${round} Jalan Serentak`,kind:'Apartment',role:'owner'}),tries=[];
  for(const id of ['x','y']){const d=await s.createTenancy('m',{propertyId:home.id,startDate:'2027-01-01',endDate:'2027-12-31',rent:2000}),v=await s.invite('m',d.id,{email:`pg-${id}@example.invalid`});tries.push({id,tid:d.id,iid:v.id,token:new URL(v.link).hash.slice(1)})}
  const results=await Promise.allSettled(tries.map(x=>s.respond({id:x.id,email:`pg-${x.id}@example.invalid`,emailVerified:true},x.iid,{token:x.token,decision:'accept'})));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1,`round ${round}: exactly one acceptance`);
  const lost=results.find(r=>r.status==='rejected') as PromiseRejectedResult;assert.ok(lost.reason instanceof DomainError&&lost.reason.status===409,String(lost.reason));
  assert.equal((await db.pg.query("SELECT 1 FROM tenancies WHERE property_id=$1 AND status='mutually_confirmed'",[home.id])).rows.length,1);
  // Both people ask at once, and an answer races a withdrawal: one request, one outcome.
  const won=tries[results.findIndex(r=>r.status==='fulfilled')],ask={kind:'end_early',endDate:'2027-07-31',reason:'Both ask at once'};
  const asked=await Promise.allSettled([life.propose('m',won.tid,ask),life.propose(won.id,won.tid,ask)]);assert.equal(asked.filter(r=>r.status==='fulfilled').length,1);assert.ok((asked.find(r=>r.status==='rejected') as PromiseRejectedResult).reason instanceof DomainError);
  const byManager=asked[0].status==='fulfilled',pid=(asked.find(r=>r.status==='fulfilled') as PromiseFulfilledResult<{id:string}>).value.id;
  const ended=await Promise.allSettled([life.withdraw(byManager?'m':won.id,pid),life.respond(byManager?won.id:'m',pid,{decision:'accept'})]);assert.equal(ended.filter(r=>r.status==='fulfilled').length,1);
 }
 // Both people save their review at the same moment: both are published, once, and never before the other exists.
 const reviews=new ReviewService(db.pg,()=>'2027-06-02'),fill=(a:keyof typeof topics)=>Object.fromEntries(topics[a].map(([key])=>[key,4]));
 const done=(await db.pg.query("SELECT t.id,p.user_id tenant FROM tenancies t JOIN participants p ON p.tenancy_id=t.id JOIN properties h ON h.id=t.property_id WHERE h.label LIKE 'Race home%'")).rows;assert.equal(done.length,15);
 for(const t of done){
  await db.pg.query("UPDATE tenancies SET status='completed',closed_at='2027-06-01T04:00:00Z' WHERE id=$1",[t.id]);
  await Promise.all([reviews.submit(t.tenant,t.id,{person:{answers:fill('landlord'),rentAgain:'yes'},property:{answers:fill('property')}}),reviews.submit('m',t.id,{person:{answers:fill('tenant'),rentAgain:'yes'}})]);
  assert.equal((await db.pg.query("SELECT 1 FROM reviews WHERE tenancy_id=$1 AND status='published'",[t.id])).rows.length,3);assert.equal((await db.pg.query("SELECT 1 FROM events WHERE tenancy_id=$1 AND action='Reviews published'",[t.id])).rows.length,1);
 }
 const target=(await reviews.mine('m')).aboutMe[0].id,replies=await Promise.allSettled([1,2].map(()=>reviews.reply('m',target,{body:'Thank you.'})));assert.equal(replies.filter(r=>r.status==='fulfilled').length,1);assert.ok((replies.find(r=>r.status==='rejected') as PromiseRejectedResult).reason instanceof DomainError);
 // Money: the same picture, bank reference, pay-in, acceptance and payout arriving together each count once.
 let today='2027-06-01',ref='';const clock=()=>today,read=async()=>({amount:200000,paidOn:'2027-01-02',reference:ref,text:'Recipient Owner Name',confidence:90,failed:false,by:'test'}),pay=new PaymentService(db.pg,clock,read),judge=new JudgeService(db.pg,clock,read),deposits=new DepositService(db.pg,judge,clock),agreements=new AgreementService(db.pg,clock),stamping=new StampingService(db.pg,agreements,null,true,clock),renewals=new RenewalService(db.pg,clock);
 const picture=async(shade:number)=>({imageBase64:(await sharp({create:{width:20,height:20,channels:3,background:{r:shade,g:9,b:9}}}).png().toBuffer()).toString('base64')}),kept=(r:PromiseSettledResult<unknown>[])=>r.filter(x=>x.status==='fulfilled').length;
 for(const [round,t] of done.slice(0,8).entries()){
  await db.pg.query("UPDATE tenancies SET status='mutually_confirmed',closed_at=NULL WHERE id=$1",[t.id]);await pay.saveAccount('m',t.id,{payeeName:'Owner Name'});ref=`RACE-${1000+round}`;
  assert.equal(kept(await Promise.allSettled([1,2,3].map(async()=>pay.submit(t.tenant,t.id,await picture(10))))),1);
  ref=`RACE-${2000+round}`;await Promise.all([20,30].map(async n=>pay.submit(t.tenant,t.id,await picture(n))));assert.equal((await db.pg.query("SELECT 1 FROM payment_slips WHERE reference=$1 AND status='matched'",[ref])).rows.length,1);
  await agreements.write('m',t.id,defaults);const a=(await agreements.view('m',t.id)).agreement!;await Promise.all(['m',t.tenant].map(id=>agreements.sign(id,a.id,{fullName:'Full Name',sha256:a.sha256,agree:true})));const both=(await agreements.view('m',t.id)).agreement!;assert.equal(both.status,'signed');assert.equal(both.signatures.length,2);
  await Promise.allSettled(['m',t.tenant].map(id=>stamping.send({id,email:'x@example.invalid'},t.id,{copies:0,agree:true})));assert.equal((await db.pg.query('SELECT 1 FROM stampings s JOIN agreements a ON a.id=s.agreement_id WHERE a.tenancy_id=$1',[t.id])).rows.length,1);
  await deposits.propose('m',t.id,{plan:'1+1'});await deposits.respond(t.tenant,t.id,{accept:true,plan:'1+1'});assert.equal(kept(await Promise.allSettled([1,2].map(()=>deposits.payIn(t.tenant,t.id)))),1);
  // Two shares make one version, and an acceptance racing a corrected version can lock only the newest one.
  const home=new HomeRecordService(db.pg,()=>today),hand=new HandoverService(db.pg),keysOnly=async()=>{for(const i of (await home.view('m',t.id)).draft!.items){if(i.kind==='keys')await home.change('m',(await home.view('m',t.id)).draft!.id,{do:'set',itemId:i.id,quantity:2});else await home.change('m',(await home.view('m',t.id)).draft!.id,{do:'remove',itemId:i.id})}return (await home.view('m',t.id)).draft!.id};
  assert.equal(kept(await Promise.allSettled([1,2].map(()=>home.start('m',t.id,{phase:'move_in',home:{type:'room',bedrooms:0,bathrooms:0,furnished:'none',balcony:false,yard:false}})))),1);const d1=await keysOnly();assert.equal(kept(await Promise.allSettled([1,2].map(()=>home.share('m',d1,{agree:true})))),1);
  const v1=(await home.view('m',t.id)).records[0].id;await home.start('m',t.id,{phase:'move_in',from:'correction'});const d2=(await home.view('m',t.id)).draft!.id;await Promise.allSettled([home.share('m',d2,{agree:true}),hand.accept(t.tenant,v1)]);const newest=(await home.view(t.tenant,t.id)).records.find(r=>r.newest)!;await Promise.all([1,2,3].map(()=>hand.accept(t.tenant,newest.id)));
  const locks=(await home.view('m',t.id)).records.filter(r=>r.lockedAt);assert.deepEqual([locks.length,locks[0].id,locks[0].intact],[1,newest.id,true]);
  // The same report sent twice makes one repair, and two people answering at once leave one clear state.
  const fix=new RepairService(db.pg,()=>'2027-01-10'),leak={kind:'water',area:'Kitchen',item:'Sink pipe',urgency:'soon',description:'Water drips under the sink.',photos:[(await picture(40)).imageBase64]},sent=await Promise.allSettled([1,2,3].map(()=>fix.report(t.tenant,t.id,leak)));assert.equal(kept(sent),1);const rid=(await fix.view('m',t.id)).repairs[0].id;
  await fix.act('m',rid,{do:'offer',visitOn:'2027-01-12',visitTime:'morning',payer:'landlord',cost:100,note:''});assert.equal(kept(await Promise.allSettled([fix.act(t.tenant,rid,{do:'agree'}),fix.act('m',rid,{do:'decline',note:'No longer possible'})])),1);
  // Two people opening one Passport link at once: only one becomes its reader.
  const passport=new PassportService(db.pg,'http://localhost:5199'),link=await passport.share({id:t.tenant,email:'x@example.invalid'},{recipient:'One reader',purpose:'A rental decision',sections:['history'],days:14}),secret=new URL(link.link!).hash.slice(1),others:{id:string}[]=(await db.pg.query('SELECT id FROM auth_user WHERE id<>$1 ORDER BY id LIMIT 3',[t.tenant])).rows;assert.equal(kept(await Promise.allSettled(others.map(o=>passport.open(o.id,link.id,{token:secret,accept:true})))),1);
  const offer=await renewals.view('m',t.id),r=await renewals.propose('m',t.id,{endDate:offer.suggestedEnd,rent:2100}),yes=await Promise.all([1,2,3].map(()=>renewals.respond(t.tenant,r.id,{decision:'accept'})));assert.equal(new Set(yes.map(x=>x.tenancyId)).size,1);
  await db.pg.query("UPDATE tenancies SET status='completed',closed_at='2027-06-01T04:00:00Z' WHERE id=$1",[t.id]);const c=await judge.open('m',t.id,{topic:'rent',item:'Unpaid rent',amount:500,statement:'Several months were not paid.'});await judge.answer(t.tenant,c.id,{answer:'disagree',text:'I believe it was paid.'});
  await Promise.all([judge.respond('m',c.id,{response:'accept'}),judge.respond(t.tenant,c.id,{response:'accept'})]);assert.equal((await db.pg.query('SELECT final_minor FROM judge_cases WHERE id=$1',[c.id])).rows[0].final_minor,50000);
  today='2027-06-09';await Promise.all([1,2,3,4].map(()=>deposits.settle(t.id)));const carried=(await deposits.view(t.tenant,yes[0].tenancyId!)).deposit!;assert.deepEqual([carried.status,carried.total,carried.entries.length],['held',350000,1]);today='2027-06-01';const out:any=(await db.pg.query("SELECT sum(amount_minor)::int n,count(*)::int c FROM deposit_entries e JOIN deposits d ON d.id=e.deposit_id WHERE d.tenancy_id=$1 AND kind IN ('moved_on','to_landlord')",[t.id])).rows[0];assert.deepEqual([out.n,out.c],[400000,2]);
 }
 await db.pg.close();db=undefined;
 db=await openPostgres(scoped.toString());assert.equal((await db.pg.query('SELECT * FROM tenancies')).rows.length,39);
 console.log('Standard PostgreSQL migrations, dual roles, invitation acceptance, simultaneous email confirmation, simultaneous tenancy acceptance, competing requests, simultaneous reviews, slips, deposits, case answers, signatures, stamping requests, renewals, deposit moves, home records, repairs and Passport links, and reconnection passed.');
}finally{
 if(db)await db.pg.close();
 // Only the randomized schema created above is removed; never the supplied database or pre-existing schemas.
 await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);await admin.end();
}
