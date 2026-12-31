import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/db';
import {RentalService} from '../server/domain';
import {HandoverService} from '../server/handover';
import {checkText} from '../server/review-text';
import {topics} from '../server/review-questions';
import {ReviewService} from '../server/reviews';
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,rev:ReviewService,today='2027-06-01';
const people=['landlord','tenant','second','third','fourth','outsider','mod','mod2'].map(id=>({id,email:`${id}@example.invalid`,emailVerified:true})),by=Object.fromEntries(people.map(p=>[p.id,p]));
before(async()=>{db=await openDatabase();svc=new RentalService(db.pg,'http://localhost:5199',undefined,()=>today);rev=new ReviewService(db.pg,()=>today);for(const u of people)await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[u.id,'Legal name of '+u.id,u.email]);await db.pg.query("INSERT INTO reviewer_grants(user_id) VALUES('mod'),('mod2'),('landlord')")});
beforeEach(()=>{today='2027-06-01'});after(()=>db.pg.close());
/** Completed late on 1 June in Malaysia, so 15 June is the last day. */
async function completed(tenant='tenant',status='completed',landlord='landlord'){
 const p=await svc.createProperty(landlord,{label:'Secret old home',address:'9 Jalan Rahsia, Kuala Lumpur',kind:'Apartment',role:'owner'}),t=await svc.createTenancy(landlord,{propertyId:p.id,startDate:'2026-01-01',endDate:'2027-05-31',rent:1500}),i=await svc.invite(landlord,t.id,{email:by[tenant].email});
 await svc.respond(by[tenant],i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});await db.pg.query("UPDATE tenancies SET status=$2,closed_at='2027-06-01T15:59:00Z' WHERE id=$1",[t.id,status]);return {tid:t.id,pid:p.id};
}
const fill=(about:keyof typeof topics,n:number|'na'=4)=>Object.fromEntries(topics[about].map(([k])=>[k,n]));
const fromTenant=(comment='',n:number|'na'=4,propertyComment='')=>({person:{answers:fill('landlord',n),rentAgain:'yes',comment},property:{answers:fill('property'),comment:propertyComment}});
const fromLandlord=(comment='',n:number|'na'=4)=>({person:{answers:fill('tenant',n),rentAgain:'yes',comment}});
const state=async(tid:string)=>(await db.pg.query('SELECT about,status FROM reviews WHERE tenancy_id=$1 ORDER BY about',[tid])).rows.map((r:any)=>r.about+':'+r.status).join(' ');
const about=async(who:string,tid:string)=>{const id=(await db.pg.query('SELECT id FROM reviews WHERE tenancy_id=$1',[tid])).rows.map((r:any)=>r.id);return (await rev.mine(who)).aboutMe.filter(r=>id.includes(r.id))};
const caseFor=async(tid:string)=>(await db.pg.query("SELECT c.id FROM review_cases c JOIN reviews r ON r.id=c.review_id WHERE r.tenancy_id=$1 AND c.status='open' ORDER BY c.created_at DESC",[tid])).rows[0]?.id;
const reason='Checked against the rules.';
async function both(tenant='tenant',tenantSays='',landlordSays=''){const x=await completed(tenant);await rev.submit(tenant,x.tid,fromTenant(tenantSays));await rev.submit('landlord',x.tid,fromLandlord(landlordSays));const ids=(await db.pg.query('SELECT id,about FROM reviews WHERE tenancy_id=$1',[x.tid])).rows;return {...x,ofLandlord:ids.find((r:any)=>r.about==='landlord').id,ofTenant:ids.find((r:any)=>r.about==='tenant').id,ofProperty:ids.find((r:any)=>r.about==='property').id}}

