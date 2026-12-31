/** What makes a listing complete and safe to show. Shared by the form and the server. */
import {businessKinds} from './agreement-text';
import {checkText} from './review-text';
export type Photo={id:string,room_area:string,is_cover:boolean};
export const PHOTO_LIMIT=20,GOOD_PHOTOS=5,GOOD_WORDS=120;
export const isBusiness=(kind:string)=>(businessKinds as readonly string[]).includes(kind);
const several=(word:string,n:number)=>n>1?Array.from({length:n},(_,i)=>`${word} ${i+1}`):n===1?[word]:[];
/** The photos a visitor looks for, in the order they would walk through the place. */
export function roomsFor(p:{kind:string,bedrooms?:number|null,bathrooms?:number|null,parking?:number|null}){
 return isBusiness(p.kind)?['Outside','Entrance','Main area','Toilet']:['Outside','Living room','Kitchen',...several('Bedroom',Math.min(8,Number(p.bedrooms??1))),...several('Bathroom',Math.min(6,Number(p.bathrooms??1)))];
}
const low=(s:string)=>s.trim().toLowerCase();
/** Each photo belongs to one place. A name like "Main bedroom" fills the next free bedroom. */
export function photoTour(p:Parameters<typeof roomsFor>[0],photos:Photo[]){
 const rooms=roomsFor(p).map(name=>({name,photos:photos.filter(x=>low(x.room_area)===low(name)),asked:true})),left=photos.filter(x=>!rooms.some(r=>r.photos.includes(x)));
 for(const x of left){const base=rooms.find(r=>!r.photos.length&&low(x.room_area).includes(low(r.name).replace(/ \d+$/,'')));if(base)base.photos.push(x);else{const other=rooms.find(r=>!r.asked&&low(r.name)===low(x.room_area));if(other)other.photos.push(x);else rooms.push({name:x.room_area,photos:[x],asked:false})}}
 return rooms;
}
/** The home's name without its unit number. The full address is shared later, by the landlord. */
export const publicTitle=(label:string,kind:string)=>{const name=label.replace(/[\s,·–-]*(?:unit\s+|no\.?\s*)?[a-z]{0,2}-?\d{1,3}[a-z]?(?:[-/]\d{1,3}[a-z]?){1,2}\s*$/i,'').replace(/[\s,·–-]+[a-z]{1,2}-\d{1,3}\s*$/i,'').replace(/(\b(?:jalan|jln|lorong|persiaran|lebuh\w*)\b.*?)[\s,]+\d+[a-z]?$/i,'$1').trim();return !name||checkText(name).fix.length?kind:name};
/** Only the neighbourhood and city: no building number, street or postcode. */
export function publicArea(address:string,title=''){
 const parts=address.split(',').map(s=>s.trim().replace(/^\d{5}\s+/,'')).filter(s=>s&&!/^malaysia$/i.test(s)),plain=parts.filter(s=>!/\d/.test(s)&&!/^(?:jalan|jln|lorong|persiaran|lebuh\w*|street)\b/i.test(s)&&low(s)!==low(title));
 return plain.slice(-2).join(', ')||'Area not stated';
}
const blank=(v:unknown)=>v===null||v===undefined||v==='';
/** Contact details in public text are how most rental scams move people off a site, so they are never published. */
export function publicWords(p:any){
 const found=checkText([p.description,p.facilities,p.amenities].map(v=>v||'').join('\n'));
 return {stop:[...new Set(found.fix)],fair:found.concerns.includes('May mention a protected matter')};
}
export type Step={key:string,label:string,done:boolean,needed:boolean,hint:string,go:'photos'|'details'|'checks'};
export function listingSteps(p:any,today:string):{steps:Step[],done:number,ready:boolean}{
 const photos:Photo[]=p.photos||[],tour=photoTour(p,photos),missing=tour.filter(r=>r.asked&&!r.photos.length).map(r=>r.name.toLowerCase()),words=publicWords(p),filled=!blank(p.listing_rent_minor),date=String(p.available_on||'').slice(0,10);
 const s=(key:string,label:string,done:boolean,needed:boolean,go:Step['go'],hint:string):Step=>({key,label,done,needed,go,hint});
 const steps=[
  s('details','Rent, size and dates',filled,true,'details','Fill in every answer. Tenants skip homes with gaps.'),
  s('words','No contact details in the text',filled&&!words.stop.length,true,'details',words.stop.join(' ')||'Keep phone numbers, links and the exact address out of the text.'),
  s('papers','Documents reviewed',p.claim_status==='document_reviewed',true,'checks','A reviewer reads your proof that you can rent this place out.'),
  s('place','Location confirmed',p.latitude!=null&&['submitted','evidence_confirmed'].includes(p.location_status),true,'details','Choose the building on the map. Tenants see only the area.'),
  s('cover','A photo of the place',photos.length>0,true,'photos','Homes without a photo are not shown.'),
  s('five',`At least ${GOOD_PHOTOS} photos`,photos.length>=GOOD_PHOTOS,false,'photos',`You have ${photos.length}. The first five are seen most.`),
  s('rooms','Every room',!missing.length,false,'photos',`Still to photograph: ${missing.join(', ')}.`),
  s('story','A useful description',String(p.description||'').trim().length>=GOOD_WORDS,false,'details','Say what is nearby, how long the walk to the train is, and what makes it a good home.'),
  s('extras','What is included',!!(p.facilities||p.amenities),false,'details','List the furniture, appliances and building facilities.'),
  s('fresh','Move-in date is still ahead',filled&&date>=today,false,'details','The date has passed. Update it so people know the place is free.')];
 return {steps,done:steps.filter(x=>x.done).length,ready:steps.every(x=>x.done||!x.needed)};
}
export const reportReasons:Record<string,string>={not_theirs:'The person may not have the right to rent it out',wrong_photos:'The photos are not of this place',wrong_details:'The price or details are wrong',already_rented:'It is already rented',asked_for_money:'I was asked for money before a viewing',unfair_words:'The words shut out a group of people'};
/** 14:30 becomes 2:30 pm. */
export const clock12=(t:string)=>{const h=Number(t.slice(0,2));return `${h%12||12}:${t.slice(3)} ${h<12?'am':'pm'}`};
