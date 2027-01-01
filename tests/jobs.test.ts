import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {openDatabase} from '../server/db';
import {RentalService} from '../server/domain';
import {JobService} from '../server/jobs';
import {myData} from '../server/my-data';
let db:Awaited<ReturnType<typeof openDatabase>>,pid:string,photo:string;const today='2027-01-10',svc=()=>new JobService(db.pg,()=>today),fails=(status:number)=>(e:any)=>e.status===status;
const jobs=async(who='farid')=>(await svc().posted(who)).jobs,mine=async(who:string)=>(await svc().work(who)).mine,open=async(who:string)=>(await svc().work(who)).open;
before(async()=>{db=await openDatabase();const s=new RentalService(db.pg,'http://localhost:5199');for(const id of ['farid','cool','bright','clean','mei'])await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$1,$2,true,now(),now())',[id,`${id}@example.invalid`]);
 pid=(await s.createProperty('farid',{label:'Vista Mutiara 8-2',address:'12 Jalan Kepong, 52100 Kepong, Kuala Lumpur',kind:'Condominium',role:'owner'})).id;photo=(await sharp({create:{width:300,height:200,channels:3,background:'#a33'}}).jpeg().toBuffer()).toString('base64');
 for(const [id,kind] of [['cool','aircon'],['bright','aircon'],['clean','cleaning']]){await s.selectRole(id,{role:'vendor'});await svc().saveProfile(id,{business:`${id} services`,kinds:[kind],companyNo:'202301000001'})}});
after(()=>db.pg.close());
const post=async(more={})=>(await svc().post('farid',{propertyId:pid,kind:'aircon',title:'Service two units',description:'Clean and check two wall units.',wantedBy:'2027-01-20',photos:[photo],...more})).id,offer=(who:string,id:string,price:number)=>svc().offer(who,id,{price,startOn:'2027-01-12'});
test('only matching vendors see a job, and they see the town but not the address',async()=>{
 const id=await post();const x=(await open('cool')).find(j=>j.id===id)!;assert.equal(x.area,'Kepong, Kuala Lumpur');assert.ok(!JSON.stringify(x).includes('Jalan Kepong')&&!JSON.stringify(x).includes('8-2')&&!JSON.stringify(x).includes('farid'));assert.equal((await open('clean')).length,0);assert.equal((await svc().work('mei')).profile,null);
 await assert.rejects(offer('clean',id,90),fails(404));await assert.rejects(offer('farid',id,90),fails(404));await assert.rejects(offer('mei',id,90),fails(404));await assert.rejects(svc().saveProfile('mei',{business:'Mei works',kinds:['aircon']}),fails(403));await assert.rejects(svc().post('mei',{propertyId:pid,kind:'aircon',title:'Not mine',description:'Somebody else’s place.',wantedBy:'2027-01-20',photos:[photo]}),fails(404));
 await svc().photo('cool',x.before[0].id);for(const who of ['clean','mei'])await assert.rejects(svc().photo(who,x.before[0].id),fails(404));await svc().act('farid',id,{do:'cancel',note:''});await assert.rejects(svc().photo('cool',x.before[0].id),fails(404));
});
test('offers stay private, one is accepted, and only that vendor gets the address',async()=>{
 const id=await post();await offer('cool',id,180);await offer('bright',id,150);await offer('bright',id,160);const list=(await jobs()).find(j=>j.id===id)!.offers;assert.deepEqual(list.map(o=>o.price),[16000,18000]);
 const seen=JSON.stringify(await svc().work('bright'));assert.ok(!seen.includes('18000')&&!seen.includes('cool'));await assert.rejects(svc().act('cool',id,{do:'accept',offerId:list[0].id}),fails(403));await assert.rejects(svc().act('mei',id,{do:'cancel',note:''}),fails(404));
 await svc().act('farid',id,{do:'accept',offerId:list[0].id});const won=(await mine('bright')).find(j=>j.id===id) as any,lost=(await mine('cool')).find(j=>j.id===id) as any;assert.match(won.address,/8-2, 12 Jalan Kepong/);assert.equal(lost.address,undefined);assert.equal(lost.offer.status,'not_chosen');assert.equal(lost.status,'taken');
 await assert.rejects(svc().act('cool',id,{do:'done',note:'',photos:[photo]}),fails(403));await assert.rejects(svc().act('farid',id,{do:'approve',again:true}),fails(409));await assert.rejects(offer('cool',id,100),fails(409));
});
test('the work is checked before payment, and each side confirms its own step',async()=>{
 const id=await post();await offer('cool',id,200);await svc().act('farid',id,{do:'accept',offerId:(await jobs()).find(j=>j.id===id)!.offers[0].id});assert.ok((await svc().notices('cool')).some(n=>n.workspace==='vendor'&&n.title==='Do the accepted job'));
 await svc().act('cool',id,{do:'done',note:'Both units cleaned.',photos:[photo]});const after=(await jobs()).find(j=>j.id===id)!;assert.equal(after.after.length,1);await assert.rejects(svc().photo('bright',after.after[0].id),fails(404));await svc().act('farid',id,{do:'not_done',note:'One unit still drips.'});assert.equal((await mine('cool')).find(j=>j.id===id)!.note!.text,'One unit still drips.');
 await svc().act('cool',id,{do:'done',note:'',photos:[photo]});await assert.rejects(svc().act('farid',id,{do:'paid',on:today}),fails(409));await svc().act('farid',id,{do:'approve',again:true});await assert.rejects(svc().act('farid',id,{do:'paid',on:'2027-02-01'}),fails(422));await svc().act('farid',id,{do:'paid',on:today});await assert.rejects(svc().act('farid',id,{do:'got_paid'}),fails(403));await svc().act('cool',id,{do:'got_paid'});
 assert.equal((await jobs()).find(j=>j.id===id)!.status,'closed');const next=await post();await offer('cool',next,210);const o=(await jobs()).find(j=>j.id===next)!.offers[0];assert.deepEqual([o.finished,o.again],[1,1]);await assert.rejects(db.pg.query('DELETE FROM job_steps'),/cannot change/);assert.match(await myData(db.pg,'cool'),/Both units|Service two units/);
});
test('a vendor who steps back reopens the job, and the next vendor reads nothing of theirs',async()=>{
 const id=await post();await offer('cool',id,200);await offer('bright',id,220);const pick=async(name:string)=>svc().act('farid',id,{do:'accept',offerId:(await jobs()).find(j=>j.id===id)!.offers.find(o=>o.business.startsWith(name))!.id});await pick('cool');await svc().act('cool',id,{do:'done',note:'Private note',photos:[photo]});await svc().act('farid',id,{do:'not_done',note:'Please come back.'});await svc().act('cool',id,{do:'step_back',note:'My van broke down'});
 assert.equal((await mine('cool')).some(j=>j.id===id),false);await pick('bright');const x=(await mine('bright')).find(j=>j.id===id)!;assert.equal(x.note,null);assert.deepEqual(x.after,[]);const owner=(await jobs()).find(j=>j.id===id)!;await assert.rejects(svc().photo('bright',owner.after[0].id),fails(404));assert.equal(owner.status,'given');
});