test('only the two people of a completed tenancy can review it',async()=>{
 const {tid}=await completed();for(const who of ['outsider','mod'])await assert.rejects(()=>rev.submit(who,tid,fromTenant()),/not available/);
 for(const status of ['mutually_confirmed','ending','cancelled']){const x=await completed('second',status);await assert.rejects(()=>rev.submit('second',x.tid,fromTenant()),/confirmed as complete/)}
 await assert.rejects(()=>rev.submit('tenant',tid,fromLandlord()));await assert.rejects(()=>rev.submit('landlord',tid,fromTenant()));
 const {answers,...rest}=fromLandlord().person;await assert.rejects(()=>rev.submit('landlord',tid,{person:{...rest,answers:{communication:6}}}));await assert.rejects(()=>rev.submit('landlord',tid,{person:{answers,rentAgain:'yes',comment:'x'.repeat(1001)}}),/1000/);
});
test('neither side can learn that the other has written, from any answer the server gives',async()=>{
 const {tid,pid}=await completed(),before=JSON.stringify([await rev.mine('landlord'),(await svc.dashboard(by.landlord as any)).events,await rev.notices('landlord')]);
 assert.deepEqual(await rev.submit('tenant',tid,fromTenant('The kitchen was bright and quiet.')),{saved:true});
 assert.equal(JSON.stringify([await rev.mine('landlord'),(await svc.dashboard(by.landlord as any)).events,await rev.notices('landlord')]),before);
 const second=await completed('second');await rev.submit('second',second.tid,fromTenant('The police came once.'));assert.ok(!(await rev.queue('landlord')).some((c:any)=>/police/.test(c.content)),'a moderator who is a party sees nothing');
 assert.deepEqual(await rev.submit('landlord',second.tid,fromLandlord()),{saved:true});assert.equal((await about('landlord',second.tid)).length,0);await assert.rejects(()=>rev.forListing(pid),/not available/);
 const hidden=(await db.pg.query("SELECT id FROM reviews WHERE tenancy_id=$1 AND about='landlord'",[tid])).rows[0].id;for(const f of [()=>rev.reply('landlord',hidden,{body:'Hello there'}),()=>rev.report('landlord',hidden,{target:'review',rule:'threat',detail:'Guessing an id here'}),()=>rev.reply('landlord','11111111-1111-4111-8111-111111111111',{body:'Hello there'})])await assert.rejects(f,(e:any)=>e.status===404&&e.message==='Review not available');
});
test('both appear together, can be edited until then, and never after',async()=>{
 const {tid}=await completed();await rev.submit('tenant',tid,fromTenant('First words.'));await rev.submit('tenant',tid,fromTenant('Better words.'));assert.equal(await state(tid),'landlord:cleared property:cleared');
 await rev.submit('landlord',tid,fromLandlord('Kept the home tidy.'));assert.equal(await state(tid),'landlord:published property:published tenant:published');
 assert.equal((await about('landlord',tid)).find(r=>r.about==='landlord')!.comment,'Better words.');assert.equal((await about('tenant',tid)).length,1);await assert.rejects(()=>rev.submit('tenant',tid,fromTenant('Changed my mind.')),/no longer be changed/);
 for(const who of ['landlord','tenant'])assert.equal((await svc.dashboard(by[who] as any)).events.filter((e:any)=>e.tenancy_id===tid&&e.action==='Reviews published').length,1);
});
test('the window runs to the end of the 14th day in Malaysia, then one side alone is published',async()=>{
 const {tid}=await completed();today='2027-06-15';assert.equal((await rev.mine('tenant')).toWrite.find(t=>t.tenancyId===tid)!.lastDay,'2027-06-15');await rev.submit('tenant',tid,fromTenant());assert.equal((await about('landlord',tid)).length,0);
 today='2027-06-16';await assert.rejects(()=>rev.submit('landlord',tid,fromLandlord()),/has ended/);assert.equal((await about('landlord',tid)).length,2);await assert.rejects(()=>rev.submit('landlord',tid,fromLandlord()),/no longer be changed/);assert.ok(!(await rev.mine('landlord')).toWrite.some(t=>t.tenancyId===tid));
});
test('reminders appear with the days left and disappear after writing',async()=>{
 const {tid}=await completed('third');const mine=async()=>(await rev.notices('third')).steps.filter(s=>s.tenancyId===tid).map(s=>s.title);assert.deepEqual(await mine(),['Write your review']);today='2027-06-12';assert.deepEqual(await mine(),['3 days left to write your review']);await rev.submit('third',tid,fromTenant());assert.deepEqual(await mine(),[]);
});
test('a held review makes the other side wait, even after the window closes',async()=>{
 const {tid}=await completed();await rev.submit('landlord',tid,fromLandlord('He stole the kettle.'));await rev.submit('tenant',tid,fromTenant());assert.equal(await state(tid),'landlord:cleared property:cleared tenant:held');today='2027-07-01';assert.equal((await about('landlord',tid)).length+(await about('tenant',tid)).length,0);
 const c=await caseFor(tid);await assert.rejects(()=>rev.decide('mod',c,{outcome:'allow',reason:'short'}),/reason/);await rev.decide('mod',c,{outcome:'redact',reason,redactions:['stole the kettle']});
 assert.equal((await about('tenant',tid))[0].comment,'He [removed by a moderator].');assert.equal((await about('landlord',tid)).length,2);
});
test('a refused review can be rewritten while the window is open; after it closes the other side is published',async()=>{
 const {tid}=await completed();await rev.submit('tenant',tid,fromTenant('A thief.'));await rev.submit('landlord',tid,fromLandlord());await rev.decide('mod',await caseFor(tid),{outcome:'refuse',reason});assert.equal((await about('tenant',tid)).length,0);
 const w=(await rev.mine('tenant')).waiting.find(x=>x.tenancyId===tid)!;assert.equal(w.parts.find(p=>p.about==='landlord')!.decisions[0].reason,reason);assert.ok(!JSON.stringify(w).includes('"mod"'));
 const old=w.parts.find(p=>p.about==='landlord')!.decisions[0].id;await rev.submit('tenant',tid,fromTenant('Slow to answer.'));assert.equal((await about('tenant',tid)).length,1);await assert.rejects(()=>rev.appeal('tenant',old,{reason:'It was fair to say.'}),/cannot be appealed/);
 const y=await completed();await rev.submit('tenant',y.tid,fromTenant('A thief.'));await rev.submit('landlord',y.tid,fromLandlord());await rev.decide('mod',await caseFor(y.tid),{outcome:'refuse',reason});today='2027-06-16';await rev.settle();assert.equal(await state(y.tid),'landlord:refused property:published tenant:published');
});
test('moderators cannot act on their own tenancy, and others cannot moderate',async()=>{
 const {tid}=await completed();await rev.submit('tenant',tid,fromTenant('He is a scammer.'));const c=await caseFor(tid);await assert.rejects(()=>rev.decide('landlord',c,{outcome:'refuse',reason}),/part of/);for(const who of ['tenant','outsider']){await assert.rejects(()=>rev.queue(who),/Reviewer access/);await assert.rejects(()=>rev.decide(who,c,{outcome:'allow',reason}),/Reviewer access/)}
 assert.ok((await rev.queue('mod')).some((x:any)=>x.id===c));await rev.submit('tenant',tid,fromTenant('Rewritten calmly.'));await assert.rejects(()=>rev.decide('mod',c,{outcome:'allow',reason}),/no longer open/);
 const d=await completed();await rev.submit('tenant',d.tid,fromTenant('A fraud.'));await assert.rejects(async()=>rev.decide('mod',await caseFor(d.tid),{outcome:'redact',reason,redactions:['kind words']}),/match the text exactly/);
});
test('one reply each, checked the same way, by the person reviewed only',async()=>{
 const x=await both();for(const who of ['tenant','outsider'])await assert.rejects(()=>rev.reply(who,x.ofLandlord,{body:'My reply here'}));await assert.rejects(()=>rev.reply('landlord',x.ofLandlord,{body:'Call me on 012-345 6789'}),/phone number/);
 await rev.reply('landlord',x.ofLandlord,{body:'Thank you.'});await assert.rejects(()=>rev.reply('landlord',x.ofLandlord,{body:'And another thing'}),/already replied/);assert.equal((await rev.mine('tenant')).written.find(r=>r.id===x.ofLandlord)!.reply!.body,'Thank you.');assert.equal((await rev.reply('landlord',x.ofProperty,{body:'The lift is new.'})).status,'published');
 assert.equal((await rev.reply('tenant',x.ofTenant,{body:'She stole my deposit.'})).status,'held');assert.ok(!JSON.stringify(await rev.mine('landlord')).includes('She stole'));
});
test('a report keeps the review up as being checked, unless it is about private information or a threat',async()=>{
 const x=await both(),detail='This is not what happened';for(const who of ['outsider','mod'])await assert.rejects(()=>rev.report(who,x.ofLandlord,{target:'review',rule:'crime',detail}),/not available/);await assert.rejects(()=>rev.report('tenant',x.ofLandlord,{target:'review',rule:'crime',detail}),/your own/);await assert.rejects(()=>rev.report('landlord',x.ofLandlord,{target:'review',rule:'i_disagree',detail}),/rule/);
 await rev.report('landlord',x.ofLandlord,{target:'review',rule:'crime',detail});let r=(await about('landlord',x.tid)).find(q=>q.id===x.ofLandlord)!;assert.deepEqual([r.status,r.beingChecked],['published',true]);await assert.rejects(()=>rev.report('landlord',x.ofLandlord,{target:'review',rule:'threat',detail}),/already reported/);
 await rev.report('tenant',x.ofTenant,{target:'review',rule:'private_information',detail});r=(await about('tenant',x.tid))[0];assert.deepEqual([r.status,r.comment,r.answers],['hidden',null,null]);await rev.decide('mod',await caseFor(x.tid),{outcome:'allow',reason});assert.equal((await about('tenant',x.tid))[0].status,'published');
});
test('each decision can be appealed once, to a different moderator, by the person it affects',async()=>{
 const x=await both();await rev.report('landlord',x.ofLandlord,{target:'review',rule:'not_this_tenancy',detail:'This is about another home'});const first=await caseFor(x.tid);await rev.decide('mod',first,{outcome:'refuse',reason});assert.equal((await about('landlord',x.tid)).some(r=>r.id===x.ofLandlord),false);
 const why={reason:'It was about this home.'};for(const who of ['landlord','outsider'])await assert.rejects(()=>rev.appeal(who,first,why));await rev.appeal('tenant',first,why);await assert.rejects(()=>rev.appeal('tenant',first,why),/cannot be appealed/);
 const second=await caseFor(x.tid);await assert.rejects(()=>rev.decide('mod',second,{outcome:'refuse',reason}),/different moderator/);assert.ok(!(await rev.queue('mod')).some((c:any)=>c.id===second));await rev.decide('mod2',second,{outcome:'allow',reason});assert.ok((await about('landlord',x.tid)).some(r=>r.id===x.ofLandlord));await assert.rejects(()=>rev.appeal('landlord',second,why));
 assert.equal((await db.pg.query("SELECT 1 FROM review_cases WHERE review_id=$1 AND status='decided'",[x.ofLandlord])).rows.length,2,'both decisions stay in history');
});
test('a second open case can never bring back words that the first decision took out',async()=>{
 for(const outcome of ['redact','refuse'] as const){
  const x=await completed();await rev.submit('tenant',x.tid,fromTenant('The police came. Unit nine is noisy.'));await rev.submit('landlord',x.tid,fromLandlord());const check=await caseFor(x.tid);await rev.decide('mod',check,{outcome:'redact',reason,redactions:['The police came.']});
  await rev.appeal('tenant',check,{reason:'The police did come to the building.'});const appeal=await caseFor(x.tid),rid=(await about('landlord',x.tid)).find(r=>r.about==='landlord')!.id;
  await rev.report('landlord',rid,{target:'review',rule:'private_information',detail:'It names the unit number'});await rev.decide('mod',await caseFor(x.tid),{outcome,reason,...(outcome==='redact'?{redactions:['Unit nine']}:{})});
  if(outcome==='redact'){await rev.decide('mod2',appeal,{outcome:'allow',reason});assert.ok(!(await about('landlord',x.tid)).find(r=>r.id===rid)!.comment!.includes('Unit nine'))}
  else{await assert.rejects(()=>rev.decide('mod2',appeal,{outcome:'allow',reason}),/no longer open/);assert.equal((await about('landlord',x.tid)).some(r=>r.id===rid),false)}
 }
});
test('averages wait for three reviews, count “not applicable” correctly and never become one score',async()=>{
 const p=await svc.createProperty('fourth',{label:'Numbers home',address:'1 Lorong Kira',kind:'Apartment',role:'owner'});void p;const scores=[5,4,'na',3] as const;
 for(const [i,n] of scores.entries()){const x=await completed('tenant','completed','fourth');await rev.submit('tenant',x.tid,fromTenant('',n));await rev.submit('fourth',x.tid,fromLandlord());const s=(await rev.mine('fourth')).summaries.landlord;assert.equal(s.count,i+1);if(i<2)assert.deepEqual([s.topics,s.rentAgain],[null,null]);else assert.deepEqual([s.topics![0].answers,s.topics![0].average],i===2?[2,null]:[3,4])}
 assert.ok(!/score|overall|rank/i.test(JSON.stringify((await rev.mine('fourth')).summaries)));const none=await rev.mine('outsider');assert.equal(none.summaries.tenant.count,0);assert.deepEqual(none.completed,{landlord:false,tenant:false});
});
test('landlord reviews reach a listing viewer and an invited tenant; tenant reviews never do',async()=>{
 const x=await both('second','Fair and quick.','SECRET about the tenant');const all=async()=>rev.forListing(x.pid);await assert.rejects(all,/not available/);
 await db.pg.query("INSERT INTO property_listings(property_id,rent_minor,latitude,longitude,google_place_id,listing_status,location_status) VALUES($1,150000,3.1,101.7,'place-test','published','submitted')",[x.pid]);await db.pg.query("UPDATE claims SET status='document_reviewed' WHERE property_id=$1",[x.pid]);
 const shown=await all(),text=JSON.stringify(shown);assert.ok(shown.landlord.reviews.some(r=>r.comment==='Fair and quick.'&&r.relationship==='owner'));for(const secret of ['SECRET','@example.invalid','Jalan Rahsia','Secret old home'])assert.ok(!text.includes(secret),secret);assert.equal(shown.property.reviews.length,1);
 await db.pg.query("UPDATE property_listings SET listing_status='paused' WHERE property_id=$1",[x.pid]);await assert.rejects(all,/not available/);
 const d=await svc.createTenancy('landlord',{propertyId:(await completed('fourth')).pid,startDate:'2028-01-01',endDate:'2028-12-31',rent:1}),i=await svc.invite('landlord',d.id,{email:by.third.email});const seen=await rev.forInvitation(by.third,i.id);assert.ok(seen.landlord.reviews.length>0);assert.ok(!JSON.stringify(seen).includes('SECRET'));await assert.rejects(()=>rev.forInvitation(by.outsider,i.id),/not available/);await svc.revoke('landlord',d.id);await assert.rejects(()=>rev.forInvitation(by.third,i.id),/not available/);
 for(const who of ['outsider','third','fourth'])assert.ok(!JSON.stringify(await rev.mine(who)).includes('SECRET'));
});
test('the preferred name is shown, and a linked record says only that it exists',async()=>{
 await db.pg.query("INSERT INTO user_preferences(user_id,display_name) VALUES('second','Mei')");const {tid}=await completed('second'),f=fromTenant('Good home.');const link={...f,person:{...f.person,linkedRecord:'handover'}};await assert.rejects(()=>rev.submit('second',tid,link),/no record of that kind/);
 await new HandoverService(db.pg).create('second',tid,{phase:'move_out',observedOn:'2026-01-01',items:[{kind:'keys',label:'PRIVATE label',quantity:1,note:''}],syntheticOnly:true}).catch(async()=>{await db.pg.query("INSERT INTO tenancy_disputes(id,tenancy_id,opened_by,reason) VALUES(gen_random_uuid(),$1,'second','PRIVATE label text')",[tid]);link.person.linkedRecord='dispute'});
 await rev.submit('second',tid,link);await rev.submit('landlord',tid,fromLandlord());const r=(await about('landlord',tid)).find(q=>q.about==='landlord')!;assert.deepEqual([r.author,r.linkedRecord],['Mei',true]);assert.ok(!JSON.stringify(await rev.mine('landlord')).includes('PRIVATE label'));
});
test('comments: private details and threats are sent back, uncertain ones go to a person, ordinary ones pass',()=>{
 for(const [text,fix] of [['IC 900101-14-5678','IC'],['ic 9 0 0 1 0 1 1 4 5 6 7 8','IC'],['call 012-345 6789','phone'],['+60 12 345 6789','phone'],['a.b@mail.com','email'],['me (at) mail','email'],['see www.x.my/a','web'],['visit bad-landlord.com now','web'],['12 Jalan Ampang','address'],['unit A-12-03','address'],['I will find you','threat'],['Saya akan pukul kau','threat']])assert.ok(checkText(text).fix.some(f=>f.includes(fix)),`${text}: ${checkText(text).fix}`);
 for(const text of ['He stole the kettle','Penipu!','They are Chinese','she was pregnant','typical orang asing','s\u200bcam','on Jalan Ampang','reference 1234567','he threatened me'])assert.ok(checkText(text).concerns.length,text);
 for(const text of ['','Repairs took 3 weeks and cost RM 1,200.','Kind and quick to reply. Paid for the paint in March 2027.','Pembaikan lambat tetapi rumah bersih.','The handover on 12/05/2027 went well at 10.30.'])assert.deepEqual(checkText(text),{fix:[],concerns:[]},text);
});
