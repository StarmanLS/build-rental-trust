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
import {listingSteps,photoTour,publicArea,publicTitle,publicWords,roomsFor} from '../server/listing-guide';
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,review:PropertyVerificationService,homes:HomeSearchService,path:string,unit=0;
const today='2027-01-10',base={kind:'Condominium',buildingDetails:'Tower A',rent:2500,securityDeposit:5000,otherCharges:200,bedrooms:2,bathrooms:1,floorAreaSqm:72.5,furnishing:'fully_furnished',parking:1,occupancyCapacity:4,availableOn:'2027-02-01',minimumMonths:12,facilities:'Gym',amenities:'Shops nearby',description:'A two-bedroom city residence with parking.'};
before(async()=>{path=await mkdtemp(join(tmpdir(),'homes-'));db=await openDatabase(path);svc=new RentalService(db.pg,'http://localhost:5199',async id=>({id,formattedAddress:`${100+unit} Jalan Merdeka, Kuala Lumpur`,latitude:3.159,longitude:101.713}),()=>today);review=new PropertyVerificationService(db.pg);homes=new HomeSearchService(db.pg,()=>today);for(const u of ['owner','reviewer','second','tenant','other'])await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$1,$2,true,now(),now())',[u,`${u}@example.invalid`]);await db.pg.query("INSERT INTO reviewer_grants(user_id) VALUES('reviewer'),('second')")});
after(async()=>{await db.pg.close();await rm(path,{recursive:true,force:true})});
const photo=async(pid:string,roomArea='Outside',shade=unit)=>review.uploadPhoto('owner',pid,{filename:'a.png',roomArea,contentBase64:(await sharp({create:{width:20,height:20,channels:3,background:{r:shade,g:80,b:120}}}).png().toBuffer()).toString('base64'),syntheticOnly:true});
async function listed(over:any={},withPhoto=true){
 const n=++unit,x={...base,label:`Vista Mutiara, A-${n}-03`,address:`${100+n} Jalan Merdeka, 50000 Kuala Lumpur`,unitDetails:`A-${n}-03`,...over},p=await svc.createProperty('owner',{label:x.label,address:x.address,kind:x.kind,role:'owner'});await svc.saveListing('owner',p.id,x);
 await review.uploadEvidence('owner',p.id,{category:'land_title',filename:'title.txt',contentBase64:Buffer.from('Title '+p.id).toString('base64'),syntheticOnly:true});await review.submit('owner',p.id);for(const checkType of ['ownership','rental_authority'])await review.decide('reviewer',p.id,{checkType,decision:'document_reviewed',reason:'Read for this test only'});
 await svc.confirmLocation('owner',p.id,{placeId:`place-${10000+n}`,latitude:3.159,longitude:101.713,confirmed:true});if(withPhoto)await photo(p.id);return {pid:p.id as string,x};
}
const publish=(pid:string)=>svc.changeListingStatus('owner',pid,{status:'published'}),live=async(over:any={})=>{const h=await listed(over);await publish(h.pid);return h},ids=async(who='tenant')=>(await homes.list(who)).map((h:any)=>h.id);

test('the public title and area never carry a unit, street or postcode',()=>{
 for(const [label,want] of [['Vista Mutiara, A-12-03','Vista Mutiara'],['Orion Condominium 21-3','Orion Condominium'],['Residence · A-10-02','Residence'],['Jalan Ampang residence','Jalan Ampang residence'],['12 Jalan Ampang','Apartment'],['A-12-03','Apartment'],['Villa 88','Villa 88'],['Jalan Yau Tet Shin 24','Jalan Yau Tet Shin'],['Shop at Lorong Damai 7A','Shop at Lorong Damai']])assert.equal(publicTitle(label,'Apartment'),want);
 for(const [address,want] of [['12 Jalan Ampang, 50450 Kuala Lumpur','Kuala Lumpur'],['Residensi Far East, Kuchai Lama, Kuala Lumpur','Kuchai Lama, Kuala Lumpur'],['B-3-2, Jalan Kiara, Mont Kiara, Kuala Lumpur, Malaysia','Mont Kiara, Kuala Lumpur'],['12 Jalan Besar','Area not stated']])assert.equal(publicArea(address),want);
});
test('the area does not repeat the building',()=>{assert.equal(publicArea('Vista Mutiara, Kuala Lumpur','Vista Mutiara'),'Kuala Lumpur')});
test('a visitor sees the home but not its address, pin or unit',async()=>{
 const {pid,x}=await live(),h=await homes.one('tenant',pid),all=JSON.stringify(h);
 assert.equal(h.title,'Vista Mutiara');assert.equal(h.area,'Kuala Lumpur');for(const secret of [x.address,x.unitDetails,'Jalan Merdeka','3.159','101.713','place-1'])assert.ok(!all.includes(secret),secret);assert.equal(h.available_on,'2027-02-01');assert.equal(h.mine,false);assert.equal((await homes.one('owner',pid)).mine,true);
});
test('a home needs a photo, and its text cannot carry contact details, before or after publishing',async()=>{
 const bare=await listed({},false);await assert.rejects(()=>publish(bare.pid),/Add a photo/);await photo(bare.pid);await publish(bare.pid);
 const phone=await listed({description:'Lovely home near the park. WhatsApp me at 012 345 6789 today.'});await assert.rejects(()=>publish(phone.pid),/Remove the phone number/);assert.ok(!(await ids()).includes(phone.pid));
 await assert.rejects(()=>svc.saveListing('owner',bare.pid,{...bare.x,amenities:'See www.homes.com'}),/Remove the web link/);assert.equal((await homes.one('tenant',bare.pid)).amenities,'Shops nearby');
});
test('a home someone already rents is not shown, and comes back when the dates allow',async()=>{
 const {pid,x}=await live(),t=await svc.createTenancy('owner',{propertyId:pid,startDate:'2027-02-01',endDate:'2028-01-31',rent:2500});assert.ok((await ids()).includes(pid));
 await db.pg.query("UPDATE tenancies SET status='mutually_confirmed' WHERE id=$1",[t.id]);assert.ok(!(await ids()).includes(pid));await assert.rejects(()=>homes.one('tenant',pid),/no longer listed/);
 const mine=(await svc.dashboard({id:'owner',email:'owner@example.invalid'})).properties.find((p:any)=>p.id===pid);assert.equal(mine.rented_until,'2028-01-31');assert.equal(mine.photos.length,1);
 await svc.saveListing('owner',pid,{...x,availableOn:'2028-02-01'});assert.ok((await ids()).includes(pid));
});
test('saved homes belong to one person and say when a home is gone',async()=>{
 const {pid}=await live();await homes.save('tenant',pid,{saved:true});await homes.save('tenant',pid,{saved:true});assert.equal((await homes.one('tenant',pid)).saved,true);assert.equal((await homes.one('other',pid)).saved,false);
 await svc.changeListingStatus('owner',pid,{status:'paused'});assert.deepEqual((await homes.gone('tenant')).map((h:any)=>[h.id,h.title]),[[pid,'Vista Mutiara']]);assert.deepEqual(await homes.gone('other'),[]);await assert.rejects(()=>homes.save('other',pid,{saved:true}),/no longer listed/);
 await homes.save('tenant',pid,{saved:false});assert.deepEqual(await homes.gone('tenant'),[]);
});
test('a report goes to a reviewer, who can hold the listing until it is right',async()=>{
 const {pid}=await live();await assert.rejects(()=>homes.report('owner',pid,{reason:'wrong_photos'}),/your own listing/);await assert.rejects(()=>homes.report('tenant',pid,{reason:'wrong_photos',note:'IC 900101145678'}),/Leave out IC/);
 await homes.report('tenant',pid,{reason:'wrong_photos',note:'These are from another building.'});await assert.rejects(()=>homes.report('tenant',pid,{reason:'already_rented'}),/already reported/);await assert.rejects(()=>homes.queue('tenant'),/Reviewer access/);
 const r=(await homes.queue('reviewer')).find((q:any)=>q.property_id===pid);assert.equal(r.note,'These are from another building.');assert.ok(!('reporter_id' in r));assert.ok((await ids()).includes(pid));
 await assert.rejects(()=>homes.decide('tenant',r.id,{decision:'held',reason:'Not my job at all'}),/Reviewer access/);await homes.decide('reviewer',r.id,{decision:'held',reason:'Please upload photos of this home.'});assert.ok(!(await ids()).includes(pid));
 const mine=(await svc.dashboard({id:'owner',email:'owner@example.invalid'})).properties.find((p:any)=>p.id===pid);assert.equal(mine.held_reason,'Please upload photos of this home.');await assert.rejects(()=>publish(pid),/reviewer is holding/);await assert.rejects(()=>homes.decide('second',r.id,{decision:'no_problem',reason:'Looks fine to me now'}),/already decided/);
 await homes.decide('second',r.id,{decision:'released',reason:'The photos were replaced.'});assert.ok(!(await ids()).includes(pid));await publish(pid);assert.ok((await ids()).includes(pid));
});
test('a reviewer never decides a report about their own home or one they sent',async()=>{
 const {pid}=await live();await homes.report('second',pid,{reason:'wrong_details'});assert.ok(!(await homes.queue('second')).some((r:any)=>r.property_id===pid));const r=(await homes.queue('reviewer')).find((q:any)=>q.property_id===pid);
 await assert.rejects(()=>homes.decide('second',r.id,{decision:'held',reason:'I think this is wrong'}),/Another reviewer/);await homes.decide('reviewer',r.id,{decision:'no_problem',reason:'The details match the papers.'});assert.ok((await ids()).includes(pid));
});
test('the photo tour asks for each room and fits photos into it',()=>{
 const home={kind:'Condominium',bedrooms:2,bathrooms:1};assert.deepEqual(roomsFor(home),['Outside','Living room','Kitchen','Bedroom 1','Bedroom 2','Bathroom']);assert.deepEqual(roomsFor({kind:'Shop lot'}),['Outside','Entrance','Main area','Toilet']);
 const p=(id:string,room_area:string)=>({id,room_area,is_cover:false}),tour=photoTour(home,[p('a','Main bedroom'),p('b','kitchen'),p('c','Pool'),p('d','Bedroom 2'),p('e','pool')]);
 assert.deepEqual(tour.map(r=>[r.name,r.photos.map(x=>x.id).join(''),r.asked]),[['Outside','',true],['Living room','',true],['Kitchen','b',true],['Bedroom 1','a',true],['Bedroom 2','d',true],['Bathroom','',true],['Pool','ce',false]]);
});
test('the steps say what is needed and what only helps',()=>{
 const blank=listingSteps({kind:'Apartment',photos:[]},today);assert.equal(blank.ready,false);assert.deepEqual(blank.steps.filter(s=>s.needed).map(s=>s.key),['details','words','papers','place','cover']);
 const ok={kind:'Condominium',bedrooms:1,bathrooms:1,listing_rent_minor:1,claim_status:'document_reviewed',latitude:3,location_status:'submitted',available_on:'2027-02-01T00:00:00.000Z',description:'Short.',photos:[{id:'a',room_area:'Outside',is_cover:true}]};
 const r=listingSteps(ok,today);assert.equal(r.ready,true);assert.equal(r.done,6);assert.match(r.steps.find(s=>s.key==='rooms')!.hint,/living room, kitchen, bedroom, bathroom/);assert.equal(listingSteps({...ok,description:'Call 0123456789'},today).ready,false);assert.equal(listingSteps({...ok,available_on:'2026-12-01'},today).steps.find(s=>s.key==='fresh')!.done,false);
 assert.deepEqual(publicWords({description:'Chinese tenants only'}),{stop:[],fair:true});assert.equal(publicWords({description:'Near the park'}).fair,false);
});
