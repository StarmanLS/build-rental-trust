import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {DomainError} from './domain';
import {lastDay} from './lifecycle';
import type {NextStep} from './next-steps';
import {allSections,areaOf,DEFAULT_DAYS,stayLength,type Section} from './passport-rules';
import {checkText} from './review-text';
import {ReviewService} from './reviews';
import {nameSQL,uuid} from './tenancy-access';
type Row=Record<string,any>;
const sections=z.array(z.enum(allSections as [Section,...Section[]])).min(1,'Choose at least one part to share').transform(s=>allSections.filter(k=>s.includes(k)));
const shareInput=z.object({recipient:z.string().trim().min(2,'Say who this is for').max(80),purpose:z.string().trim().min(5,'Say why you are sharing it').max(200),sections,days:z.union([z.literal(7),z.literal(14),z.literal(30)]).default(DEFAULT_DAYS),requestId:uuid.optional()}).strict();
const openInput=z.object({token:z.string().regex(/^[0-9a-f]{64}$/).optional(),accept:z.boolean().optional()}).strict();
const digest=(s:string)=>createHash('sha256').update(s).digest('hex'),gone=()=>new DomainError(404,'This Passport is not available. Ask the person who shared it with you.');
const live='s.revoked_at IS NULL AND s.expires_at>$NOW',at=(n:number)=>live.replace('$NOW',`$${n}::timestamptz`);
/** An invitation that is still waiting, joined to the request made for it. */
const waiting="JOIN tenancies t ON t.id=q.tenancy_id AND t.creator_id=q.landlord_id AND t.status='invitation_sent' JOIN invitations i ON i.tenancy_id=t.id AND i.status='pending' AND i.expires_at>now()";
export class PassportService{
 private reviews:ReviewService;
 constructor(private db:DatabasePort,private baseURL:string,private signIn:{label:string,practice:boolean}={label:'Test sign-in',practice:true},private now:()=>Date=()=>new Date()){this.reviews=new ReviewService(db)}
 /** What a reader sees. The tenant's preview and every shared view come from here, so they cannot differ. */
 async contents(tenant:string,chosen:Section[]){
  const has=(s:Section)=>chosen.includes(s),out:Record<string,unknown>={};
  if(has('identity'))out.identity={name:(await this.db.query(`SELECT ${nameSQL('$1::text')} AS name`,[tenant])).rows[0].name,label:this.signIn.label,note:this.signIn.practice?'No real identity was checked.':''};
  if(has('history')||has('handover')){
   const rows=(await this.db.query(`SELECT t.id,p.address,p.kind,to_char(t.start_date,'YYYY-MM-DD') start,to_char(${lastDay},'YYYY-MM-DD') last,(SELECT r.tenancy_id FROM renewals r WHERE r.new_tenancy_id=t.id) renewed_from FROM tenancies t JOIN participants m ON m.tenancy_id=t.id JOIN properties p ON p.id=t.property_id WHERE m.user_id=$1 AND t.status='completed' ORDER BY t.start_date`,[tenant])).rows;
   if(has('history')){
    // A renewed tenancy is one stay, even though it has two agreements.
    const stays:{ids:string[],address:string,kind:string,start:string,last:string}[]=[];for(const r of rows){const same=stays.find(s=>s.ids.includes(r.renewed_from));if(same){same.ids.push(r.id);same.last=r.last}else stays.push({ids:[r.id],address:r.address,kind:r.kind,start:r.start,last:r.last})}
    out.history=stays.reverse().map(s=>({area:areaOf(s.address),kind:s.kind,length:stayLength(s.start,s.last),label:'Confirmed by both people'}));
   }
   if(has('handover')){
    const n=(await this.db.query(`SELECT h.phase,count(*)::int n FROM handovers h WHERE h.tenancy_id=ANY($1::uuid[]) AND NOT EXISTS(SELECT 1 FROM handovers v WHERE v.tenancy_id=h.tenancy_id AND v.phase=h.phase AND v.version>h.version) AND (EXISTS(SELECT 1 FROM handover_locks l WHERE l.handover_id=h.id) OR jsonb_array_length(h.items)<=(SELECT count(DISTINCT r.item_id) FROM handover_responses r WHERE r.handover_id=h.id)) GROUP BY h.phase`,[rows.map(r=>r.id)])).rows,of=(p:string)=>n.find(x=>x.phase===p)?.n||0;
    out.handover={moveIn:of('move_in'),moveOut:of('move_out')};
   }
  }
  if(has('reviews'))out.reviews=await this.reviews.forPassport(tenant);
  return out;
 }
 async preview(actor:string,body:unknown){return {sections:await this.contents(actor,z.object({sections}).strict().parse(body).sections),openedAt:this.now().toISOString()}}
 async mine(user:{id:string,email:string}){
  const now=this.now(),[full,shares,views,asks]=await Promise.all([this.contents(user.id,allSections),
   this.db.query(`SELECT s.*,${nameSQL('s.viewer_id')} viewer FROM passport_shares s WHERE s.tenant_id=$1 ORDER BY s.created_at DESC`,[user.id]),
   this.db.query('SELECT v.share_id,v.viewed_at FROM passport_views v JOIN passport_shares s ON s.id=v.share_id WHERE s.tenant_id=$1 ORDER BY v.viewed_at DESC',[user.id]),this.asks(user.email)]);
  return {record:full,openedAt:now.toISOString(),requests:asks,shares:shares.rows.map((s:Row)=>({id:s.id,recipient:s.recipient,purpose:s.purpose,sections:s.sections,createdAt:s.created_at,expiresAt:s.expires_at,state:s.revoked_at?'stopped':new Date(s.expires_at)<=now?'ended':'active',stoppedAt:s.revoked_at,viewer:s.accepted_at?s.viewer:null,views:views.rows.filter((v:Row)=>v.share_id===s.id).map((v:Row)=>v.viewed_at)}))};
 }
 private async asks(email:string){return (await this.db.query(`SELECT q.id,p.label,${nameSQL('q.landlord_id')} landlord,q.created_at FROM passport_requests q ${waiting} JOIN properties p ON p.id=t.property_id WHERE lower(i.email)=lower($1) AND q.status='open' ORDER BY q.created_at`,[email])).rows}
 private event(tx:QueryPort,actor:string,action:string,detail:string){return tx.query('INSERT INTO events(id,actor_id,tenancy_id,action,detail) VALUES($1,$2,NULL,$3,$4)',[randomUUID(),actor,action,detail])}
 async share(user:{id:string,email:string},body:unknown){
  const x=shareInput.parse(body);if(checkText(x.recipient+'\n'+x.purpose).fix.some(f=>/threat|IC number/.test(f)))throw new DomainError(422,'Leave IC numbers and threats out of this');
  const id=randomUUID(),token=x.requestId?null:randomBytes(32).toString('hex'),now=this.now(),until=new Date(now.getTime()+x.days*864e5);
  return this.db.transaction(async tx=>{
   await tx.query('SELECT 1 FROM auth_user WHERE id=$1 FOR UPDATE',[user.id]);let viewer:string|null=null;
   if(x.requestId){const q=(await tx.query(`SELECT q.id,q.landlord_id,q.status FROM passport_requests q ${waiting} WHERE q.id=$1 AND lower(i.email)=lower($2) FOR UPDATE OF q`,[x.requestId,user.email])).rows[0];if(!q||q.landlord_id===user.id)throw new DomainError(404,'This request is no longer available');if(q.status!=='open')throw new DomainError(409,'You have already answered this request');viewer=q.landlord_id;await tx.query("UPDATE passport_requests SET status='shared' WHERE id=$1",[q.id])}
   if((await tx.query(`SELECT count(*)::int n FROM passport_shares s WHERE s.tenant_id=$1 AND ${at(2)}`,[user.id,now])).rows[0].n>=10)throw new DomainError(409,'You have 10 active shares. Stop one first.');
   await tx.query('INSERT INTO passport_shares(id,tenant_id,request_id,recipient,purpose,sections,token_hash,created_at,expires_at,viewer_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[id,user.id,x.requestId||null,x.recipient,x.purpose,JSON.stringify(x.sections),token&&digest(token),now,until,viewer]);
   await this.event(tx,user.id,'Passport shared',`With ${x.recipient}, until ${until.toLocaleDateString('en-GB',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'long',year:'numeric'})}`);
   // The secret part follows the # sign, which browsers never send to a server.
   return {id,link:token?`${this.baseURL}/passport?share=${id}#${token}`:null,expiresAt:until.toISOString()};
  });
 }
 async stop(actor:string,sid:string){
  uuid.parse(sid);return this.db.transaction(async tx=>{const s=(await tx.query('SELECT s.id,s.recipient,s.revoked_at FROM passport_shares s WHERE s.id=$1 AND s.tenant_id=$2 FOR UPDATE',[sid,actor])).rows[0];if(!s)throw new DomainError(404,'Share not available');if(!s.revoked_at){await tx.query('UPDATE passport_shares SET revoked_at=$2 WHERE id=$1',[sid,this.now()]);await this.event(tx,actor,'Passport sharing stopped',`With ${s.recipient}`)}return {stopped:true}});
 }
 /** Without acceptance this shows only who it is for and why. Acceptance ties the share to this account for good. */
 async open(actor:string,sid:string,body:unknown){
  if(!uuid.safeParse(sid).success)throw gone();const x=openInput.parse(body),now=this.now();
  const s=await this.db.transaction(async tx=>{
   const s=(await tx.query(`SELECT s.* FROM passport_shares s WHERE s.id=$1 AND ${at(2)} FOR UPDATE`,[sid,now])).rows[0];
   if(!s||(s.viewer_id?s.viewer_id!==actor:!x.token||digest(x.token)!==s.token_hash))throw gone();if(s.tenant_id===actor)throw new DomainError(409,'This is your own Passport. Use the preview to see it.');
   if(!s.accepted_at&&!x.accept)return s;
   if(!s.accepted_at)await tx.query('UPDATE passport_shares SET viewer_id=$2,accepted_at=$3 WHERE id=$1',[sid,actor,now]);
   await tx.query('INSERT INTO passport_views(id,share_id,viewer_id,viewed_at) VALUES($1,$2,$3,$4)',[randomUUID(),sid,actor,now]);return {...s,seen:true};
  });
  const about={id:s.id,recipient:s.recipient,purpose:s.purpose,expiresAt:s.expires_at};if(!s.seen)return {...about,needsAcceptance:true};
  return {...about,openedAt:now.toISOString(),sections:await this.contents(s.tenant_id,s.sections)};
 }
 /** Lets an open page close itself when the tenant stops sharing. It is not counted as a view. */
 async live(actor:string,sid:string){if(!uuid.safeParse(sid).success||!(await this.db.query(`SELECT 1 FROM passport_shares s WHERE s.id=$1 AND s.viewer_id=$2 AND s.accepted_at IS NOT NULL AND ${at(3)}`,[sid,actor,this.now()])).rows.length)throw gone();return {live:true}}
 async received(actor:string){
  const now=this.now(),[shares,asked]=await Promise.all([
   this.db.query(`SELECT s.id,s.purpose,s.expires_at,${nameSQL('s.tenant_id')} tenant FROM passport_shares s WHERE s.viewer_id=$1 AND ${at(2)} ORDER BY s.created_at DESC`,[actor,now]),
   this.db.query(`SELECT t.id,p.label,q.created_at asked,EXISTS(SELECT 1 FROM passport_shares s WHERE s.request_id=q.id AND ${at(2)}) shared FROM tenancies t JOIN properties p ON p.id=t.property_id JOIN invitations i ON i.tenancy_id=t.id AND i.status='pending' AND i.expires_at>now() LEFT JOIN passport_requests q ON q.tenancy_id=t.id WHERE t.creator_id=$1 AND t.status='invitation_sent' ORDER BY p.label`,[actor,now])]);
  return {shares:shares.rows.map((s:Row)=>({id:s.id,tenant:s.tenant,purpose:s.purpose,expiresAt:s.expires_at})),invited:asked.rows.map((a:Row)=>({tenancyId:a.id,label:a.label,askedAt:a.asked,shared:a.shared}))};
 }
 /** One request for each invitation. The landlord is never told whether it was declined or not read. */
 async ask(actor:string,tid:string){
  uuid.parse(tid);return this.db.transaction(async tx=>{
   const t=(await tx.query("SELECT t.id,p.label FROM tenancies t JOIN properties p ON p.id=t.property_id WHERE t.id=$1 AND t.creator_id=$2 AND t.status='invitation_sent' AND EXISTS(SELECT 1 FROM invitations i WHERE i.tenancy_id=t.id AND i.status='pending' AND i.expires_at>now()) FOR UPDATE OF t",[tid,actor])).rows[0];if(!t)throw new DomainError(404,'You can ask a tenant while your invitation is waiting');
   if((await tx.query('INSERT INTO passport_requests(id,tenancy_id,landlord_id) VALUES($1,$2,$3) ON CONFLICT(tenancy_id) DO NOTHING RETURNING id',[randomUUID(),tid,actor])).rows.length)await tx.query('INSERT INTO events(id,actor_id,tenancy_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),actor,tid,'Passport asked for',t.label]);return {asked:true};
  });
 }
 async decline(user:{email:string},qid:string){uuid.parse(qid);const r=await this.db.query(`UPDATE passport_requests SET status='declined' WHERE id=$1 AND status='open' AND id IN (SELECT q.id FROM passport_requests q ${waiting} WHERE lower(i.email)=lower($2)) RETURNING id`,[qid,user.email]);if(!r.rows.length)throw new DomainError(404,'This request is no longer available');return {declined:true}}
 async notices(user:{id:string,email:string}):Promise<NextStep[]>{return (await this.asks(user.email)).map((q:Row)=>({kind:'response' as const,workspace:'tenant' as const,page:'Passport',title:'Answer a Passport request',detail:`${q.landlord} · ${q.label}`}))}
}
