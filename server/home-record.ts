import {useOf} from './agreement-text';
import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {malaysiaToday} from './dates';
import {DomainError} from './domain';
import {moveInFor,recordHash,saveVersion} from './handover';
import {recordPDF} from './home-record-pdf';
import {KEYS,METERS,homeTemplate,labelFor,missing,placeOf,sameItem} from './home-template';
import {cleanImage} from './slip-reader';
import {nameSQL,partySQL,tenancyFor,uuid,type Tenancy} from './tenancy-access';
const MAX_ITEMS=100,MAX_PHOTOS=6,text=(n:number)=>z.string().trim().max(n);
const shape=z.object({type:z.enum(['room','apartment','house','business']),bedrooms:z.number().int().min(0).max(8),bathrooms:z.number().int().min(0).max(8),furnished:z.enum(['none','part','full']),balcony:z.boolean(),yard:z.boolean()}).strict();
const starting=z.object({phase:z.enum(['move_in','move_out']),from:z.enum(['template','last_tenancy','correction']).default('template'),home:shape.optional()}).strict();
const changes=z.discriminatedUnion('do',[
 z.object({do:z.literal('set'),itemId:uuid,condition:z.enum(['good','wear','damaged']).optional(),note:text(1000).optional(),quantity:z.number().int().min(0).max(100).nullable().optional(),reading:z.number().finite().min(0).max(1e12).nullable().optional()}).strict(),
 z.object({do:z.literal('add'),kind:z.enum(['condition','keys']),area:z.string().trim().min(2,'Name the area').max(40),place:z.string().trim().min(2,'Name the item').max(50)}).strict(),
 z.object({do:z.literal('remove'),itemId:uuid}).strict(),
 z.object({do:z.literal('photo'),itemId:uuid,imageBase64:z.string().min(4).max(2796204)}).strict(),
 z.object({do:z.literal('remove_photo'),itemId:uuid,photoId:uuid}).strict()
]);
const phaseName=(p:string)=>p==='move_in'?'move-in':'move-out';
/** A photo record of the home, area by area. Built privately, shared once, and locked when both people accept it. */
export class HomeRecordService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 private may(t:Tenancy,phase:string){return ['mutually_confirmed','ending',...(phase==='move_out'?['completed']:[])].includes(t.status)}
 async view(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),base=await moveInFor(this.db,tid);
  const rows=(await this.db.query(`SELECT h.id,h.phase,h.version,h.baseline_id,h.items,h.author_id,h.created_at,to_char(h.observed_on,'YYYY-MM-DD') "on",${nameSQL('h.author_id')} author,l.sha256,l.locked_at FROM handovers h LEFT JOIN handover_locks l ON l.handover_id=h.id WHERE h.tenancy_id=$1 OR h.id=$2 ORDER BY h.created_at DESC,h.version DESC`,[tid,base?.id||null])).rows;
  const answers=(await this.db.query(`SELECT r.id,r.handover_id,r.item_id,r.response,r.note,r.photo_id "photoId",r.created_at at,${nameSQL('r.user_id')} name,r.user_id=$2 mine FROM handover_responses r WHERE r.handover_id=ANY($1::uuid[]) ORDER BY r.created_at DESC,r.id DESC`,[rows.map(r=>r.id),actor])).rows;
  const drafts=(await this.db.query('SELECT id,phase,items,author_id=$2 mine FROM handover_drafts WHERE tenancy_id=$1',[tid,actor])).rows,own=drafts.find(d=>d.mine),newest=(phase:string)=>rows.find(r=>r.phase===phase);
  const records=await Promise.all(rows.map(async r=>({id:r.id,phase:r.phase,version:r.version,on:r.on,author:r.author,mine:r.author_id===actor,sentAt:r.created_at,newest:newest(r.phase)?.id===r.id,fromEarlier:r.id===base?.id&&base.tenancy_id!==tid,lockedAt:r.locked_at,seal:r.sha256?.slice(0,12)||null,intact:!r.sha256||r.sha256===await recordHash(this.db,r.id),baselineId:r.baseline_id,
   items:r.items.map((i:any)=>({...i,answers:answers.filter(a=>a.handover_id===r.id&&a.item_id===i.id)}))})));
  const locked=(phase:string)=>records.some(r=>r.phase===phase&&r.lockedAt),canMoveIn=!locked('move_in')&&this.may(t,'move_in'),canMoveOut=!!base&&!records.some(r=>r.phase==='move_out'&&r.lockedAt)&&this.may(t,'move_out');
  return {side:t.side,label:t.label,business:useOf((await this.db.query('SELECT p.kind FROM tenancies t JOIN properties p ON p.id=t.property_id WHERE t.id=$1',[tid])).rows[0].kind)==='business',status:t.status,start:t.start,last:t.last,today:this.today(),canMoveIn,canMoveOut,records,preparing:drafts.filter(d=>!d.mine).map(d=>phaseName(d.phase)),
   copyable:canMoveIn&&!!(await this.lastList(this.db,actor,tid)),draft:own?{id:own.id,phase:own.phase,items:own.items.map((i:any)=>({...i,missing:missing(i),before:own.phase==='move_out'?base?.items.find((b:any)=>sameItem(b,i))||null:null}))}:null};
 }
 /** The same person's own list from the last tenancy of the same home. Names of places only: no photos, notes or people. */
 private async lastList(tx:QueryPort,actor:string,tid:string){return (await tx.query("SELECT h.items FROM handovers h JOIN tenancies o ON o.id=h.tenancy_id JOIN tenancies t ON t.id=$2 WHERE o.property_id=t.property_id AND o.id<>t.id AND h.author_id=$1 AND h.phase='move_in' ORDER BY h.created_at DESC LIMIT 1",[actor,tid])).rows[0]?.items as any[]|undefined}
 async start(actor:string,tid:string,body:unknown){
  const x=starting.parse(body);return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true);if(!this.may(t,x.phase))throw new DomainError(409,t.cancelled?'This tenancy was cancelled. Its records stay readable.':'This tenancy is complete. Only a move-out record can be added.');
   if((await tx.query('SELECT 1 FROM handover_drafts WHERE tenancy_id=$1 AND author_id=$2',[tid,actor])).rows.length)throw new DomainError(409,'You already started a record. Finish or delete it first.');
   const first=x.phase==='move_in'?await moveInFor(tx,tid):null;if((await tx.query('SELECT 1 FROM handover_locks l JOIN handovers h ON h.id=l.handover_id WHERE (h.tenancy_id=$1 AND h.phase=$2) OR h.id=$3',[tid,x.phase,first?.id||null])).rows.length)throw new DomainError(409,`Both of you accepted the ${phaseName(x.phase)} record. It is locked.`);
   const fresh=(i:any)=>({id:randomUUID(),kind:i.kind,...(i.area?{area:i.area}:{}),label:i.label,note:'',photos:[],...(i.kind==='condition'?{condition:'not_checked'}:i.kind==='keys'?{quantity:null}:{reading:null,unit:i.unit})});let items:any[];
   if(x.from==='correction'){
    const h=(await tx.query('SELECT id,items,author_id FROM handovers WHERE tenancy_id=$1 AND phase=$2 ORDER BY version DESC LIMIT 1',[tid,x.phase])).rows[0];if(!h||h.author_id!==actor)throw new DomainError(409,'Only the person who sent the newest version can correct it');
    const said=(await tx.query("SELECT DISTINCT ON (r.item_id) r.item_id,r.response,r.note,p.id,p.sha256,p.created_at at FROM handover_responses r LEFT JOIN handover_photos p ON p.id=r.photo_id WHERE r.handover_id=$1 ORDER BY r.item_id,r.created_at DESC,r.id DESC",[h.id])).rows;
    // The other person's words and photo come along, so the corrected version shows what they saw.
    items=h.items.map((i:any)=>{const s=said.find(a=>a.item_id===i.id&&a.response==='disputed');return {...i,id:randomUUID(),photos:[...(i.photos||[]),...(s?.id?[{id:s.id,sha256:s.sha256,at:new Date(s.at).toISOString(),by:t.side==='landlord'?'tenant':'landlord'}]:[])],...(s?{said:s.note}:{})}});
   }else if(x.phase==='move_out'){const b=await moveInFor(tx,tid);if(!b)throw new DomainError(409,'There is no move-in record to compare with');items=b.items.map(fresh)}
   else if(x.from==='last_tenancy'){const l=await this.lastList(tx,actor,tid);if(!l)throw new DomainError(404,'No earlier list for this home');items=l.map(fresh)}
   else{if(!x.home)throw new DomainError(422,'Describe the home first');items=homeTemplate(x.home).map(fresh)}
   const id=randomUUID();await tx.query('INSERT INTO handover_drafts(id,tenancy_id,author_id,phase,items) VALUES($1,$2,$3,$4,$5)',[id,tid,actor,x.phase,JSON.stringify(items)]);return {id,items:items.length};
  });
 }
 private async draft(tx:QueryPort,actor:string,did:string){
  uuid.parse(did);const none=()=>{throw new DomainError(404,'Record not available')},tid=(await tx.query('SELECT tenancy_id FROM handover_drafts WHERE id=$1 AND author_id=$2',[did,actor])).rows[0]?.tenancy_id;if(!tid)none();
  const t=await tenancyFor(tx,actor,tid,true).catch(none) as Tenancy,d=(await tx.query('SELECT * FROM handover_drafts WHERE id=$1',[did])).rows[0];if(!d)none();return {t,d};
 }
 async change(actor:string,did:string,body:unknown){
  const x=changes.parse(body);let jpeg:Buffer|null=null;if(x.do==='photo'){uuid.parse(did);if(!(await this.db.query('SELECT 1 FROM handover_drafts WHERE id=$1 AND author_id=$2',[did,actor])).rows.length)throw new DomainError(404,'Record not available');jpeg=await cleanImage(x.imageBase64,'jpeg')}
  return this.db.transaction(async tx=>{
   const {t,d}=await this.draft(tx,actor,did);if(!this.may(t,d.phase))throw new DomainError(409,'This tenancy no longer takes this record');let items=d.items as any[];
   if(x.do==='add'){
    if(items.length>=MAX_ITEMS)throw new DomainError(409,`A record can hold ${MAX_ITEMS} items`);const area=x.kind==='keys'?KEYS:x.area,label=x.kind==='keys'?x.place:labelFor(area,x.place),i={kind:x.kind,area,label};
    if([KEYS,METERS].includes(x.area)&&x.kind!=='keys')throw new DomainError(422,'Choose another area name');if(items.some(o=>sameItem(o,i)))throw new DomainError(409,'This item is already on the list');
    items=[...items,{id:randomUUID(),...i,note:'',photos:[],...(x.kind==='keys'?{quantity:null}:{condition:'not_checked'})}];
   }else{
    const i=items.find(v=>v.id===x.itemId);if(!i)throw new DomainError(404,'Item not available');
    if(x.do==='remove'){items=items.filter(v=>v!==i);await this.dropPhotos(tx,did,i.photos.map((p:any)=>p.id))}
    if(x.do==='set'){if(x.condition){if(i.kind!=='condition')throw new DomainError(422,'This item has no condition');i.condition=x.condition}if(x.note!==undefined)i.note=x.note;if(x.quantity!==undefined&&i.kind==='keys')i.quantity=x.quantity;if(x.reading!==undefined&&i.kind==='meter')i.reading=x.reading}
    if(x.do==='remove_photo'){i.photos=i.photos.filter((p:any)=>p.id!==x.photoId);await this.dropPhotos(tx,did,[x.photoId])}
    if(x.do==='photo'){
     const sha256=createHash('sha256').update(jpeg!).digest('hex');if(i.photos.length>=MAX_PHOTOS)throw new DomainError(409,`Each item can hold ${MAX_PHOTOS} photos`);
     if(items.some(v=>v.photos.some((p:any)=>p.sha256===sha256)))throw new DomainError(409,'This photo is already in the record. Take a new one.');
     // One photo cannot stand for both the start and the end of a tenancy.
     if(d.phase==='move_out'&&(await moveInFor(tx,t.id))?.items.some((v:any)=>v.photos?.some((p:any)=>p.sha256===sha256)))throw new DomainError(409,'This is a move-in photo. Take a new one.');
     const id=randomUUID(),at=(await tx.query('INSERT INTO handover_photos(id,tenancy_id,uploader_id,draft_id,sha256,image_base64) VALUES($1,$2,$3,$4,$5,$6) RETURNING created_at',[id,t.id,actor,did,sha256,jpeg!.toString('base64')])).rows[0].created_at;i.photos=[...i.photos,{id,sha256,at:new Date(at).toISOString(),by:t.side}];
    }
   }
   await tx.query('UPDATE handover_drafts SET items=$1,updated_at=clock_timestamp() WHERE id=$2',[JSON.stringify(items),did]);return {saved:true,ready:items.filter(i=>!missing(i)).length,total:items.length};
  });
 }
 private dropPhotos(tx:QueryPort,did:string,ids:string[]){return tx.query('DELETE FROM handover_photos WHERE id=ANY($1::uuid[]) AND draft_id=$2 AND handover_id IS NULL',[ids,did])}
 async discard(actor:string,did:string){return this.db.transaction(async tx=>{await this.draft(tx,actor,did);await tx.query('DELETE FROM handover_photos WHERE draft_id=$1 AND handover_id IS NULL',[did]);await tx.query('DELETE FROM handover_drafts WHERE id=$1',[did]);return {deleted:true}})}
 /** Sends the record to the other person. Nothing in it can be edited afterwards. */
 async share(actor:string,did:string,body:unknown){
  z.object({agree:z.literal(true,{error:'Confirm that the record is true'})}).strict().parse(body);
  return this.db.transaction(async tx=>{
   const {t,d}=await this.draft(tx,actor,did);if(!this.may(t,d.phase))throw new DomainError(409,'This tenancy no longer takes this record');if(!d.items.length)throw new DomainError(422,'Add at least one item');
   const gaps=d.items.filter(missing);if(gaps.length)throw new DomainError(422,`Still needed: ${gaps.slice(0,3).map((i:any)=>`${i.area?i.area+', ':''}${placeOf(i).toLowerCase()} (${missing(i)})`).join('; ')}${gaps.length>3?` and ${gaps.length-3} more`:''}. Remove anything this home does not have.`);
   const base=d.phase==='move_out'?await moveInFor(tx,t.id):null,on=this.today();if(d.phase==='move_out'&&!base)throw new DomainError(409,'There is no move-in record to compare with');
   const ids=d.items.flatMap((i:any)=>i.photos.map((p:any)=>p.id)),r=await saveVersion(tx,actor,t.id,{phase:d.phase,observedOn:on,baselineId:base?.id,items:d.items.map(({said,...i}:any)=>i)});
   await tx.query('UPDATE handover_photos SET handover_id=$1 WHERE id=ANY($2::uuid[]) AND handover_id IS NULL',[r.id,ids]);await tx.query('DELETE FROM handover_drafts WHERE id=$1',[did]);return r;
  });
 }
 /** A draft photo is seen only by the person who took it. A shared one is seen by both, and by a reviewer deciding a case about that item. */
 async photo(actor:string,pid:string){
  uuid.parse(pid);const p=(await this.db.query(`SELECT p.sha256,p.image_base64 FROM handover_photos p JOIN tenancies t ON t.id=p.tenancy_id WHERE p.id=$2 AND ((${partySQL('$1')} AND (p.uploader_id=$1 OR p.handover_id IS NOT NULL)) OR (p.handover_id IS NOT NULL AND EXISTS(SELECT 1 FROM reviewer_grants g WHERE g.user_id=$1) AND NOT ${partySQL('$1')} AND NOT EXISTS(SELECT 1 FROM claims k WHERE k.property_id=t.property_id AND k.user_id=$1)
   AND EXISTS(WITH RECURSIVE line AS (SELECT p.tenancy_id id UNION ALL SELECT r.new_tenancy_id FROM renewals r JOIN line ON r.tenancy_id=line.id WHERE r.new_tenancy_id IS NOT NULL) SELECT 1 FROM judge_cases c JOIN line ON line.id=c.tenancy_id JOIN handovers h ON h.id=p.handover_id CROSS JOIN LATERAL jsonb_array_elements(h.items) i WHERE c.status='person' AND lower(i->>'label')=lower(c.item) AND i->'photos' @> jsonb_build_array(jsonb_build_object('id',p.id::text)))))`,[actor,pid])).rows[0];
  if(!p)throw new DomainError(404,'Photo not available');const bytes=Buffer.from(p.image_base64,'base64');if(createHash('sha256').update(bytes).digest('hex')!==p.sha256)throw new DomainError(409,'This photo does not match its saved fingerprint');return bytes;
 }
 async pdf(actor:string,hid:string,preview:boolean){
  uuid.parse(hid);const tid=(await this.db.query(`SELECT t.id FROM handovers h JOIN tenancies t ON t.id=h.tenancy_id WHERE h.id=$2 AND ${partySQL('$1')}`,[actor,hid])).rows[0]?.id;if(!tid)throw new DomainError(404,'Record not available');
  const v=await this.view(actor,tid),r=v.records.find(x=>x.id===hid)!,before=v.records.find(x=>x.id===r.baselineId),ids=[...new Set([...r.items,...(before?.items||[])].flatMap((i:any)=>(i.photos||[]).map((p:any)=>p.id)))];
  const images=new Map<string,string>((await this.db.query('SELECT id,image_base64 FROM handover_photos WHERE id=ANY($1::uuid[])',[ids])).rows.map(p=>[p.id,p.image_base64]));
  const seal=(await this.db.query('SELECT sha256 FROM handover_locks WHERE handover_id=$1',[hid])).rows[0]?.sha256||null;
  return {name:`${phaseName(r.phase)}-record-v${r.version}.pdf`,bytes:await recordPDF({label:v.label,record:r,before,images,seal,preview})};
 }
}
