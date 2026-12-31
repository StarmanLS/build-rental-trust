import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import sharp from 'sharp';
import type {DatabasePort,QueryPort} from './db';
import {DomainError,publishedListing} from './domain';
import {PHOTO_LIMIT} from './listing-guide';

const uuid=z.string().uuid();
const relationships=z.enum(['owner','authorized_landlord','registered_agent','property_manager','company_representative']);
const categories=z.enum(['land_title','strata_title','sale_purchase_agreement','official_land_search','owner_authorization','management_agreement','agent_registration','company_authorization','other']);
const checks=z.enum(['identity','ownership','rental_authority','overall']);
const decisions=z.enum(['under_review','more_information_required','document_reviewed','rejected','expired','suspended']);
const filename=z.string().trim().min(1).max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9 _().-]*$/);
const upload=z.object({category:categories,filename,contentBase64:z.string().min(4).max(2796204),syntheticOnly:z.literal(true)}).strict();
const photoUpload=z.object({filename,contentBase64:z.string().min(4).max(1398104),roomArea:z.string().trim().min(2).max(80),syntheticOnly:z.literal(true)}).strict();
const titles=['land_title','strata_title','sale_purchase_agreement','official_land_search'];
type Requirement={label:string,anyOf:string[]};
/** Documents needed before permission to rent can be submitted or approved. Every line must be met. */
export const authorityRequirements:Record<string,Requirement[]>={
 owner:[{label:'Proof of ownership',anyOf:titles}],
 authorized_landlord:[{label:'Owner authorization letter',anyOf:['owner_authorization']}],
 registered_agent:[{label:'Agent registration',anyOf:['agent_registration']},{label:'Owner authorization letter',anyOf:['owner_authorization']}],
 property_manager:[{label:'Property management agreement',anyOf:['management_agreement']}],
 company_representative:[{label:'Company authorization',anyOf:['company_authorization']}]
};
type EvidenceRow={category:string,file_state:string};
const checklist=(needed:Requirement[],rows:EvidenceRow[])=>needed.map(r=>{const files=rows.filter(e=>r.anyOf.includes(e.category));return {label:r.label,state:files.some(e=>e.file_state==='reviewable_text')?'present' as const:files.length?'held' as const:'missing' as const}});
const base64=(input:string,max:number)=>{const bytes=Buffer.from(input,'base64');if(!bytes.length||bytes.length>max||bytes.toString('base64')!==input)throw new DomainError(422,`Use a valid file up to ${max/1048576} MB`);return bytes};

