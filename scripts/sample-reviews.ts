// Adds clearly fictional completed tenancies and reviews. Run it by hand only: npm run sample:reviews
// It creates new records and never changes existing ones. Stop the preview first when using the local database.
import {randomUUID} from 'node:crypto';
import {openDatabase,openPostgres} from '../server/db';
import {malaysiaToday} from '../server/dates';
import {RentalService} from '../server/domain';
import {accountKey,loadIdentityConfig} from '../server/identity-config';
import {linkTestPeople} from '../server/identity-accounts';
import {topics} from '../server/review-questions';
import {ReviewService} from '../server/reviews';
if(process.env.NODE_ENV==='production')throw new Error('Sample reviews are for the local preview only.');
const base='http://localhost:5199';
if(!process.env.DATABASE_URL&&await fetch(base+'/api/v1/health').then(r=>r.ok,()=>false)){console.error('Stop the preview first, then run this again. The local database can be opened by one program at a time.');process.exit(1)}
const db=process.env.DATABASE_URL?await openPostgres(process.env.DATABASE_URL):await openDatabase('.local/postgres'),pg=db.pg,config=loadIdentityConfig(process.env,base,'x'.repeat(64));
try{
 if((await pg.query("SELECT 1 FROM properties WHERE label LIKE 'Sample review %' OR label='Taman Miharja Apartment A-4-1' LIMIT 1")).rows.length)console.log('Sample reviews were already added. Nothing changed.');
 else{
  await linkTestPeople(pg,config);
  const person=async(email:string)=>(await pg.query('SELECT id,email FROM auth_user WHERE email=$1',[email])).rows[0];
  const aina=await person('manager@example.invalid'),daniel={...await person('tenant@example.invalid'),emailVerified:true},officer=await person('reviewer@example.invalid');
  // An appeal needs a different moderator, so this adds a second fictional one.
  const second=randomUUID(),subject='test-second-reviewer';await pg.transaction(async tx=>{
   await tx.query("INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,'Second Reviewer','second-reviewer@example.invalid',true,now(),now())",[second]);await tx.query("INSERT INTO test_identity_people(subject,name,note) VALUES($1,'Second Reviewer','Decides appeals')",[subject]);
   await tx.query('INSERT INTO auth_account(id,account_id,provider_id,user_id,created_at,updated_at) VALUES($1,$2,$3,$4,now(),now())',[randomUUID(),accountKey(config,subject),config.providerId,second]);await tx.query('INSERT INTO reviewer_grants(user_id) VALUES($1)',[second]);
  });
  const service=new RentalService(pg,base),reviews=new ReviewService(pg),ago=(days:number)=>new Date(Date.now()-days*864e5);
  const fill=(about:keyof typeof topics,n:number)=>Object.fromEntries(topics[about].map(([key],i)=>[key,i===2?Math.max(1,n-1):n]));
  const byTenant=(comment:string,n=4)=>({person:{answers:fill('landlord',n),rentAgain:n>3?'yes':'no',comment},property:{answers:fill('property',n),comment:''}}),byLandlord=(comment:string,n=4)=>({person:{answers:fill('tenant',n),rentAgain:'yes',comment}});
  async function completed(name:string){
   const p=await service.createProperty(aina.id,{label:`Taman Miharja Apartment ${name}`,address:'Taman Miharja Apartment, Kuala Lumpur',kind:'Apartment',role:'owner'}),t=await service.createTenancy(aina.id,{propertyId:p.id,startDate:malaysiaToday(ago(400)),endDate:malaysiaToday(ago(35)),rent:1700}),i=await service.invite(aina.id,t.id,{email:daniel.email});
   await service.respond(daniel,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});await pg.query("UPDATE tenancies SET status='completed',closed_at=$2 WHERE id=$1",[t.id,ago(1)]);return t.id as string;
  }
  const review=async(tid:string)=>(await pg.query("SELECT id FROM reviews WHERE tenancy_id=$1 AND about='landlord'",[tid])).rows[0].id,open=async(tid:string)=>(await pg.query("SELECT c.id FROM review_cases c JOIN reviews r ON r.id=c.review_id WHERE r.tenancy_id=$1 AND c.status='open'",[tid])).rows[0].id;
  const a=await completed('A-4-1');await reviews.submit(daniel.id,a,byTenant('Repairs were done within a week each time.',5));await reviews.submit(aina.id,a,byLandlord('Kept the home tidy and answered quickly.',5));await reviews.reply(aina.id,await review(a),{body:'Thank you, Daniel. The door is always open.'});
  const b=await completed('A-5-2');await reviews.submit(daniel.id,b,byTenant('The agreement was clear, but the lift was often out of order.',3));await pg.query('UPDATE tenancies SET closed_at=$2 WHERE id=$1',[b,ago(20)]);await reviews.settle();
  const c=await completed('A-6-3');await reviews.submit(aina.id,c,byLandlord('I think he stole a spare key.',2));
  const d=await completed('A-7-4');await reviews.submit(daniel.id,d,byTenant('She refused to talk to my children.',2));const held=await open(d);await reviews.decide(officer.id,held,{outcome:'refuse',reason:'It talks about family matters rather than the tenancy.'});await reviews.appeal(daniel.id,held,{reason:'It describes how messages were handled during the tenancy.'});
  await completed('A-8-5');
  console.log('Added five fictional completed tenancies between Aina and Daniel, with reviews, a reply, a held review and an appeal.');
 }
}finally{await pg.close()}
