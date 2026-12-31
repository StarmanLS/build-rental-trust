import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import sharp from 'sharp';
import {openDatabase} from '../server/db';
import {RentalService} from '../server/domain';
import {HomeSearchService} from '../server/homes';
import {PropertyVerificationService} from '../server/property-verification';
import {VisitService} from '../server/visits';
import {nextSteps} from '../server/next-steps';
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,review:PropertyVerificationService,homes:HomeSearchService,visits:VisitService,now=new Date('2027-01-10T02:00:00Z'),path:string,unit=0;
const today='2027-01-10',base={kind:'Condominium',buildingDetails:'Tower A',rent:2500,securityDeposit:5000,otherCharges:200,bedrooms:2,bathrooms:1,floorAreaSqm:72.5,furnishing:'fully_furnished',parking:1,occupancyCapacity:4,availableOn:'2027-02-01',minimumMonths:12,facilities:'Gym',amenities:'Shops nearby',description:'A two-bedroom city residence with parking.'};
before(async()=>{path=await mkdtemp(join(tmpdir(),'visits-'));db=await openDatabase(path);svc=new RentalService(db.pg,'http://localhost:5199',async id=>({id,formattedAddress:`${100+unit} Jalan Merdeka, Kuala Lumpur`,latitude:3.159,longitude:101.713}),()=>today);review=new PropertyVerificationService(db.pg);homes=new HomeSearchService(db.pg,()=>today);visits=new VisitService(db.pg,()=>now);for(const u of ['owner','reviewer','second','tenant','other'])await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$1,$2,true,now(),now())',[u,`${u}@example.invalid`]);await db.pg.query("INSERT INTO reviewer_grants(user_id) VALUES('reviewer'),('second')")});
after(async()=>{await db.pg.close();await rm(path,{recursive:true,force:true})});
const photo=async(pid:string,roomArea='Outside',shade=unit)=>review.uploadPhoto('owner',pid,{filename:'a.png',roomArea,contentBase64:(await sharp({create:{width:20,height:20,channels:3,background:{r:shade,g:80,b:120}}}).png().toBuffer()).toString('base64'),syntheticOnly:true});
async function listed(over:any={},withPhoto=true){
 const n=++unit,x={...base,label:`Vista Mutiara, A-${n}-03`,address:`${100+n} Jalan Merdeka, 50000 Kuala Lumpur`,unitDetails:`A-${n}-03`,...over},p=await svc.createProperty('owner',{label:x.label,address:x.address,kind:x.kind,role:'owner'});await svc.saveListing('owner',p.id,x);
 await review.uploadEvidence('owner',p.id,{category:'land_title',filename:'title.txt',contentBase64:Buffer.from('Title '+p.id).toString('base64'),syntheticOnly:true});await review.submit('owner',p.id);for(const checkType of ['ownership','rental_authority'])await review.decide('reviewer',p.id,{checkType,decision:'document_reviewed',reason:'Read for this test only'});
 await svc.confirmLocation('owner',p.id,{placeId:`place-${10000+n}`,latitude:3.159,longitude:101.713,confirmed:true});if(withPhoto)await photo(p.id);return {pid:p.id as string,x};
}
const publish=(pid:string)=>svc.changeListingStatus('owner',pid,{status:'published'}),live=async(over:any={})=>{const h=await listed(over);await publish(h.pid);return h},ids=async(who='tenant')=>(await homes.list(who)).map((h:any)=>h.id);


const at=(on:string,time:string)=>({on,at:time}),clock=(iso:string)=>{now=new Date(iso)},row=async(who:string,id:string)=>(await visits.all(who)).visits.find((v:any)=>v.id===id) as any;
test('a landlord opens times ahead, and only for their own home',async()=>{
 const {pid}=await live();await visits.addTimes('owner',pid,{times:[at('2027-01-12','10:00'),at('2027-01-12','10:30'),at('2027-01-12','10:00')]});assert.deepEqual((await visits.open('tenant',pid)).times,[at('2027-01-12','10:00'),at('2027-01-12','10:30')]);
 for(const [t,why] of [[at('2027-01-10','10:00'),/still ahead/],[at('2027-06-01','10:00'),/next 60 days/],[at('2027-02-30','10:00'),/next 60 days/],[at('2027-01-12','21:00'),/8:00 am/]] as const)await assert.rejects(()=>visits.addTimes('owner',pid,{times:[t]}),why);
 await assert.rejects(()=>visits.addTimes('tenant',pid,{times:[at('2027-01-12','11:00')]}),/not available/);const id=(await visits.all('owner')).homes.find((h:any)=>h.id===pid)!.times[0].id;await assert.rejects(()=>visits.removeTime('tenant',id),/already removed/);await visits.removeTime('owner',id);assert.equal((await visits.open('tenant',pid)).times.length,1);
});
test('the address is given only when the visit is confirmed, and taken back when it is cancelled',async()=>{
 const {pid,x}=await live();await assert.rejects(()=>visits.ask('owner',pid,at('2027-01-13','10:00')),/your own/);const {id}=await visits.ask('tenant',pid,{...at('2027-01-13','10:00'),note:'Two of us'});
 assert.ok(!JSON.stringify(await visits.all('tenant')).includes('Jalan Merdeka'));assert.equal((await row('owner',id)).note,'Two of us');await assert.rejects(()=>visits.ask('tenant',pid,at('2027-01-14','10:00')),/already asked/);
 await assert.rejects(()=>visits.answer('tenant',id,{accept:true}),/Only the person showing/);await assert.rejects(()=>visits.answer('other',id,{accept:true}),/not available/);await visits.answer('owner',id,{accept:true,text:'Meet at the guard house'});
 const v=await row('tenant',id);assert.equal(v.address,x.address);assert.equal(v.unit,x.unitDetails);assert.equal(v.meeting,'Meet at the guard house');await assert.rejects(()=>visits.cancel('tenant',id,{}),/short reason/);await visits.cancel('tenant',id,{reason:'I am unwell today'});
 const gone=await row('tenant',id);assert.equal(gone.address,null);assert.equal(gone.meeting,'');assert.equal((await row('owner',id)).close_reason,'I am unwell today');await visits.ask('tenant',pid,at('2027-01-14','10:00'));
});
test('one time goes to one person, and a taken time is no longer offered',async()=>{
 const {pid}=await live(),t=at('2027-01-15','11:00');await visits.addTimes('owner',pid,{times:[t]});const a=await visits.ask('tenant',pid,t),b=await visits.ask('other',pid,t);await visits.answer('owner',a.id,{accept:true});
 await assert.rejects(()=>visits.answer('owner',b.id,{accept:true}),/someone else for this time/);assert.deepEqual((await visits.open('other',pid)).times,[]);await assert.rejects(()=>visits.answer('owner',b.id,{accept:false}),/Say why/);await visits.answer('owner',b.id,{accept:false,text:'Taken, try the afternoon'});await assert.rejects(()=>visits.ask('other',pid,t),/Someone else has this time/);await assert.rejects(()=>visits.answer('owner',b.id,{accept:true}),/already answered/);
});
test('after the visit each person says what happened',async()=>{
 const {pid}=await live(),t=at('2027-01-16','15:00'),{id}=await visits.ask('other',pid,t);await visits.answer('owner',id,{accept:true});await assert.rejects(()=>visits.outcome('other',id,{said:'happened',matched:'yes'}),/after the visit/);
 const soon=(await nextSteps(db.pg,{id:'other',email:'other@example.invalid'},'2027-01-15')).find(s=>s.title.startsWith('Visit'));assert.equal(soon?.title,'Visit tomorrow at 3:00 pm');assert.equal(soon?.detail,'Vista Mutiara');
 clock('2027-01-16T08:00:00Z');await assert.rejects(()=>visits.cancel('other',id,{reason:'Too late now'}),/time has passed/);await assert.rejects(()=>visits.outcome('other',id,{said:'happened'}),/matched its listing/);await visits.outcome('other',id,{said:'happened',matched:'partly'});await assert.rejects(()=>visits.outcome('other',id,{said:'happened',matched:'yes'}),/already answered/);await assert.rejects(()=>visits.outcome('owner',id,{said:'happened',matched:'yes'}),/Only the visitor/);
 assert.ok((await nextSteps(db.pg,{id:'owner',email:'owner@example.invalid'},'2027-01-17')).some(s=>s.title==='Say if the visit happened'));await visits.outcome('owner',id,{said:'happened'});const v=await row('owner',id);assert.deepEqual([v.host_said,v.tenant_said,v.matched],['happened','happened','partly']);
 await visits.ask('other',pid,at('2027-01-20','10:00'));clock('2027-01-10T02:00:00Z');
});
test('nobody can hold more than five planned visits, and a hidden home takes no requests',async()=>{
 await db.pg.query("INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES('keen','keen','keen@example.invalid',true,now(),now())");const list:string[]=[];for(let i=0;i<6;i++)list.push((await live()).pid);for(const p of list.slice(0,5))await visits.ask('keen',p,at('2027-01-18','09:00'));await assert.rejects(()=>visits.ask('keen',list[5],at('2027-01-18','09:30')),/5 visits planned/);
 await svc.changeListingStatus('owner',list[5],{status:'paused'});await assert.rejects(()=>visits.ask('tenant',list[5],at('2027-01-18','09:30')),/no longer listed/);
});
