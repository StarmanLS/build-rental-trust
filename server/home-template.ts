/** The list of places to photograph, built from a few facts about the home. Safe to use in the browser. */
export type HomeShape={type:'room'|'apartment'|'house'|'business',bedrooms:number,bathrooms:number,furnished:'none'|'part'|'full',balcony:boolean,yard:boolean};
export type TemplateItem={kind:'condition',area:string,label:string}|{kind:'keys',area:string,label:string}|{kind:'meter',area:string,label:string,unit:'kWh'|'m³'};
export const homeTypes={room:'A room',apartment:'Apartment or condo',house:'House',business:'Shop, office or warehouse'} as const;
export const furnishing={none:'Not furnished',part:'Partly furnished',full:'Fully furnished'} as const;
export const KEYS='Keys and access',METERS='Meters';
/** Labels carry the area, such as "Kitchen: sink and tap", so every one is different and move-out can be matched to move-in. */
export const labelFor=(area:string,place:string)=>`${area}: ${place}`;
export const placeOf=(i:{area?:string,label:string})=>{const s=i.area&&i.label.startsWith(i.area+': ')?i.label.slice(i.area.length+2):i.label;return s.charAt(0).toUpperCase()+s.slice(1)};
export function homeTemplate(h:HomeShape):TemplateItem[]{
 const out:TemplateItem[]=[],area=(name:string,...places:string[])=>{for(const p of places)out.push({kind:'condition',area:name,label:labelFor(name,p)})},many=(n:number,name:string)=>Array.from({length:n},(_,i)=>n===1?name:`${name} ${i+1}`);
 const bed=h.furnished==='full'?['bed and mattress','wardrobe']:[];
 if(h.type==='business'){
  area('Entrance','door and lock','shutter or gate','signboard space');area('Main area','walls and ceiling','floor','windows or shopfront','lights and sockets',...(h.furnished==='none'?[]:['counters and shelves']));
  for(const b of many(h.bedrooms,'Room'))area(b,'walls and floor','door and windows','lights and sockets');area('Safety','fire extinguisher','electricity box');
 }else if(h.type==='room')area('Room','door and lock','walls and floor','windows and curtains','lights, fan and sockets',...bed);
 else{
  area('Entrance','door and lock',...(h.type==='house'?['gate and porch']:[]));
  area('Living room','walls and ceiling','floor','windows and curtains','lights, fan and sockets',...(h.furnished==='full'?['sofa and tables','TV']:[]));
  area('Kitchen','cabinets and worktop','sink and tap','walls and floor',...(h.furnished==='none'?[]:['stove and hood','fridge']));
  for(const b of many(h.bedrooms,'Bedroom'))area(b,'walls and floor','windows and curtains','lights, fan and sockets',...bed);
 }
 for(const b of many(h.bathrooms,'Bathroom'))area(b,'toilet','sink and shower','walls and floor');
 if(h.furnished!=='none')area('Appliances','air conditioner',...(h.type==='business'?[]:['water heater']),...(h.type==='room'||h.type==='business'?[]:['washing machine']));
 if(h.balcony)area('Balcony','floor and railing');if(h.yard)area(h.type==='house'?'Garden or yard':h.type==='business'?'Yard or loading area':'Laundry yard','whole area');
 const keys=h.type==='room'?['Room keys','Front door keys']:h.type==='business'?['Front door keys','Shutter keys','Room keys']:['Front door keys','Room keys','Letterbox keys'];if(h.type==='apartment'||h.type==='business')keys.push('Access cards','Parking cards');if(h.type==='house')keys.push('Gate keys and remotes');
 for(const label of keys)out.push({kind:'keys',area:KEYS,label});
 if(h.type!=='room')out.push({kind:'meter',area:METERS,label:'Electricity',unit:'kWh'},{kind:'meter',area:METERS,label:'Water',unit:'m³'});
 return out;
}
/** What is still missing before a place counts as recorded. */
export function missing(i:any):string|null{
 if(i.kind==='keys')return typeof i.quantity==='number'?null:'count';if(i.kind==='meter')return typeof i.reading!=='number'?'reading':i.photos?.length?null:'photo';
 const need=[...(i.photos?.length?[]:['photo']),...(!i.condition||i.condition==='not_checked'?['condition']:[])];return need.length?need.join(' and '):null;
}
const rank:Record<string,number>={good:0,wear:1,damaged:2};
/** Compares a move-out item with the same item at move-in. It describes a difference, never who caused it. */
export function difference(before:any,now:any):'same'|'worse'|'better'|'changed'|'new'{
 if(!before)return 'new';if(now.kind==='keys')return now.quantity===before.quantity?'same':now.quantity<before.quantity?'worse':'changed';if(now.kind==='meter')return 'same';
 const a=rank[before.condition],b=rank[now.condition];return a===undefined||b===undefined?'changed':a===b?'same':b>a?'worse':'better';
}
export const sameItem=(a:any,b:any)=>a.kind===b.kind&&a.label.trim().toLowerCase()===b.label.trim().toLowerCase();
