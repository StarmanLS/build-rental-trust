// Homes to rent, added once to the story. Each one goes through the same steps a landlord and a reviewer use on screen.
// The buildings and their map positions are real (from the photographers' location notes). The units, prices and papers are made up.
import {randomUUID} from 'node:crypto';
import {malaysiaToday} from '../server/dates';
import {RentalService} from '../server/domain';
import {addDays} from '../server/money-rules';
import {PropertyVerificationService} from '../server/property-verification';
import type {DatabasePort} from '../server/db';
import {VisitService} from '../server/visits';
import {buildings} from './demo-buildings';
const pins:Record<string,[number,number]>={'Vista Mutiara':[3.210755,101.648827],'Residensi Far East':[3.089655,101.693176],'Jalan Yau Tet Shin':[4.594067,101.083694]};
const flat={kind:'Condominium',buildingDetails:'',otherCharges:0,minimumMonths:12,facilities:'Swimming pool, Gym, Guarded entrance, Lift'};
const homes=[
 {by:'landlord',label:'Residensi Far East 18-1',in:21,rent:1750,securityDeposit:3500,bedrooms:3,bathrooms:2,floorAreaSqm:84,furnishing:'partly_furnished',parking:1,occupancyCapacity:5,amenities:'Fridge, Washing machine, Water heater, Kitchen cabinets',description:'A corner home with windows on two sides, so it stays bright and cool in the afternoon. Food courts and a wet market are a short walk away. Best for a family or friends who want three real bedrooms.'},
 {by:'agent',label:'Vista Mutiara 15-6',in:10,rent:1600,securityDeposit:3200,bedrooms:2,bathrooms:1,floorAreaSqm:68,furnishing:'fully_furnished',parking:1,occupancyCapacity:4,amenities:'Beds, Sofa, Fridge, Washing machine, Air conditioning, Water heater',description:'Ready to live in, with beds, a sofa and a full kitchen. The balcony faces away from the main road. Shops, a clinic and a bank are downstairs.'},
 {by:'agent',label:'Jalan Yau Tet Shin 24',in:30,rent:3200,securityDeposit:6400,bedrooms:0,bathrooms:1,floorAreaSqm:130,furnishing:'unfurnished',parking:0,occupancyCapacity:12,kind:'Shop lot',minimumMonths:24,facilities:'Loading at the back lane',amenities:'Roller shutter, Toilet, Three-phase power',description:'Ground-floor shop on a busy food street in the old town. It was last used as a café, so the water points and drainage are already in place. Public parking is across the road.'},
];
/** Adds the homes that are missing. Existing records are never changed. */
export async function addHomes(pg:DatabasePort,people:{landlord:string,agent:string,tenant?:string},photo:(label:string)=>Promise<string>,rooms:Record<string,[string,string][]>={}){
 const today=malaysiaToday(),service=new RentalService(pg,'http://localhost:5199',async placeId=>{const name=placeId.slice(9).replace(/_/g,' '),[latitude,longitude]=pins[name];return {id:placeId,formattedAddress:buildings[name],latitude,longitude}}),review=new PropertyVerificationService(pg);
 let reviewer=(await pg.query('SELECT user_id FROM reviewer_grants WHERE user_id<>ALL($1::text[]) ORDER BY user_id LIMIT 1',[[people.landlord,people.agent]])).rows[0]?.user_id;
 if(!reviewer){reviewer=randomUUID();await pg.query("INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,'Review team','review-team@example.invalid',true,now(),now())",[reviewer]);await pg.query('INSERT INTO reviewer_grants(user_id) VALUES($1)',[reviewer])}
 for(const {by,label,in:days,...details} of homes){
  const actor=by==='agent'?people.agent:people.landlord,building=label.replace(/ [\d-]+$/,''),address=buildings[building],x={...flat,...details,label,address,unitDetails:label.slice(building.length+1),availableOn:addDays(today,days)};
  if((await pg.query('SELECT 1 FROM properties p JOIN claims c ON c.property_id=p.id WHERE p.label=$1 AND c.user_id=$2',[label,actor])).rows.length)continue;
  const p=await service.createProperty(actor,{label,address,kind:x.kind,role:by==='agent'?'registered_agent':'owner'});await service.saveListing(actor,p.id,x);
  for(const [category,title] of by==='agent'?[['agent_registration','Agent registration'],['owner_authorization','Letter from the owner']]:[['land_title','Title document']])await review.uploadEvidence(actor,p.id,{category,filename:`${category}.txt`,contentBase64:Buffer.from(`${title} for ${label}`).toString('base64'),syntheticOnly:true});
  await review.submit(actor,p.id);for(const checkType of by==='agent'?['rental_authority']:['ownership','rental_authority'])await review.decide(reviewer,p.id,{checkType,decision:'document_reviewed',reason:'The names and address match the listing.'});
  const [latitude,longitude]=pins[building];await service.confirmLocation(actor,p.id,{placeId:'building-'+building.replace(/ /g,'_'),latitude,longitude,confirmed:true});
  for(const [roomArea,file] of [['Outside',label] as [string,string],...(rooms[label]||[])])await review.uploadPhoto(actor,p.id,{filename:'photo.jpg',roomArea,contentBase64:await photo(file),syntheticOnly:true});
  await service.changeListingStatus(actor,p.id,{status:'published'});
 }
 await addVisits(pg,people,today);
}
/** Keeps a few visiting times open, and plans one visit for the tenant. */
async function addVisits(pg:DatabasePort,people:{landlord:string,agent:string,tenant?:string},today:string){
 const visits=new VisitService(pg),ids:Record<string,string>={};
 for(const {by,label} of homes){
  const actor=by==='agent'?people.agent:people.landlord,pid=(await pg.query("SELECT p.id FROM properties p JOIN claims c ON c.property_id=p.id WHERE p.label=$1 AND c.user_id=$2",[label,actor])).rows[0]?.id;if(!pid)continue;ids[label]=pid;
  if((await pg.query('SELECT 1 FROM visit_times WHERE property_id=$1 AND on_date>$2::date',[pid,today])).rows.length)continue;
  await visits.addTimes(actor,pid,{times:[[2,'11:00'],[2,'15:00'],[3,'10:00'],[3,'17:30'],[5,'10:30'],[5,'14:00']].map(([days,at])=>({on:addDays(today,days as number),at}))});
 }
 const home=ids['Residensi Far East 18-1'];
 if(!home||!people.tenant||(await pg.query('SELECT 1 FROM visits WHERE tenant_id=$1',[people.tenant])).rows.length)return;
 const time=(await visits.open(people.tenant,home)).times[0];if(!time)return;
 await visits.ask(people.tenant,home,{on:time.on,at:time.at,note:'Two of us. We would like to see the kitchen.'});
 const visit=(await pg.query('SELECT id FROM visits WHERE tenant_id=$1',[people.tenant])).rows[0];await visits.answer(people.landlord,visit.id,{accept:true,text:'Meet me at the lobby, by the lift.'});
}
