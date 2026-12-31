// Opt-in check against a dedicated PostgreSQL test database. No default database is used.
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
 await db.pg.close();db=undefined;
 db=await openPostgres(scoped.toString());assert.equal((await db.pg.query('SELECT * FROM tenancies')).rows.length,31);
 console.log('Standard PostgreSQL migrations, dual roles, invitation acceptance, simultaneous email confirmation, simultaneous tenancy acceptance, competing requests, simultaneous reviews and reconnection passed.');
}finally{
 if(db)await db.pg.close();
 // Only the randomized schema created above is removed; never the supplied database or pre-existing schemas.
 await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);await admin.end();
}
