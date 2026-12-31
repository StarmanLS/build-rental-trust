import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/db';
import {RentalService} from '../server/domain';
import {myData} from '../server/my-data';
import {PassportService} from '../server/passport';
import {areaOf,stayLength} from '../server/passport-rules';
import {topics} from '../server/review-questions';
import {ReviewService} from '../server/reviews';
import {newPerson,startTestApp} from './helpers/mock-sign-in';
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,pass:PassportService,now=new Date(),n=0;
const who=(id:string)=>({id,email:`${id}@example.invalid`,emailVerified:true}),T=who('tenant'),NEW=who('fresh');
const all=['identity','history','handover','reviews'],share=(o={})=>pass.share(T,{recipient:'Puan Lim',purpose:'Renting the unit at Example Heights',sections:all,days:14,...o} as any);
const token=(link:string|null)=>new URL(link!).hash.slice(1),no=(f:()=>Promise<unknown>,status:number,words?:RegExp)=>assert.rejects(f,(e:any)=>(e.status===status||status===422&&e.name==='ZodError')&&(!words||words.test(e.message)));
async function tenancy(address:string,start:string,end:string,done=true){
 const p=await svc.createProperty('landlord',{label:`Secret Tower B-0${++n}`,address,kind:'Condominium',role:'owner'}),t=await svc.createTenancy('landlord',{propertyId:p.id,startDate:start,endDate:end,rent:4321}),i=await svc.invite('landlord',t.id,{email:T.email});if(!done)return t.id as string;
 await svc.respond(T as any,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});await db.pg.query("UPDATE tenancies SET status='completed',closed_at=now() WHERE id=$1",[t.id]);return t.id as string;
}
const five=(k:keyof typeof topics,v=5)=>Object.fromEntries(topics[k].map(([q])=>[q,v]));
before(async()=>{db=await openDatabase();svc=new RentalService(db.pg,'http://localhost:5199');pass=new PassportService(db.pg,'http://localhost:5199',undefined,()=>now);
 for(const [id,name] of [['tenant','Daniel Wong'],['landlord','Aina Rahmansurname'],['reader','Reader Person'],['other','Other Person'],['fresh','New Tenant']])await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[id,name,`${id}@example.invalid`]);
 const a=await tenancy('Unit 4, 12 Jalan Rahsia, 47800 Petaling Jaya, Selangor','2024-01-01','2025-03-31'),reviews=new ReviewService(db.pg);
 await reviews.submit('landlord',a,{person:{answers:five('tenant'),rentAgain:'yes',comment:'Paid on time and kept Secret Tower B-01 clean.'}});await reviews.submit('tenant',a,{person:{answers:five('landlord'),rentAgain:'yes',comment:''},property:{answers:five('property'),comment:''}});
 await reviews.reply('tenant',(await reviews.mine('tenant')).aboutMe[0].id,{body:'Thank you Aina Rahmansurname.'});
 await db.pg.query("INSERT INTO tenancy_disputes(id,tenancy_id,opened_by,reason) VALUES(gen_random_uuid(),$1,'landlord','Hidden dispute words')",[a]);
});
beforeEach(()=>{now=new Date()});after(()=>db.pg.close());
test('only known towns leave an address, and a stay is told in years and months',()=>{
 assert.equal(areaOf('Unit 4, 12 Jalan Rahsia, 47800 Petaling Jaya, Selangor'),'Petaling Jaya, Selangor');assert.equal(areaOf('12 Jalan Ipoh Lama'),'Area not recorded');assert.equal(stayLength('2024-01-01','2025-03-31'),'1 year 3 months');assert.equal(stayLength('2024-01-10','2024-01-20'),'Less than a month');assert.equal(stayLength('2024-02-15','2025-02-14'),'1 year');
});
test('the preview is exactly what the reader sees, and private details never appear',async()=>{
 const s=await share(),seen:any=await pass.open('reader',s.id,{token:token(s.link),accept:true}),preview=await pass.preview('tenant',{sections:all});assert.deepEqual(seen.sections,preview.sections);
 const text=JSON.stringify(seen);for(const secret of ['Rahsia','Secret Tower','4321','432100','Rahmansurname','47800','dispute','Dispute'])assert.ok(!text.includes(secret),secret);
 assert.deepEqual(seen.sections.history,[{area:'Petaling Jaya, Selangor',kind:'Condominium',length:'1 year 3 months',label:'Confirmed by both people'}]);assert.equal(seen.sections.identity.label,'Test sign-in');assert.equal(seen.sections.reviews.reviews[0].reply.body,'Thank you the landlord.');assert.ok(!/payment|rent_minor|deposit/i.test(Object.keys(seen.sections).join()));
});
test('a section left out is absent from the answer, and at least one is needed',async()=>{
 const s=await share({sections:['history']}),seen:any=await pass.open('reader',s.id,{token:token(s.link),accept:true});assert.deepEqual(Object.keys(seen.sections),['history']);assert.ok(!JSON.stringify(seen).includes('Daniel'));await no(()=>share({sections:[]}),422);await no(()=>share({sections:['payments']}),422);await no(()=>share({days:60}),422);
});
test('nothing is shown before acceptance, and the first account to accept is the only viewer',async()=>{
 const s=await share(),t=token(s.link),first:any=await pass.open('other',s.id,{token:t});assert.equal(first.needsAcceptance,true);assert.equal(first.sections,undefined);assert.equal((await pass.mine(T)).shares.find(x=>x.id===s.id)!.views.length,0);
 await pass.open('reader',s.id,{token:t,accept:true});await no(()=>pass.open('other',s.id,{token:t,accept:true}),404);await no(()=>pass.open('other',s.id,{}),404);await pass.open('reader',s.id,{});
 const mine=(await pass.mine(T)).shares.find(x=>x.id===s.id)!;assert.equal(mine.viewer,'Reader Person');assert.equal(mine.views.length,2);await no(()=>pass.open('tenant',s.id,{token:t}),404);const own=await share();await no(()=>pass.open('tenant',own.id,{token:token(own.link),accept:true}),409,/your own/);await no(()=>pass.open('reader',own.id,{token:'0'.repeat(64),accept:true}),404);
});
test('stopping and expiry work at once, and nobody else can stop a share',async()=>{
 const s=await share({days:7}),t=token(s.link);await pass.open('reader',s.id,{token:t,accept:true});assert.deepEqual(await pass.live('reader',s.id),{live:true});await no(()=>pass.stop('reader',s.id),404);await pass.stop('tenant',s.id);await no(()=>pass.open('reader',s.id,{}),404);await no(()=>pass.live('reader',s.id),404);
 const e=await share({days:7});await pass.open('reader',e.id,{token:token(e.link),accept:true});now=new Date(Date.now()+7*864e5+1000);await no(()=>pass.open('reader',e.id,{}),404);assert.equal((await pass.mine(T)).shares.find(x=>x.id===e.id)!.state,'ended');
});
test('only a hash of the link is stored, and the consent record cannot be rewritten',async()=>{
 const s=await share(),t=token(s.link),row=(await db.pg.query('SELECT * FROM passport_shares WHERE id=$1',[s.id])).rows[0];assert.ok(!JSON.stringify(row).includes(t));assert.ok(!JSON.stringify((await db.pg.query('SELECT * FROM events')).rows).includes(t));assert.ok(!JSON.stringify(await pass.mine(T)).includes(t));assert.ok(!new URL(s.link!).search.includes(t));
 await assert.rejects(()=>db.pg.query("UPDATE passport_shares SET sections='[\"identity\"]' WHERE id=$1",[s.id]),/cannot change/);await assert.rejects(()=>db.pg.query("UPDATE passport_shares SET expires_at=now()+interval '1 year' WHERE id=$1",[s.id]),/cannot change/);await assert.rejects(()=>db.pg.query('DELETE FROM passport_views'),/cannot change/);
});
test('a landlord can ask an invited tenant once, and declining looks the same as silence',async()=>{
 const tid=await tenancy('Setapak, Kuala Lumpur','2030-01-01','2030-12-31',false),state=async()=>(await pass.received('landlord')).invited.find(i=>i.tenancyId===tid)!;await no(()=>pass.ask('other',tid),404);await pass.ask('landlord',tid);const silent=await state();
 const q=(await pass.mine(T)).requests.find(r=>r.id)!;assert.equal((await pass.notices(T)).length,1);await no(()=>pass.decline(who('other'),q.id),404);await pass.decline(T,q.id);assert.deepEqual(await state(),silent);await pass.ask('landlord',tid);assert.equal((await pass.mine(T)).requests.length,0);await no(()=>share({requestId:q.id}),409);
});
test('answering a request shares with that landlord only, without a link',async()=>{
 const tid=await tenancy('Ipoh, Perak','2031-01-01','2031-12-31',false);await pass.ask('landlord',tid);const q=(await pass.mine(T)).requests[0],s=await share({requestId:q.id,sections:['history']});assert.equal(s.link,null);await no(()=>pass.open('other',s.id,{accept:true}),404);
 const got=await pass.received('landlord');assert.equal(got.shares.find(x=>x.id===s.id)!.tenant,'Daniel Wong');assert.equal(got.invited.find(i=>i.tenancyId===tid)!.shared,true);assert.equal(((await pass.open('landlord',s.id,{})) as any).needsAcceptance,true);assert.ok(((await pass.open('landlord',s.id,{accept:true})) as any).sections.history);await pass.stop('tenant',s.id);assert.equal((await pass.received('landlord')).invited.find(i=>i.tenancyId===tid)!.shared,false);
});
test('a tenant with no history gets a true and empty record',async()=>{const m=await pass.mine(NEW);assert.deepEqual(m.record.history,[]);assert.deepEqual(m.record.handover,{moveIn:0,moveOut:0});assert.equal((m.record.reviews as any).summary.count,0)});
test('the data copy holds my own records, not another person’s words, and cannot run code',async()=>{
 await db.pg.query("UPDATE auth_user SET name='<script>x</script>' WHERE id='fresh'");assert.ok(!(await myData(db.pg,'fresh')).includes('<script>'));const f=await myData(db.pg,'tenant');for(const mine of ['Daniel Wong','12 Jalan Rahsia','RM 4,321.00','Puan Lim','Reader Person'])assert.ok(f.includes(mine),mine);const o=await myData(db.pg,'other');assert.ok(!o.includes('Rahsia')&&!o.includes('Daniel'));
});
test('HTTP: two people at one address do not use up each other’s requests, and one person is still limited',async()=>{
 const app=await startTestApp();try{const get=(cookie:string,path='/api/v1/dashboard')=>fetch(app.network+path,{headers:{host:new URL(app.base).host,cookie}}).then(async r=>{await r.arrayBuffer();return r.status}),many=async(n:number,f:()=>Promise<number>)=>{const out:number[]=[];while(out.length<n)out.push(...await Promise.all(Array.from({length:Math.min(20,n-out.length)},f)));return out};
  const a=(await newPerson(app,'Office One','office-one@example.invalid')).cookieHeader,b=(await newPerson(app,'Office Two','office-two@example.invalid')).cookieHeader;const mine=await many(130,()=>get(a));assert.ok(mine.includes(200)&&mine.includes(429));assert.equal(await get(a),429);assert.equal(await get(b),200);
  const guests=await many(130,()=>get(''));assert.ok(guests.includes(401)&&guests.includes(429));
 }finally{await app.close()}
});
test('HTTP: signed-out people are refused, and pages are kept out of search engines',async()=>{
 const app=await startTestApp();try{const call=(path:string,cookie='',body?:unknown):Promise<Response>=>fetch(app.network+path,{method:body?'POST':'GET',headers:{host:new URL(app.base).host,origin:app.base,cookie,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const a=(await newPerson(app,'Pass One','pass-one@example.invalid')).cookieHeader,b=(await newPerson(app,'Pass Two','pass-two@example.invalid')).cookieHeader;for(const p of ['/api/v1/passport','/api/v1/my-data','/api/v1/passport/received'])assert.equal((await call(p)).status,401);
  const s:any=await (await call('/api/v1/passport/shares',a,{recipient:'Someone',purpose:'A rental decision',sections:['identity'],days:14})).json(),open=(cookie:string,body:unknown)=>call(`/api/v1/passport-shares/${s.id}/open`,cookie,body);assert.equal((await open('',{token:token(s.link),accept:true})).status,401);const seen:Response=await open(b,{token:token(s.link),accept:true});assert.equal(seen.status,200);assert.match(seen.headers.get('x-robots-tag')||'',/noindex/);assert.equal(seen.headers.get('cache-control'),'no-store');
  assert.equal((await call(`/api/v1/passport-shares/${s.id}/stop`,b,{})).status,404);assert.equal((await call(`/api/v1/passport-shares/${s.id}/stop`,a,{})).status,200);assert.equal((await call(`/api/v1/passport-shares/${s.id}/live`,b)).status,404);assert.match((await call('/api/v1/my-data',a)).headers.get('content-disposition')||'',/attachment/);
 }finally{await app.close()}
});
