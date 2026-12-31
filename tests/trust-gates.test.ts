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
// Each defect here was reproduced by an independent review before Stage 2.
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,review:PropertyVerificationService,path:string,unit=0;
const base={kind:'Condominium',buildingDetails:'Tower A',rent:2500,securityDeposit:5000,otherCharges:200,bedrooms:2,bathrooms:2,floorAreaSqm:72.5,furnishing:'fully_furnished',parking:1,occupancyCapacity:4,availableOn:'2027-01-01',minimumMonths:12,facilities:'Gym',amenities:'Shops nearby',description:'A two-bedroom city residence with parking.'};
let formatted='';
const pin={placeId:'place-12345',latitude:3.159,longitude:101.713,confirmed:true};
before(async()=>{path=await mkdtemp(join(tmpdir(),'trust-gates-'));db=await openDatabase(path);svc=new RentalService(db.pg,'http://localhost:5199',async id=>({id,formattedAddress:formatted,latitude:3.159,longitude:101.713}));review=new PropertyVerificationService(db.pg);for(const u of ['owner','reviewer','other'])await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$1,$2,true,now(),now())',[u,`${u}@example.invalid`]);await db.pg.query("INSERT INTO reviewer_grants(user_id) VALUES('reviewer')")});
after(async()=>{await db.pg.close();await rm(path,{recursive:true,force:true})});
const reason='Synthetic document reviewed for this test';
const evidence=(pid:string,category:string)=>review.uploadEvidence('owner',pid,{category,filename:`${category}.txt`,contentBase64:Buffer.from(`Synthetic ${category} ${pid}`).toString('base64'),syntheticOnly:true});
const decide=(pid:string,checkType:string,decision='document_reviewed')=>review.decide('reviewer',pid,{checkType,decision,reason});
const state=async(pid:string)=>(await svc.dashboard({id:'owner',email:'owner@example.invalid'})).properties.find((x:any)=>x.id===pid) as any;
async function listed(){
 const n=++unit,listing={...base,label:`Reviewed home ${n}`,address:`${100+n} Jalan Merdeka, Kuala Lumpur`,unitDetails:`A-${n}`};formatted=listing.address;
 const p=await svc.createProperty('owner',{label:listing.label,address:listing.address,kind:listing.kind,role:'owner'});await svc.saveListing('owner',p.id,listing);
 await evidence(p.id,'land_title');await review.submit('owner',p.id);await decide(p.id,'ownership');await decide(p.id,'rental_authority');
 return {pid:p.id,listing};
}
const outside=async(pid:string)=>review.uploadPhoto('owner',pid,{filename:'outside.png',roomArea:'Outside',contentBase64:(await sharp({create:{width:20,height:20,channels:3,background:{r:unit,g:90,b:120}}}).png().toBuffer()).toString('base64'),syntheticOnly:true});
async function published(){const x=await listed();await outside(x.pid);await svc.confirmLocation('owner',x.pid,{...pin,placeId:`place-${10000+unit}`});await svc.changeListingStatus('owner',x.pid,{status:'published'});return x}

test('A1: a new address, unit or building resets every review and pauses the listing',async()=>{
 for(const change of [{address:'9 Jalan Berbeza, Shah Alam'},{unitDetails:'Z-99'},{buildingDetails:'Tower B'}]){
  const {pid,listing}=await published();const result=await svc.saveListing('owner',pid,{...listing,...change});
  assert.equal((result as any).reviewReset,true);const row=await state(pid);assert.equal(row.claim_status,'unverified');assert.equal(row.listing_status,'paused');
  const claim=(await review.details('owner',pid)).claim;for(const k of ['ownership_status','rental_authority_status','review_status'])assert.equal(claim[k],'not_started');
  formatted=change.address||listing.address;await svc.confirmLocation('owner',pid,{...pin,placeId:`place-${10000+unit}`});
  await assert.rejects(()=>svc.changeListingStatus('owner',pid,{status:'published'}),/must be reviewed/);
 }
});
test('A1: letter case, spacing and other listing fields reset nothing',async()=>{
 const {pid,listing}=await published();
 for(const change of [{address:listing.address.toUpperCase().replaceAll(' ','  ')},{address:listing.address.replace(', ',' ,')},{unitDetails:listing.unitDetails.toLowerCase().replace('-',' - ')},{rent:3000,description:'A freshly described two-bedroom residence.',furnishing:'unfurnished'}]){
  const r=await svc.saveListing('owner',pid,{...listing,...change});assert.equal((r as any).reviewReset,false);const row=await state(pid);assert.equal(row.claim_status,'document_reviewed');assert.equal(row.listing_status,'published');assert.equal(row.location_status,'submitted');
 }
 // Moving a space between digits makes a different number, so it is not "spacing alone".
 const moved=await svc.saveListing('owner',pid,{...listing,address:listing.address.replace(/^(\d)(\d+)/,'$1 $2')});assert.equal((moved as any).reviewReset,true);
});
test('A1: past decisions stay in history with the address they applied to',async()=>{
 const {pid,listing}=await listed();await svc.saveListing('owner',pid,{...listing,address:'10 Jalan Berbeza, Shah Alam'});
 const {decisions}=await review.details('owner',pid);assert.equal(decisions.length,2);assert.ok(decisions.every((d:any)=>d.address===listing.address&&d.unit_details===listing.unitDetails));
});
test('A1: a decision made from an outdated screen is refused',async()=>{
 const {pid,listing}=await listed(),seen=(await review.details('reviewer',pid)).claim.revision;
 await svc.saveListing('owner',pid,{...listing,address:'11 Jalan Berbeza, Shah Alam'});await review.submit('owner',pid);
 await assert.rejects(()=>review.decide('reviewer',pid,{checkType:'ownership',decision:'document_reviewed',reason,revision:seen}),/changed since you opened/);
});
test('A2: an agent needs both the registration and the owner’s authorization',async()=>{
 const p=await svc.createProperty('owner',{label:'Agent home',address:'70 Jalan Ejen, Kuala Lumpur',kind:'Apartment',role:'registered_agent'});
 await evidence(p.id,'agent_registration');await assert.rejects(()=>review.submit('owner',p.id),/Owner authorization letter/);
 const list=(await review.details('owner',p.id) as any).requirements;assert.deepEqual(list.map((r:any)=>[r.label,r.state]),[['Agent registration','present'],['Owner authorization letter','missing']]);
 // Even a claim already marked submitted cannot be approved without the second document.
 await db.pg.query("UPDATE property_verifications SET review_status='submitted' WHERE property_id=$1",[p.id]);await assert.rejects(()=>decide(p.id,'rental_authority'),/Owner authorization letter/);
 await evidence(p.id,'owner_authorization');await review.submit('owner',p.id);assert.equal((await decide(p.id,'rental_authority')).status,'document_reviewed');
});
test('A2: a quarantined PDF does not count as a document',async()=>{
 const p=await svc.createProperty('owner',{label:'Agent PDF home',address:'71 Jalan Ejen, Kuala Lumpur',kind:'Apartment',role:'registered_agent'});await evidence(p.id,'agent_registration');
 await review.uploadEvidence('owner',p.id,{category:'owner_authorization',filename:'letter.pdf',contentBase64:Buffer.from('%PDF-1.4 synthetic').toString('base64'),syntheticOnly:true});
 assert.equal((await review.details('owner',p.id) as any).requirements[1].state,'held');await assert.rejects(()=>review.submit('owner',p.id),/Owner authorization letter/);
});
async function flagged(){const x=await listed();await svc.confirmLocation('owner',x.pid,{...pin,placeId:`place-${20000+unit}`});const r=await svc.confirmLocation('owner',x.pid,{...pin,placeId:`place-${20000+unit}`,latitude:3.162});assert.equal(r.status,'under_review');return x}
const queue=async()=>await (review as any).listLocationQueue('reviewer') as any[];
const locate=(actor:string,pid:string,decision:string,revision:number,why=reason)=>(review as any).decideLocation(actor,pid,{decision,reason:why,revision});
test('A3: a flagged location reaches the reviewer with its warnings, places and previous pin',async()=>{
 const {pid,listing}=await flagged();const row=(await queue()).find(r=>r.property_id===pid);
 assert.ok(row.location_warnings.some((w:string)=>w.includes('moved more than 150 m')));assert.equal(row.address,listing.address);assert.equal(row.location_place_address,listing.address);assert.equal(Number(row.previous.latitude),3.159);
 await assert.rejects(()=>(review as any).listLocationQueue('other'),/Reviewer access/);assert.ok((await state(pid)).location_warnings.length);
});
test('A3: confirm unlocks publishing; a later pin starts the check again',async()=>{
 const {pid}=await flagged();await outside(pid);await assert.rejects(()=>svc.changeListingStatus('owner',pid,{status:'published'}),/location/i);const rev=(await queue()).find(r=>r.property_id===pid).location_revision;
 await assert.rejects(()=>locate('other',pid,'confirmed',rev),/Reviewer access/);await assert.rejects(()=>locate('reviewer',pid,'confirmed',rev,'short'));await assert.rejects(()=>locate('reviewer',pid,'confirmed',rev-1),/changed since you opened/);
 await locate('reviewer',pid,'confirmed',rev);assert.equal((await state(pid)).location_status,'evidence_confirmed');await svc.changeListingStatus('owner',pid,{status:'published'});
 await svc.confirmLocation('owner',pid,{...pin,placeId:`place-${20000+unit}`});const row=await state(pid);assert.equal(row.location_status,'under_review');assert.equal(row.listing_status,'paused');
});
test('A3: reject and correction carry the written reason back and block publishing',async()=>{
 for(const [decision,status] of [['rejected','rejected'],['correction_requested','correction_requested']]){
  const {pid}=await flagged();await locate('reviewer',pid,decision,(await queue()).find(r=>r.property_id===pid).location_revision,'The pin is on the wrong building.');
  const row=await state(pid);assert.equal(row.location_status,status);assert.equal(row.location_review_reason,'The pin is on the wrong building.');assert.ok(!(await queue()).some(r=>r.property_id===pid));await assert.rejects(()=>svc.changeListingStatus('owner',pid,{status:'published'}),/location/i);
 }
});
test('A3: a reviewer cannot decide on their own property',async()=>{
 const p=await svc.createProperty('reviewer',{label:'Reviewer home',address:'80 Jalan Sendiri, Kuala Lumpur',kind:'Apartment',role:'owner'});formatted='Somewhere else entirely, Ipoh';
 await svc.confirmLocation('reviewer',p.id,pin);assert.ok(!(await queue()).some(r=>r.property_id===p.id));await assert.rejects(()=>locate('reviewer',p.id,'confirmed',1),/own property/);
});
test('A4: published listings carry current photos, cover first, readable only while published',async()=>{
 const {pid}=await published();const add=async(color:string)=>(await review.uploadPhoto('owner',pid,{filename:'room.png',roomArea:'Room',contentBase64:(await sharp({create:{width:20,height:20,channels:3,background:color}}).png().toBuffer()).toString('base64'),syntheticOnly:true})).id as string;
 const [a,b,stale,removed]=[await add('#111111'),await add('#222222'),await add('#333333'),await add('#444444')];
 await review.photoAction('owner',b,{action:'cover'});await review.photoAction('owner',stale,{action:'stale'});await review.photoAction('owner',removed,{action:'remove'});
 const row=(await new HomeSearchService(db.pg).list('other')).find((l:any)=>l.id===pid);assert.deepEqual(row.photos.map((p:any)=>p.id).filter((id:string)=>[a,b,stale,removed].includes(id)),[b,a]);assert.ok(!('photo_urls' in row));
 assert.ok((await review.photoBytes('other',a)).bytes.length);for(const id of [stale,removed])await assert.rejects(()=>review.photoBytes('other',id));
 for(const status of ['paused','withdrawn']){await svc.changeListingStatus('owner',pid,{status});await assert.rejects(()=>review.photoBytes('other',a));assert.ok((await review.photoBytes('owner',a)).bytes.length)}
});