export class PropertyVerificationService {
 constructor(private db:DatabasePort){}
 private async claimant(tx:QueryPort,actor:string,pid:string){if(!(await tx.query('SELECT 1 FROM claims WHERE property_id=$1 AND user_id=$2',[pid,actor])).rows.length)throw new DomainError(404,'Property not available');}
 private async reviewer(tx:QueryPort,actor:string,pid?:string){if(!(await tx.query('SELECT 1 FROM reviewer_grants WHERE user_id=$1',[actor])).rows.length)throw new DomainError(403,'Reviewer access required');if(pid&&(await tx.query('SELECT 1 FROM claims WHERE property_id=$1 AND user_id=$2',[pid,actor])).rows.length)throw new DomainError(403,'You cannot review your own property');}
 private async missing(tx:QueryPort,pid:string,needed:Requirement[]){const rows=(await tx.query('SELECT category,file_state FROM property_evidence WHERE property_id=$1',[pid])).rows as EvidenceRow[];return checklist(needed,rows).filter(r=>r.state!=='present').map(r=>r.label)}
 async isReviewer(actor:string){return !!(await this.db.query('SELECT 1 FROM reviewer_grants WHERE user_id=$1',[actor])).rows.length}
 async listQueue(actor:string){await this.reviewer(this.db,actor);return (await this.db.query(`SELECT v.*,p.label,p.address,u.name claimant_name FROM property_verifications v JOIN properties p ON p.id=v.property_id JOIN auth_user u ON u.id=v.claimant_id WHERE v.review_status<>'not_started' ORDER BY v.submitted_at DESC NULLS LAST LIMIT 100`)).rows}
 async details(actor:string,pid:string){uuid.parse(pid);const own=!!(await this.db.query('SELECT 1 FROM claims WHERE property_id=$1 AND user_id=$2',[pid,actor])).rows.length;if(!own)await this.reviewer(this.db,actor,pid);const claim=(await this.db.query('SELECT * FROM property_verifications WHERE property_id=$1',[pid])).rows[0]||(own?{relationship:(await this.db.query('SELECT role FROM claims WHERE property_id=$1 AND user_id=$2',[pid,actor])).rows[0].role,identity_status:'not_started',ownership_status:'not_started',rental_authority_status:'not_started',review_status:'not_started'}:null);const evidence=(await this.db.query('SELECT id,category,filename,mime_type,byte_size,sha256,file_state,created_at FROM property_evidence WHERE property_id=$1 ORDER BY created_at DESC',[pid])).rows;const decisions=(await this.db.query('SELECT d.id,d.check_type,d.decision,d.reason,d.created_at,d.address,d.unit_details,d.building_details,u.name reviewer_name FROM property_review_decisions d JOIN auth_user u ON u.id=d.reviewer_id WHERE d.property_id=$1 ORDER BY d.created_at DESC',[pid])).rows;const photos=(await this.db.query('SELECT id,filename,mime_type,byte_size,room_area,sort_order,is_cover,is_current,created_at FROM property_photos WHERE property_id=$1 AND removed_at IS NULL ORDER BY sort_order,created_at',[pid])).rows;return {claim,evidence,requirements:checklist(authorityRequirements[claim?.relationship]||[],evidence),decisions,photos,canReview:!own}}
 async saveRelationship(actor:string,pid:string,body:unknown){uuid.parse(pid);const x=z.object({relationship:relationships}).strict().parse(body);return this.db.transaction(async tx=>{await this.claimant(tx,actor,pid);const existing=(await tx.query('SELECT review_status FROM property_verifications WHERE property_id=$1 FOR UPDATE',[pid])).rows[0];if(existing?.review_status==='document_reviewed')throw new DomainError(409,'Contact a reviewer to change a reviewed claim');await tx.query(`INSERT INTO property_verifications(property_id,claimant_id,relationship) VALUES($1,$2,$3) ON CONFLICT(property_id) DO UPDATE SET relationship=$3,identity_status='not_started',ownership_status='not_started',rental_authority_status='not_started',review_status='not_started',updated_at=now()`,[pid,actor,x.relationship]);await tx.query("UPDATE claims SET status='unverified' WHERE property_id=$1 AND user_id=$2",[pid,actor]);return {relationship:x.relationship}})}
 async uploadEvidence(actor:string,pid:string,body:unknown){uuid.parse(pid);const x=upload.parse(body),bytes=base64(x.contentBase64,2097152);const pdf=x.filename.toLowerCase().endsWith('.pdf'),txt=x.filename.toLowerCase().endsWith('.txt');if(!pdf&&!txt)throw new DomainError(422,'Use a PDF or plain text file');if(pdf&&!bytes.subarray(0,5).equals(Buffer.from('%PDF-')))throw new DomainError(422,'Invalid PDF header');if(txt){try{const content=new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(content))throw Error()}catch{throw new DomainError(422,'Use plain UTF-8 text')}}const digest=createHash('sha256').update(bytes).digest('hex');return this.db.transaction(async tx=>{await this.claimant(tx,actor,pid);if((await tx.query('SELECT 1 FROM property_evidence WHERE property_id=$1 AND category=$2 AND sha256=$3',[pid,x.category,digest])).rows.length)throw new DomainError(409,'This evidence is already saved');const id=randomUUID();await tx.query('INSERT INTO property_evidence(id,property_id,uploader_id,category,filename,mime_type,byte_size,sha256,content_base64,file_state) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[id,pid,actor,x.category,x.filename,pdf?'application/pdf':'text/plain',bytes.length,digest,x.contentBase64,pdf?'quarantined':'reviewable_text']);await tx.query("UPDATE property_verifications SET identity_status='not_started',ownership_status='not_started',rental_authority_status='not_started',review_status='not_started',updated_at=now() WHERE property_id=$1",[pid]);await tx.query("UPDATE claims SET status='unverified' WHERE property_id=$1 AND user_id=$2",[pid,actor]);return {id,fileState:pdf?'quarantined':'reviewable_text'}})}
 async evidenceBytes(actor:string,did:string){uuid.parse(did);const row=(await this.db.query('SELECT e.* FROM property_evidence e WHERE e.id=$1',[did])).rows[0];if(!row)throw new DomainError(404,'Evidence not available');const own=!!(await this.db.query('SELECT 1 FROM claims WHERE property_id=$1 AND user_id=$2',[row.property_id,actor])).rows.length;if(!own)await this.reviewer(this.db,actor,row.property_id);if(row.file_state!=='reviewable_text')throw new DomainError(409,'Document is quarantined until a scanning service is available');return {filename:row.filename,bytes:Buffer.from(row.content_base64,'base64')}}
 async submit(actor:string,pid:string){uuid.parse(pid);return this.db.transaction(async tx=>{await this.claimant(tx,actor,pid);const v=(await tx.query('SELECT * FROM property_verifications WHERE property_id=$1 FOR UPDATE',[pid])).rows[0];if(!v)throw new DomainError(409,'Select your property relationship first');const missing=await this.missing(tx,pid,authorityRequirements[v.relationship]);if(missing.length)throw new DomainError(422,`Add a reviewable document before submitting: ${missing.join(' and ')}`);await tx.query("UPDATE property_verifications SET identity_status='not_started',ownership_status='not_started',rental_authority_status='not_started',review_status='submitted',submitted_at=now(),revision=revision+1,updated_at=now() WHERE property_id=$1",[pid]);return {status:'submitted'}})}
 async decide(actor:string,pid:string,body:unknown){uuid.parse(pid);const x=z.object({checkType:checks,decision:decisions,reason:z.string().trim().min(10).max(1000),revision:z.number().int().optional()}).strict().parse(body);return this.db.transaction(async tx=>{await this.reviewer(tx,actor,pid);const v=(await tx.query('SELECT * FROM property_verifications WHERE property_id=$1 FOR UPDATE',[pid])).rows[0];if(!v||v.review_status==='not_started')throw new DomainError(409,'Claim has not been submitted');if(x.revision!==undefined&&x.revision!==v.revision)throw new DomainError(409,'This claim changed since you opened it. Reload and check it again.');if(x.decision==='document_reviewed'){if(x.checkType==='overall')throw new DomainError(422,'Review the ownership and authority checks separately');if(x.checkType==='identity')throw new DomainError(422,'Identity verification requires a separate identity workflow');const missing=await this.missing(tx,pid,x.checkType==='ownership'?authorityRequirements.owner:authorityRequirements[v.relationship]);if(missing.length)throw new DomainError(422,`Evidence matching this check is required: ${missing.join(' and ')}`);}await tx.query('INSERT INTO property_review_decisions(id,property_id,reviewer_id,check_type,decision,reason,address,unit_details,building_details) SELECT $1,p.id,$3,$4,$5,$6,p.address,l.unit_details,l.building_details FROM properties p LEFT JOIN property_listings l ON l.property_id=p.id WHERE p.id=$2',[randomUUID(),pid,actor,x.checkType,x.decision,x.reason]);if(x.checkType==='overall')await tx.query('UPDATE property_verifications SET review_status=$1,updated_at=now() WHERE property_id=$2',[x.decision,pid]);else await tx.query(`UPDATE property_verifications SET ${x.checkType}_status=$1,review_status=CASE WHEN $1='document_reviewed' THEN review_status ELSE $1 END,updated_at=now() WHERE property_id=$2`,[x.decision,pid]);const updated=(await tx.query('SELECT * FROM property_verifications WHERE property_id=$1',[pid])).rows[0];const authority=updated.rental_authority_status==='document_reviewed';const ownership=updated.relationship!=='owner'||updated.ownership_status==='document_reviewed';const approved=x.decision==='document_reviewed'&&x.checkType!=='identity'&&authority&&ownership&&updated.review_status!=='rejected'&&updated.review_status!=='suspended'&&updated.review_status!=='expired';await tx.query("UPDATE claims SET status=$1 WHERE property_id=$2 AND user_id=$3",[approved?'document_reviewed':'unverified',pid,updated.claimant_id]);if(approved)await tx.query("UPDATE property_verifications SET review_status='document_reviewed' WHERE property_id=$1",[pid]);else if(x.decision!=='document_reviewed')await tx.query("UPDATE property_listings SET listing_status='paused' WHERE property_id=$1 AND listing_status='published'",[pid]);return {status:approved?'document_reviewed':x.decision}})}
 async listLocationQueue(actor:string){await this.reviewer(this.db,actor);return (await this.db.query(`SELECT l.property_id,p.label,p.address,l.unit_details,l.building_details,l.latitude,l.longitude,l.google_place_id,l.location_place_address,l.location_warnings,l.location_revision,l.location_checked_at,(SELECT row_to_json(h) FROM (SELECT address,latitude,longitude,google_place_id,status,recorded_at FROM property_location_history WHERE property_id=l.property_id AND latitude IS NOT NULL ORDER BY recorded_at DESC LIMIT 1) h) previous FROM property_listings l JOIN properties p ON p.id=l.property_id WHERE l.location_status='under_review' AND l.listing_status<>'withdrawn' AND NOT EXISTS(SELECT 1 FROM claims c WHERE c.property_id=l.property_id AND c.user_id=$1) ORDER BY l.location_checked_at LIMIT 100`,[actor])).rows}
 async decideLocation(actor:string,pid:string,body:unknown){
  uuid.parse(pid);const x=z.object({decision:z.enum(['confirmed','rejected','correction_requested']),reason:z.string().trim().min(10,'Write a reason of at least 10 characters').max(1000),revision:z.number().int()}).strict().parse(body);
  return this.db.transaction(async tx=>{
   await this.reviewer(tx,actor,pid);
   const property=(await tx.query('SELECT address FROM properties WHERE id=$1 FOR UPDATE',[pid])).rows[0],l=(await tx.query('SELECT * FROM property_listings WHERE property_id=$1 FOR UPDATE',[pid])).rows[0];
   if(!property||!l)throw new DomainError(404,'Location not available');
   if(l.location_revision!==x.revision)throw new DomainError(409,'This location changed since you opened it. Reload and check it again.');
   if(l.location_status!=='under_review')throw new DomainError(409,'This location is not waiting for a decision');
   await tx.query('INSERT INTO property_location_decisions(id,property_id,reviewer_id,decision,reason,address,latitude,longitude,google_place_id,warnings) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[randomUUID(),pid,actor,x.decision,x.reason,property.address,l.latitude,l.longitude,l.google_place_id,JSON.stringify(l.location_warnings)]);
   const status=x.decision==='confirmed'?'evidence_confirmed':x.decision;await tx.query('UPDATE property_listings SET location_status=$1,updated_at=now() WHERE property_id=$2',[status,pid]);
   return {status};
  });
 }
 async uploadPhoto(actor:string,pid:string,body:unknown){
  uuid.parse(pid);
  const x=photoUpload.parse(body),source=base64(x.contentBase64,1048576);
  const jpeg=source.length>3&&source[0]===255&&source[1]===216&&source[2]===255;
  const png=source.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const webp=source.subarray(0,4).toString()==='RIFF'&&source.subarray(8,12).toString()==='WEBP';
  const suffix=x.filename.toLowerCase();
  if(!(jpeg&&(suffix.endsWith('.jpg')||suffix.endsWith('.jpeg'))||png&&suffix.endsWith('.png')||webp&&suffix.endsWith('.webp')))throw new DomainError(422,'Filename and image format must match');
  let normalized:Buffer;
  try{
   const image=sharp(source,{limitInputPixels:20_000_000,failOn:'error'});
   const metadata=await image.metadata();
   if(!metadata.width||!metadata.height||metadata.pages&&metadata.pages>1)throw Error('Invalid image dimensions');
   // Re-encoding omits EXIF, GPS, comments and ancillary metadata.
   normalized=await image.rotate().webp({quality:82}).toBuffer();
  }catch{throw new DomainError(422,'Unable to process this image')}
  if(normalized.length>1048576)throw new DomainError(422,'Processed image exceeds 1 MB');
  const digest=createHash('sha256').update(normalized).digest('hex');
  const sourceDigest=createHash('sha256').update(source).digest('hex');
  return this.db.transaction(async tx=>{
   await this.claimant(tx,actor,pid);
   const n=Number((await tx.query('SELECT count(*) n FROM property_photos WHERE property_id=$1 AND removed_at IS NULL',[pid])).rows[0].n);
   if(n>=PHOTO_LIMIT)throw new DomainError(409,`You can keep ${PHOTO_LIMIT} photos. Remove one first.`);
   if((await tx.query('SELECT 1 FROM property_photos WHERE property_id=$1 AND (source_sha256=$2 OR sha256=$3)',[pid,sourceDigest,digest])).rows.length)throw new DomainError(409,'Photo already saved');
   const id=randomUUID();
   await tx.query('INSERT INTO property_photos(id,property_id,uploader_id,filename,mime_type,byte_size,sha256,source_sha256,content_base64,room_area,sort_order,is_cover) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[id,pid,actor,x.filename,'image/webp',normalized.length,digest,sourceDigest,normalized.toString('base64'),x.roomArea,n,n===0]);
   await tx.query('INSERT INTO property_photo_history(id,photo_id,actor_id,action,new_room_area) VALUES($1,$2,$3,$4,$5)',[randomUUID(),id,actor,'uploaded',x.roomArea]);
   return {id};
  });
 }
 async photoBytes(actor:string,id:string){uuid.parse(id);const row=(await this.db.query('SELECT * FROM property_photos WHERE id=$1 AND removed_at IS NULL',[id])).rows[0];if(!row)throw new DomainError(404,'Photo not available');const own=!!(await this.db.query('SELECT 1 FROM claims WHERE property_id=$1 AND user_id=$2',[row.property_id,actor])).rows.length;const shown=row.is_current&&(await this.db.query(`SELECT 1 FROM property_listings l JOIN properties p ON p.id=l.property_id WHERE p.id=$1 AND ${publishedListing}`,[row.property_id])).rows.length;const party=row.is_current&&(await this.db.query('SELECT 1 FROM tenancies t JOIN participants x ON x.tenancy_id=t.id WHERE t.property_id=$1 AND x.user_id=$2',[row.property_id,actor])).rows.length;if(!own&&!shown&&!party)await this.reviewer(this.db,actor,row.property_id);return {bytes:Buffer.from(row.content_base64,'base64'),mime:row.mime_type}}
 async photoAction(actor:string,id:string,body:unknown){
  uuid.parse(id);
  const x=z.object({action:z.enum(['cover','up','down','remove','stale','label']),roomArea:z.string().trim().min(2).max(80).optional()}).strict().parse(body);
  if(x.action==='label'&&!x.roomArea)throw new DomainError(422,'Enter a room or area label');
  return this.db.transaction(async tx=>{
   const photo=(await tx.query('SELECT * FROM property_photos WHERE id=$1 AND removed_at IS NULL FOR UPDATE',[id])).rows[0];
   if(!photo)throw new DomainError(404,'Photo not available');
   await this.claimant(tx,actor,photo.property_id);
   if(x.action==='remove')await tx.query('UPDATE property_photos SET removed_at=now(),is_cover=false WHERE id=$1',[id]);
   if(x.action==='stale')await tx.query('UPDATE property_photos SET is_current=false WHERE id=$1',[id]);
   if(x.action==='label')await tx.query('UPDATE property_photos SET room_area=$1 WHERE id=$2',[x.roomArea,id]);
   if(x.action==='cover'){
    if(!photo.is_current)throw new DomainError(409,'Outdated photos cannot be the cover');
    await tx.query('UPDATE property_photos SET is_cover=false WHERE property_id=$1',[photo.property_id]);
    await tx.query('UPDATE property_photos SET is_cover=true WHERE id=$1',[id]);
   }
   if(x.action==='up'||x.action==='down'){
    const rows=(await tx.query('SELECT id FROM property_photos WHERE property_id=$1 AND removed_at IS NULL ORDER BY sort_order,created_at',[photo.property_id])).rows;
    const i=rows.findIndex((r:any)=>r.id===id),j=i+(x.action==='up'?-1:1);
    if(j>=0&&j<rows.length){[rows[i],rows[j]]=[rows[j],rows[i]];for(let k=0;k<rows.length;k++)await tx.query('UPDATE property_photos SET sort_order=$1 WHERE id=$2',[k,rows[k].id]);}
   }
   if((x.action==='remove'||x.action==='stale')&&photo.is_cover){
    const next=(await tx.query('SELECT id FROM property_photos WHERE property_id=$1 AND removed_at IS NULL AND is_current=true ORDER BY sort_order LIMIT 1',[photo.property_id])).rows[0];
    if(next)await tx.query('UPDATE property_photos SET is_cover=true WHERE id=$1',[next.id]);
    if(x.action==='stale')await tx.query('UPDATE property_photos SET is_cover=false WHERE id=$1',[id]);
   }
   await tx.query('INSERT INTO property_photo_history(id,photo_id,actor_id,action,old_room_area,new_room_area) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),id,actor,x.action,photo.room_area,x.action==='label'?x.roomArea:photo.room_area]);
   return {ok:true};
  });
 }
}
