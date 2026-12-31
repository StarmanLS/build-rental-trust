import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import {malaysiaToday} from './dates';
import {DomainError} from './domain';
import {sharedStatuses} from './lifecycle';
import {cleanImage} from './slip-reader';
import type {DatabasePort,QueryPort} from './db';
const uuid=z.string().uuid();
const base={label:z.string().trim().min(2).max(100),note:z.string().trim().max(1000)};
const item=z.discriminatedUnion('kind',[
 z.object({...base,kind:z.literal('condition'),condition:z.enum(['good','wear','damaged','not_checked'])}).strict(),
 z.object({...base,kind:z.literal('keys'),quantity:z.number().int().min(0).max(100)}).strict(),
 z.object({...base,kind:z.literal('meter'),reading:z.number().finite().min(0).max(1e12),unit:z.enum(['kWh','m³'])}).strict()
]);
const input=z.object({phase:z.enum(['move_in','move_out']),observedOn:z.string().date(),baselineId:uuid.optional(),items:z.array(item).min(1).max(50),syntheticOnly:z.literal(true)}).strict();
/** The move-in record this tenancy starts from: its own latest one or, after a renewal, the one from the earlier period. */
export async function moveInFor(tx:QueryPort,tid:string){return (await tx.query("WITH RECURSIVE line AS (SELECT $1::uuid id,0 n UNION ALL SELECT r.tenancy_id,line.n+1 FROM renewals r JOIN line ON r.new_tenancy_id=line.id) SELECT h.* FROM handovers h JOIN line ON line.id=h.tenancy_id WHERE h.phase='move_in' ORDER BY line.n,h.version DESC LIMIT 1",[tid])).rows[0]}
/** Covers everything a person accepted. Any later change to the record would give a different result. */
export async function recordHash(tx:QueryPort,hid:string){return createHash('sha256').update((await tx.query("SELECT jsonb_build_object('tenancy',tenancy_id,'author',author_id,'phase',phase,'version',version,'on',to_char(observed_on,'YYYY-MM-DD'),'baseline',baseline_id,'items',items)::text x FROM handovers WHERE id=$1",[hid])).rows[0].x).digest('hex')}
/** Saves one unchangeable version. Call with the tenancy locked. */
export async function saveVersion(tx:QueryPort,actor:string,tid:string,x:{phase:string,observedOn:string,baselineId?:string|null,items:any[]}){
 if((await tx.query('SELECT 1 FROM handover_locks l JOIN handovers h ON h.id=l.handover_id WHERE h.tenancy_id=$1 AND h.phase=$2',[tid,x.phase])).rows.length)throw new DomainError(409,`Both of you accepted the ${x.phase==='move_in'?'move-in':'move-out'} record. It is locked and cannot be replaced.`);
 const version=Number((await tx.query('SELECT COALESCE(max(version),0)+1 version FROM handovers WHERE tenancy_id=$1 AND phase=$2',[tid,x.phase])).rows[0].version),hid=randomUUID(),items=x.items.map(i=>({...i,id:randomUUID()}));
 await tx.query('INSERT INTO handovers(id,tenancy_id,author_id,phase,version,observed_on,baseline_id,items) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[hid,tid,actor,x.phase,version,x.observedOn,x.baselineId||null,JSON.stringify(items)]);
 await tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,'Handover version recorded',`${x.phase==='move_in'?'Move-in':'Move-out'} v${version}: ${items.length} observations. Awaiting item responses; no liability or deduction inferred.`]);return {id:hid,version};
}
const relation=`(t.creator_id=$2 OR EXISTS(SELECT 1 FROM participants p WHERE p.tenancy_id=t.id AND p.user_id=$2))`;
export class HandoverService{
 constructor(private db:DatabasePort){}
 private async authorize(tx:QueryPort,actor:string,tid:string,phase?:string){const t=(await tx.query(`SELECT t.id,t.status FROM tenancies t WHERE t.id=$1 AND ${relation}${phase?' FOR UPDATE OF t':''}`,[tid,actor])).rows[0];if(!t)throw new DomainError(404,'Tenancy not available');const shared=(await tx.query('SELECT 1 FROM participants WHERE tenancy_id=$1',[tid])).rows.length;if(!shared||!sharedStatuses.includes(t.status))throw new DomainError(409,'Confirm the tenancy before recording a handover');if(phase&&!['mutually_confirmed','ending',...(phase==='move_out'?['completed']:[])].includes(t.status))throw new DomainError(409,t.status==='completed'?'This tenancy is complete. Only a move-out record can be added.':'This tenancy was cancelled. Its records stay readable, but new ones cannot be added.');}
 async list(actor:string,tid:string){uuid.parse(tid);await this.authorize(this.db,actor,tid);const reports=(await this.db.query('SELECT h.*,u.name author_name FROM handovers h JOIN auth_user u ON u.id=h.author_id WHERE h.tenancy_id=$1 ORDER BY h.created_at DESC,h.version DESC',[tid])).rows;const responses=(await this.db.query('SELECT r.*,u.name responder_name FROM handover_responses r JOIN handovers h ON h.id=r.handover_id JOIN auth_user u ON u.id=r.user_id WHERE h.tenancy_id=$1 ORDER BY r.created_at DESC,r.id',[tid])).rows;return {reports,responses};}
 async create(actor:string,tid:string,body:unknown){uuid.parse(tid);const x=input.parse(body);const today=malaysiaToday();if(x.observedOn>today)throw new DomainError(422,'Record an observation that has already taken place');if(x.phase==='move_out'&&!x.baselineId)throw new DomainError(422,'Select a move-in version for comparison');if(x.phase==='move_in'&&x.baselineId)throw new DomainError(422,'Move-in reports do not have a baseline');const labels=x.items.map(i=>`${i.kind}:${i.label.toLowerCase()}`);if(new Set(labels).size!==labels.length)throw new DomainError(422,'Give each item of the same type a distinct label');return this.db.transaction(async tx=>{
 await this.authorize(tx,actor,tid,x.phase);
 if(x.baselineId){const b=(await tx.query("SELECT id,observed_on FROM handovers WHERE id=$1 AND tenancy_id=$2 AND phase='move_in'",[x.baselineId,tid])).rows[0]||[await moveInFor(tx,tid)].find(m=>m?.id===x.baselineId);if(!b)throw new DomainError(404,'Move-in version not available for this tenancy');if(new Date(x.observedOn)<new Date(b.observed_on))throw new DomainError(422,'Move-out cannot precede the selected move-in observation');}
 return saveVersion(tx,actor,tid,x);});}
 async respond(actor:string,hid:string,body:unknown){
  uuid.parse(hid);const x=z.object({itemId:uuid,response:z.enum(['acknowledged','disputed']),note:z.string().trim().max(500).default(''),imageBase64:z.string().min(4).max(2796204).optional()}).strict().parse(body);if(x.response==='disputed'&&!x.note)throw new DomainError(422,'Explain the disagreement');
  if(x.imageBase64&&x.response!=='disputed')throw new DomainError(422,'A photo goes with a disagreement');
  const picture=x.imageBase64?(await this.forResponse(this.db,actor,hid,false),await cleanImage(x.imageBase64,'jpeg')):null;
  return this.db.transaction(async tx=>{
   const h=await this.forResponse(tx,actor,hid,true);if(!h.items.some((i:any)=>i.id===x.itemId))throw new DomainError(404,'Item not available in this version');
   const prior=(await tx.query('SELECT response,note FROM handover_responses WHERE handover_id=$1 AND item_id=$2 AND user_id=$3 ORDER BY created_at DESC,id DESC LIMIT 1',[hid,x.itemId,actor])).rows[0];if(prior?.response===x.response&&prior?.note===x.note&&!picture)return {ok:true,replayed:true};
   if(h.locked)throw new DomainError(409,'Both of you accepted this record. It is locked and cannot change.');
   let photo:string|null=null;if(picture){photo=randomUUID();await tx.query('INSERT INTO handover_photos(id,tenancy_id,uploader_id,handover_id,sha256,image_base64) VALUES($1,$2,$3,$4,$5,$6)',[photo,h.tenancy_id,actor,hid,createHash('sha256').update(picture).digest('hex'),picture.toString('base64')])}
   await tx.query('INSERT INTO handover_responses(id,handover_id,item_id,user_id,response,note,photo_id,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,clock_timestamp())',[randomUUID(),hid,x.itemId,actor,x.response,x.note,photo]);
   await tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),h.tenancy_id,actor,'Handover item response',`${h.phase==='move_in'?'Move-in':'Move-out'} v${h.version}: ${x.response}. Earlier responses retained; this is not a liability decision.`]);
   return {ok:true,locked:await this.lockIfAgreed(tx,actor,h)};
  });
 }
 /** Accepts every item that this person has not disagreed with. */
 async accept(actor:string,hid:string){
  uuid.parse(hid);return this.db.transaction(async tx=>{
   const h=await this.forResponse(tx,actor,hid,true);if(h.locked)return {locked:true,left:0};
   if((await tx.query('SELECT 1 FROM handovers WHERE tenancy_id=$1 AND phase=$2 AND version>$3',[h.tenancy_id,h.phase,h.version])).rows.length)throw new DomainError(409,'A newer version was sent. Read and answer that one.');
   const last=await this.answers(tx,hid),open=h.items.filter((i:any)=>!last.has(i.id));
   if(open.length){await tx.query("INSERT INTO handover_responses(id,handover_id,item_id,user_id,response,note,created_at) SELECT gen_random_uuid(),$1,x::uuid,$2,'acknowledged','',clock_timestamp() FROM jsonb_array_elements_text($3::jsonb) x",[hid,actor,JSON.stringify(open.map((i:any)=>i.id))]);
    await tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),h.tenancy_id,actor,'Handover items accepted',`${h.phase==='move_in'?'Move-in':'Move-out'} v${h.version}: ${open.length} items.`])}
   return {locked:await this.lockIfAgreed(tx,actor,h),left:[...last.values()].filter(r=>r==='disputed').length};
  });
 }
 private async forResponse(tx:QueryPort,actor:string,hid:string,lock:boolean){
  const h=(await tx.query(`SELECT h.*,EXISTS(SELECT 1 FROM handover_locks l WHERE l.handover_id=h.id) locked FROM handovers h JOIN tenancies t ON t.id=h.tenancy_id WHERE h.id=$1 AND ${relation}${lock?' FOR UPDATE OF t':''}`,[hid,actor])).rows[0];
  if(!h)throw new DomainError(404,'Handover not available');if(h.author_id===actor)throw new DomainError(409,'The other party responds to your observations');
  if(lock)h.locked=!!(await tx.query('SELECT 1 FROM handover_locks WHERE handover_id=$1',[hid])).rows.length;return h;
 }
 private async answers(tx:QueryPort,hid:string){return new Map<string,string>((await tx.query('SELECT DISTINCT ON (item_id) item_id,response FROM handover_responses WHERE handover_id=$1 ORDER BY item_id,created_at DESC,id DESC',[hid])).rows.map(r=>[r.item_id,r.response]))}
 /** Locks only a real agreement: one person wrote the record and the other accepted every item in the newest version. */
 private async lockIfAgreed(tx:QueryPort,actor:string,h:any){
  const last=await this.answers(tx,h.id);if(!h.items.every((i:any)=>last.get(i.id)==='acknowledged')||(await tx.query('SELECT 1 FROM handovers WHERE tenancy_id=$1 AND phase=$2 AND version>$3',[h.tenancy_id,h.phase,h.version])).rows.length)return false;
  await tx.query('INSERT INTO handover_locks(handover_id,sha256) VALUES($1,$2)',[h.id,await recordHash(tx,h.id)]);
  await tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),h.tenancy_id,actor,'Handover record locked',`Both people accepted the ${h.phase==='move_in'?'move-in':'move-out'} record. It can no longer change.`]);return true;
 }
 async export(actor:string,tid:string){const data=await this.list(actor,tid);return {format:'rental-trust-handover-v1',exportedAt:new Date().toISOString(),tenancyId:tid,synthetic:true,scope:'Handover observations and responses only. Not a signature, assessment of liability or deposit settlement.',...data};}
}
