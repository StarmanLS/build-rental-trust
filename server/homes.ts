import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {DomainError,publishedListing,rentedUntil} from './domain';
import {malaysiaToday} from './dates';
import {checkText} from './review-text';
import {publicArea,publicTitle,reportReasons} from './listing-guide';
const uuid=z.string().uuid(),reasons=Object.keys(reportReasons) as [string,...string[]];
/** Homes that signed-in people can look at. The exact address and pin are never in these answers. */
export class HomeSearchService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 async list(actor:string,only?:string){
  const rows=(await this.db.query(`SELECT p.id,p.label,p.address,p.kind,l.rent_minor,l.security_deposit_minor,l.other_charges_minor,l.bedrooms,l.bathrooms,l.floor_area_sqm,l.furnishing,l.parking,l.occupancy_capacity,to_char(l.available_on,'YYYY-MM-DD') available_on,l.minimum_months,l.facilities,l.amenities,l.description,l.updated_at,l.location_status,l.rail_station,l.walk_distance_m,l.walk_time_min,(SELECT c.role FROM claims c WHERE c.property_id=p.id AND c.status='document_reviewed' LIMIT 1) offered_by,EXISTS(SELECT 1 FROM claims c WHERE c.property_id=p.id AND c.user_id=$1) mine,EXISTS(SELECT 1 FROM saved_homes s WHERE s.property_id=p.id AND s.user_id=$1) saved,EXISTS(SELECT 1 FROM listing_reports r WHERE r.property_id=p.id AND r.reporter_id=$1 AND r.status='open') reported,COALESCE((SELECT json_agg(json_build_object('id',f.id,'room_area',f.room_area,'is_cover',f.is_cover) ORDER BY f.is_cover DESC,f.sort_order,f.created_at) FROM property_photos f WHERE f.property_id=p.id AND f.removed_at IS NULL AND f.is_current),'[]'::json) photos FROM property_listings l JOIN properties p ON p.id=l.property_id WHERE ${publishedListing} AND ${rentedUntil('$2')} IS NULL AND ($3::uuid IS NULL OR p.id=$3) ORDER BY l.updated_at DESC LIMIT 200`,[actor,this.today(),only??null])).rows;
  return rows.map(({label,address,photos,...x}:any)=>({...x,photos:photos.map((f:any)=>checkText(f.room_area).fix.length?{...f,room_area:'This place'}:f),title:publicTitle(label,x.kind),area:publicArea(address,publicTitle(label,x.kind))}));
 }
 async one(actor:string,pid:string){uuid.parse(pid);const x=(await this.list(actor,pid))[0];if(!x)throw new DomainError(404,'This home is no longer listed');return x}
 async save(actor:string,pid:string,body:unknown){
  const x=z.object({saved:z.boolean()}).strict().parse(body);uuid.parse(pid);
  if(!x.saved){await this.db.query('DELETE FROM saved_homes WHERE user_id=$1 AND property_id=$2',[actor,pid]);return {saved:false}}
  await this.one(actor,pid);await this.db.query('INSERT INTO saved_homes(user_id,property_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[actor,pid]);return {saved:true};
 }
 /** Homes this person saved that are no longer listed, by title only, so a saved home does not just vanish. */
 async gone(actor:string){const live=new Set((await this.list(actor)).map((h:any)=>h.id));return (await this.db.query('SELECT p.id,p.label,p.kind FROM saved_homes s JOIN properties p ON p.id=s.property_id WHERE s.user_id=$1 ORDER BY s.created_at DESC',[actor])).rows.filter(r=>!live.has(r.id)).map(r=>({id:r.id,title:publicTitle(r.label,r.kind)}))}
 async report(actor:string,pid:string,body:unknown){
  const x=z.object({reason:z.enum(reasons),note:z.string().trim().max(500).default('')}).strict().parse(body),home=await this.one(actor,pid);
  if(home.mine)throw new DomainError(409,'This is your own listing');if(checkText(x.note).fix.some(f=>/IC number|threat/.test(f)))throw new DomainError(422,'Leave out IC numbers and threats');
  return this.db.transaction(async tx=>{
   await tx.query('SELECT id FROM auth_user WHERE id=$1 FOR UPDATE',[actor]);const open=(await tx.query("SELECT property_id FROM listing_reports WHERE reporter_id=$1 AND status='open'",[actor])).rows;
   if(open.some(r=>r.property_id===pid))throw new DomainError(409,'You already reported this home. A reviewer will look at it.');if(open.length>=10)throw new DomainError(429,'You have 10 reports waiting. Please let a reviewer look at them first.');
   await tx.query('INSERT INTO listing_reports(id,property_id,reporter_id,reason,note) VALUES($1,$2,$3,$4,$5)',[randomUUID(),pid,actor,x.reason,x.note]);return {reported:true};
  });
 }
 private async reviewer(q:QueryPort,actor:string){if(!(await q.query('SELECT 1 FROM reviewer_grants WHERE user_id=$1',[actor])).rows.length)throw new DomainError(403,'Reviewer access required')}
 /** Open reports, and listings already held back. A reviewer never sees reports on their own home or by themselves. */
 async queue(actor:string){await this.reviewer(this.db,actor);return (await this.db.query(`SELECT r.id,r.reason,r.note,r.status,r.decision_reason,r.created_at,p.id property_id,p.label,p.address,l.listing_status,l.description FROM listing_reports r JOIN properties p ON p.id=r.property_id JOIN property_listings l ON l.property_id=p.id WHERE r.status IN ('open','held') AND r.reporter_id<>$1 AND NOT EXISTS(SELECT 1 FROM claims c WHERE c.property_id=p.id AND c.user_id=$1) ORDER BY r.status DESC,r.created_at LIMIT 100`,[actor])).rows}
 async decide(actor:string,rid:string,body:unknown){
  uuid.parse(rid);const x=z.object({decision:z.enum(['no_problem','held','released']),reason:z.string().trim().min(10,'Write a reason of at least 10 characters').max(1000)}).strict().parse(body);
  return this.db.transaction(async tx=>{
   await this.reviewer(tx,actor);const pid=(await tx.query('SELECT property_id FROM listing_reports WHERE id=$1',[rid])).rows[0]?.property_id;if(!pid)throw new DomainError(404,'Report not found');
   // The listing is locked first, in the same order as publishing, so a hold and a publish cannot cross.
   await tx.query('SELECT 1 FROM property_listings WHERE property_id=$1 FOR UPDATE',[pid]);const r=(await tx.query('SELECT * FROM listing_reports WHERE id=$1 FOR UPDATE',[rid])).rows[0];
   if(r.reporter_id===actor||(await tx.query('SELECT 1 FROM claims WHERE property_id=$1 AND user_id=$2',[pid,actor])).rows.length)throw new DomainError(403,'Another reviewer must decide this');
   if(x.decision==='released'?r.status!=='held':r.status!=='open')throw new DomainError(409,'This report was already decided. Reload the list.');
   await tx.query('UPDATE listing_reports SET status=$1,decided_by=$2,decision_reason=$3,decided_at=now() WHERE id=$4',[x.decision,actor,x.reason,rid]);
   if(x.decision==='held')await tx.query("UPDATE property_listings SET listing_status=CASE WHEN listing_status='published' THEN 'paused' ELSE listing_status END,updated_at=now() WHERE property_id=$1",[pid]);
   const owner=(await tx.query('SELECT user_id FROM claims WHERE property_id=$1 LIMIT 1',[pid])).rows[0]?.user_id;
   if(owner&&x.decision!=='no_problem')await tx.query('INSERT INTO events(id,actor_id,action,detail) VALUES($1,$2,$3,$4)',[randomUUID(),owner,x.decision==='held'?'Listing held by a reviewer':'Listing released by a reviewer',x.reason]);
   return {status:x.decision};
  });
 }
}
