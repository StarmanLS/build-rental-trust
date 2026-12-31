import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {malaysiaToday} from './dates';
import {DomainError,publishedListing} from './domain';
import type {NextStep} from './next-steps';
import {AVERAGE_MINIMUM,COMMENT_LIMIT,REVIEW_WINDOW_DAYS,reportRules,topics,type About} from './review-questions';
import {checkText} from './review-text';
const uuid=z.string().uuid();
const comment=z.string().trim().max(COMMENT_LIMIT,`Keep the comment to ${COMMENT_LIMIT} characters`).default('');
const answers=(about:About)=>z.object(Object.fromEntries(topics[about].map(([key,label])=>[key,z.union([z.number().int().min(1).max(5),z.literal('na')],{error:`Answer “${label}”`})]))).strict();
const linked=z.enum(['handover','agreement','dispute']).nullable().default(null);
const person=(about:'landlord'|'tenant')=>z.object({answers:answers(about),rentAgain:z.enum(['yes','no','no_answer'],{error:'Answer “Would you rent with them again?”'}),comment,linkedRecord:linked}).strict();
const tenantForm=z.object({person:person('landlord'),property:z.object({answers:answers('property'),comment}).strict(),area:z.object({answers:answers('area'),comment}).strict().optional()}).strict();
const landlordForm=z.object({person:person('tenant')}).strict();
/** The last day to write, in Malaysia. Completion day plus the window. */
const lastDaySQL=`(t.closed_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date+${REVIEW_WINDOW_DAYS}`;
const partySQL=(n:string)=>`(t.creator_id=${n} OR EXISTS(SELECT 1 FROM participants m WHERE m.tenancy_id=t.id AND m.user_id=${n}))`;
const nameSQL=(u:string)=>`COALESCE(NULLIF((SELECT display_name FROM user_preferences WHERE user_id=${u}),''),(SELECT name FROM auth_user WHERE id=${u}))`;
const REMOVED='[removed by a moderator]';
type Tenancy={id:string,property_id:string,creator_id:string,label:string,tenant_id:string,last_day:string,published:string|null,side:'tenant'|'landlord',open:boolean};
export class ReviewService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 private async tenancy(tx:QueryPort,actor:string,tid:string):Promise<Tenancy>{
  uuid.parse(tid);
  // Submissions, decisions and publication all lock the tenancy first, so they happen one at a time.
  const t=(await tx.query(`SELECT t.id,t.property_id,t.creator_id,t.status,t.reviews_published_at published,to_char(${lastDaySQL},'YYYY-MM-DD') last_day,(SELECT label FROM properties WHERE id=t.property_id) label,(SELECT p.user_id FROM participants p WHERE p.tenancy_id=t.id LIMIT 1) tenant_id FROM tenancies t WHERE t.id=$1 AND ${partySQL('$2')} FOR UPDATE OF t`,[tid,actor])).rows[0];
  if(!t)throw new DomainError(404,'Tenancy not available');
  if(t.status!=='completed'||!t.tenant_id)throw new DomainError(409,'Only a tenancy that both people confirmed as complete can be reviewed');
  return {...t,side:t.creator_id===actor?'landlord':'tenant',open:!t.published&&this.today()<=t.last_day};
 }
 private screened(text:string){const c=checkText(text);if(c.fix.length)throw new DomainError(422,`Please change your comment. ${c.fix.join(' ')}`);return c.concerns}
 private async openCheck(tx:QueryPort,reviewId:string,target:string,author:string,concerns:string[],content:string){await tx.query("INSERT INTO review_cases(id,review_id,target,kind,opened_by,concerns,content) VALUES($1,$2,$3,'check',$4,$5,$6)",[randomUUID(),reviewId,target,author,JSON.stringify(concerns),content])}

 /** One submission per side. The tenant writes about the landlord side and the property together, in two separate records. */
 async submit(actor:string,tid:string,body:unknown){
  uuid.parse(tid);
  return this.db.transaction(async tx=>{
   const t=await this.tenancy(tx,actor,tid);if(!t.open)throw new DomainError(409,t.published?'These reviews are published and can no longer be changed':'The time to review this tenancy has ended');
   const form=t.side==='tenant'?tenantForm.parse(body):{...landlordForm.parse(body),property:null,area:undefined};
   if(form.person.linkedRecord){const table={handover:'handovers',agreement:'tenancy_documents',dispute:'tenancy_disputes'}[form.person.linkedRecord];if(!(await tx.query(`SELECT 1 FROM ${table} WHERE tenancy_id=$1 LIMIT 1`,[tid])).rows.length)throw new DomainError(422,'This tenancy has no record of that kind to link')}
   let relationship:string|null=null;
   if(t.side==='tenant'){
    const r=(await tx.query('SELECT c.role,(SELECT v.relationship FROM property_verifications v WHERE v.property_id=c.property_id AND v.claimant_id=c.user_id) detail FROM claims c WHERE c.property_id=$1 AND c.user_id=$2',[t.property_id,t.creator_id])).rows[0],kind=r?.detail||r?.role;
    relationship=kind==='owner'?'owner':kind==='registered_agent'?'agent':'manager';
   }
   const parts:[About,string|null,{answers:unknown,comment:string,rentAgain?:string,linkedRecord?:string|null}][]=[[t.side==='tenant'?'landlord':'tenant',t.side==='tenant'?t.creator_id:t.tenant_id,form.person]];
   if(form.property)parts.push(['property',null,form.property]);if(form.area)parts.push(['area',null,form.area]);
   for(const [about,subject,x] of parts){
    const concerns=this.screened(x.comment),status=concerns.length?'held':'cleared';
    const old=(await tx.query('SELECT id FROM reviews WHERE tenancy_id=$1 AND author_id=$2 AND about=$3',[tid,actor,about])).rows[0],id=old?.id||randomUUID();
    if(old)await tx.query("UPDATE review_cases SET status='superseded' WHERE review_id=$1 AND status='open'",[id]);
    await tx.query(`INSERT INTO reviews(id,tenancy_id,property_id,author_id,author_side,about,subject_id,relationship,answers,rent_again,comment,shown_comment,linked_record,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12,$13) ON CONFLICT(tenancy_id,author_id,about) DO UPDATE SET answers=EXCLUDED.answers,rent_again=EXCLUDED.rent_again,comment=EXCLUDED.comment,shown_comment=EXCLUDED.comment,linked_record=EXCLUDED.linked_record,status=EXCLUDED.status,relationship=COALESCE(reviews.relationship,EXCLUDED.relationship),updated_at=clock_timestamp()`,[id,tid,t.property_id,actor,t.side,about,subject,about==='landlord'?relationship:null,JSON.stringify(x.answers),x.rentAgain||null,x.comment,x.linkedRecord||null,status]);
    if(concerns.length)await this.openCheck(tx,id,'review',actor,concerns,x.comment);
   }
   await this.publishIfReady(tx,tid);
   // The answer never says whether the other person has written.
   return {saved:true};
  });
 }
 /** Call with the tenancy locked. Both sides appear together, or one side alone once the window has closed. */
 private async publishIfReady(tx:QueryPort,tid:string){
  const t=(await tx.query(`SELECT reviews_published_at published,to_char(${lastDaySQL},'YYYY-MM-DD') last_day FROM tenancies t WHERE id=$1`,[tid])).rows[0];if(t.published)return;
  const rows=(await tx.query("SELECT r.status,r.author_side,EXISTS(SELECT 1 FROM review_cases c WHERE c.review_id=r.id AND c.kind='appeal' AND c.status='open') appealing FROM reviews r WHERE r.tenancy_id=$1",[tid])).rows,closed=this.today()>t.last_day;
  if(!rows.length||rows.some(r=>r.status==='held'||r.appealing))return;
  if(!closed&&(new Set(rows.map(r=>r.author_side)).size<2||rows.some(r=>r.status!=='cleared')))return;
  await tx.query("UPDATE reviews SET status='published',published_at=now() WHERE tenancy_id=$1 AND status='cleared'",[tid]);
  await tx.query('UPDATE tenancies SET reviews_published_at=now() WHERE id=$1',[tid]);
  if(rows.some(r=>r.status==='cleared'))await tx.query("INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,NULL,'Reviews published','Each review is one person’s experience of this tenancy.')",[randomUUID(),tid]);
 }
 /** There is no timer. Anything due is published the moment someone opens a page that could show it. */
 async settle(){
  const due=(await this.db.query(`SELECT t.id FROM tenancies t WHERE t.status='completed' AND t.reviews_published_at IS NULL AND ${lastDaySQL}<$1::date AND EXISTS(SELECT 1 FROM reviews r WHERE r.tenancy_id=t.id) AND NOT EXISTS(SELECT 1 FROM reviews r WHERE r.tenancy_id=t.id AND r.status='held') LIMIT 200`,[this.today()])).rows;
  for(const {id} of due)await this.db.transaction(async tx=>{await tx.query('SELECT 1 FROM tenancies WHERE id=$1 FOR UPDATE',[id]);await this.publishIfReady(tx,id)});
 }

 private shown(r:any,extra:Record<string,unknown>={}){
  const visible=r.status==='published';
  return {id:r.id,about:r.about,author:r.author_name,relationship:r.relationship,status:r.status,publishedAt:r.published_at,beingChecked:r.checking,linkedRecord:visible&&!!r.linked_record,answers:visible?r.answers:null,rentAgain:visible?r.rent_again:null,comment:visible?r.shown_comment:null,reply:visible&&r.reply_status==='published'?{body:r.reply_body,at:r.reply_at}:null,...extra};
 }
 private select(where:string){return `SELECT r.*,${nameSQL('r.author_id')} author_name,${nameSQL('r.subject_id')} subject_name,p.label,t.creator_id,to_char(${lastDaySQL},'YYYY-MM-DD') last_day,y.status reply_status,y.shown_body reply_body,y.body reply_own,y.author_id reply_author,y.published_at reply_at,EXISTS(SELECT 1 FROM review_cases c WHERE c.review_id=r.id AND c.target='review' AND c.status='open') checking FROM reviews r JOIN tenancies t ON t.id=r.tenancy_id JOIN properties p ON p.id=r.property_id LEFT JOIN review_replies y ON y.review_id=r.id WHERE ${where} ORDER BY r.published_at DESC NULLS LAST,r.created_at DESC,r.id`}
 /** Averages stay hidden until there are enough reviews, and always come with their count. */
 private summary(rows:any[],about:About){
  const live=rows.filter(r=>r.status==='published'&&r.about===about),enough=live.length>=AVERAGE_MINIMUM;
  return {count:live.length,topics:enough?topics[about].map(([key,label])=>{const n=live.map(r=>r.answers[key]).filter(v=>typeof v==='number') as number[];return {key,label,answers:n.length,average:n.length>=AVERAGE_MINIMUM?Math.round(n.reduce((a,b)=>a+b,0)/n.length*10)/10:null}}):null,
   rentAgain:enough&&!['property','area'].includes(about)?{yes:live.filter(r=>r.rent_again==='yes').length,no:live.filter(r=>r.rent_again==='no').length}:null};
 }
 private async decisions(actor:string,ids:string[]){
  if(!ids.length)return [];
  // A person sees decisions on their own words, and decisions on reports they made. Never who moderated or who reported.
  return (await this.db.query(`SELECT c.id,c.review_id,c.target,c.kind,c.outcome,c.reason,c.decided_at,(c.kind<>'appeal' AND c.decided_at>=CASE c.target WHEN 'review' THEN r.updated_at ELSE y.created_at END AND NOT EXISTS(SELECT 1 FROM review_cases a WHERE a.appeal_of=c.id) AND c.id=(SELECT n.id FROM review_cases n WHERE n.review_id=c.review_id AND n.target=c.target AND n.status='decided' ORDER BY n.decided_at DESC LIMIT 1) AND ((c.kind='report' AND c.opened_by=$1 AND c.outcome<>'refuse') OR (c.outcome<>'allow' AND $1=CASE c.target WHEN 'review' THEN r.author_id ELSE y.author_id END))) can_appeal,EXISTS(SELECT 1 FROM review_cases a WHERE a.appeal_of=c.id AND a.status='open') appealing FROM review_cases c JOIN reviews r ON r.id=c.review_id LEFT JOIN review_replies y ON y.review_id=r.id WHERE c.review_id=ANY($2::uuid[]) AND c.status='decided' AND (c.opened_by=$1 OR $1=CASE c.target WHEN 'review' THEN r.author_id ELSE y.author_id END) ORDER BY c.decided_at`,[actor,ids])).rows;
 }
 async mine(actor:string){
  await this.settle();const today=this.today();
  const [open,rows]=await Promise.all([
   this.db.query(`SELECT t.id,p.label,CASE WHEN t.creator_id=$1 THEN 'landlord' ELSE 'tenant' END side,to_char(${lastDaySQL},'YYYY-MM-DD') last_day,${nameSQL(`CASE WHEN t.creator_id=$1 THEN (SELECT user_id FROM participants WHERE tenancy_id=t.id LIMIT 1) ELSE t.creator_id END`)} other_name,EXISTS(SELECT 1 FROM handovers h WHERE h.tenancy_id=t.id) handover,EXISTS(SELECT 1 FROM tenancy_documents d WHERE d.tenancy_id=t.id) agreement,EXISTS(SELECT 1 FROM tenancy_disputes d WHERE d.tenancy_id=t.id) dispute,EXISTS(SELECT 1 FROM reviews r WHERE r.tenancy_id=t.id AND r.author_id=$1) written FROM tenancies t JOIN properties p ON p.id=t.property_id WHERE t.status='completed' AND EXISTS(SELECT 1 FROM participants x WHERE x.tenancy_id=t.id) AND ${partySQL('$1')} AND t.reviews_published_at IS NULL AND ${lastDaySQL}>=$2::date ORDER BY t.closed_at`,[actor,today]).then(r=>r.rows),
   // Other people's words leave the database only after publication.
   this.db.query(this.select(`(r.author_id=$1 OR ((r.subject_id=$1 OR (r.about IN ('property','area') AND t.creator_id=$1)) AND r.status IN ('published','hidden')))`),[actor]).then(r=>r.rows)
  ]);
  const decisions=await this.decisions(actor,rows.map(r=>r.id)),reported=new Set((await this.db.query("SELECT review_id,target FROM review_cases WHERE kind='report' AND opened_by=$1",[actor])).rows.map(x=>x.review_id+x.target));
  const full=(r:any)=>({...this.shown(r),label:r.label,decisions:decisions.filter(d=>d.review_id===r.id),reported:reported.has(r.id+'review'),replyReported:reported.has(r.id+'reply')});
  const kinds=(t:any)=>(['handover','agreement','dispute'] as const).filter(k=>t[k]);
  const own=rows.filter(r=>r.author_id===actor),aboutMe=rows.filter(r=>r.author_id!==actor);
  const waitingIds=[...new Set(own.filter(r=>!r.published_at).map(r=>r.tenancy_id as string))];
  const done=(await this.db.query(`SELECT EXISTS(SELECT 1 FROM tenancies t WHERE t.status='completed' AND t.creator_id=$1) landlord,EXISTS(SELECT 1 FROM tenancies t JOIN participants m ON m.tenancy_id=t.id WHERE t.status='completed' AND m.user_id=$1) tenant`,[actor])).rows[0];
  return {today,completed:done,
   toWrite:open.filter(t=>!t.written).map(t=>({tenancyId:t.id,label:t.label,side:t.side,otherName:t.other_name,lastDay:t.last_day,linkable:kinds(t)})),
   waiting:waitingIds.map(tid=>{const parts=own.filter(r=>r.tenancy_id===tid&&!r.published_at),t=open.find(x=>x.id===tid);return {tenancyId:tid,label:parts[0].label,side:parts[0].author_side,otherName:parts.find(r=>r.subject_id)?.subject_name,lastDay:parts[0].last_day,canEdit:!!t,linkable:t?kinds(t):[],parts:parts.map(r=>({id:r.id,about:r.about,status:r.status,answers:r.answers,rentAgain:r.rent_again,comment:r.comment,shownComment:r.shown_comment,linkedRecord:r.linked_record,decisions:decisions.filter(d=>d.review_id===r.id)}))}}),
   aboutMe:aboutMe.map(r=>({...full(r),myReply:r.reply_author===actor?{body:r.reply_own,status:r.reply_status}:null,canReply:r.status==='published'&&(!r.reply_status||r.reply_status==='refused')})),
   written:own.filter(r=>r.published_at).map(r=>({...full(r),subject:r.subject_name,ownComment:r.comment})),
   summaries:{landlord:this.summary(aboutMe,'landlord'),tenant:this.summary(aboutMe,'tenant'),property:this.summary(aboutMe,'property'),area:this.summary(aboutMe,'area')}};
 }
 /** Reviews of the landlord side and of one property. Tenant reviews can never be reached from here. */
 private async publicView(propertyId:string,landlordId:string){
  await this.settle();
  const rows=(await this.db.query(this.select("(r.about='landlord' AND r.subject_id=$1 OR r.about IN ('property','area') AND r.property_id=$2) AND r.status='published'"),[landlordId,propertyId])).rows;
  const name=(await this.db.query(`SELECT ${nameSQL('$1::text')} AS name`,[landlordId])).rows[0].name;
  const completed=(await this.db.query("SELECT EXISTS(SELECT 1 FROM tenancies WHERE creator_id=$1 AND status='completed') AS yes",[landlordId])).rows[0].yes;
  return {name,completed,landlord:{summary:this.summary(rows,'landlord'),reviews:rows.filter(r=>r.about==='landlord').map(r=>this.shown(r))},property:{summary:this.summary(rows,'property'),reviews:rows.filter(r=>r.about==='property').map(r=>this.shown(r))},area:{summary:this.summary(rows,'area'),reviews:rows.filter(r=>r.about==='area').map(r=>this.shown(r))}};
 }
 async forListing(pid:string){
  uuid.parse(pid);const x=(await this.db.query(`SELECT (SELECT c.user_id FROM claims c WHERE c.property_id=p.id AND c.status='document_reviewed' LIMIT 1) landlord FROM property_listings l JOIN properties p ON p.id=l.property_id WHERE p.id=$1 AND ${publishedListing}`,[pid])).rows[0];
  if(!x?.landlord)throw new DomainError(404,'Listing not available');return this.publicView(pid,x.landlord);
 }
 /** Every published review about this tenant, for a reader outside those tenancies. No names, homes, dates of stay or linked records. */
 async forPassport(tenant:string){
  await this.settle();const rows=(await this.db.query(this.select("r.about='tenant' AND r.subject_id=$1 AND r.status='published'"),[tenant])).rows,legal=new Map((await this.db.query('SELECT id,name FROM auth_user WHERE id=ANY($1::text[])',[rows.map(r=>r.author_id)])).rows.map(u=>[u.id,u.name as string]));
  const clean=(text:string|null,r:any)=>[legal.get(r.author_id),r.author_name,r.label].filter((n):n is string=>!!n&&n.length>2).reduce((t,n)=>t?.split(n).join(n===r.label?'the home':'the landlord')??null,text);
  const checking=(await this.db.query("SELECT count(*)::int n FROM reviews WHERE about='tenant' AND subject_id=$1 AND status='hidden'",[tenant])).rows[0].n;
  return {summary:this.summary(rows,'tenant'),checking,reviews:rows.map(r=>({id:r.id,about:'tenant',publishedAt:r.published_at,answers:r.answers,rentAgain:r.rent_again,comment:clean(r.shown_comment,r),reply:r.reply_status==='published'?{body:clean(r.reply_body,r)}:null}))};
 }
 async forInvitation(user:{email:string},iid:string){
  uuid.parse(iid);const x=(await this.db.query("SELECT t.creator_id,t.property_id FROM invitations i JOIN tenancies t ON t.id=i.tenancy_id WHERE i.id=$1 AND lower(i.email)=lower($2) AND i.status='pending' AND i.expires_at>now()",[iid,user.email])).rows[0];
  if(!x)throw new DomainError(404,'Invitation not available');return this.publicView(x.property_id,x.creator_id);
 }

 /** Finds a published review this person may act on, and locks its tenancy. Anyone else gets the same "not available". */
 private async published(tx:QueryPort,actor:string,rid:string){
  uuid.parse(rid);const tid=(await tx.query('SELECT tenancy_id FROM reviews WHERE id=$1',[rid])).rows[0]?.tenancy_id;
  if(tid)await tx.query('SELECT 1 FROM tenancies WHERE id=$1 FOR UPDATE',[tid]);
  const r=tid&&(await tx.query(`SELECT r.*,t.creator_id FROM reviews r JOIN tenancies t ON t.id=r.tenancy_id WHERE r.id=$1 AND ${partySQL('$2')} AND r.status IN ('published','hidden')`,[rid,actor])).rows[0];
  if(!r)throw new DomainError(404,'Review not available');return r;
 }
 async reply(actor:string,rid:string,body:unknown){
  uuid.parse(rid);const x=z.object({body:z.string().trim().min(2,'Write your reply').max(COMMENT_LIMIT)}).strict().parse(body),concerns=this.screened(x.body);
  return this.db.transaction(async tx=>{
   const r=await this.published(tx,actor,rid);if(r.author_id===actor)throw new DomainError(403,'Only the person this review is about can reply');
   if(r.status!=='published')throw new DomainError(409,'This review is hidden while it is checked');
   const old=(await tx.query('SELECT id,status FROM review_replies WHERE review_id=$1',[rid])).rows[0];if(old&&old.status!=='refused')throw new DomainError(409,'You have already replied to this review');
   if(old&&(await tx.query("SELECT 1 FROM review_cases WHERE review_id=$1 AND target='reply' AND status='open'",[rid])).rows.length)throw new DomainError(409,'Your appeal is still being checked');
   const status=concerns.length?'held':'published';
   if(old)await tx.query("UPDATE review_replies SET body=$1,shown_body=$1,status=$2,created_at=clock_timestamp(),published_at=CASE WHEN $2='published' THEN now() END WHERE id=$3",[x.body,status,old.id]);
   else await tx.query("INSERT INTO review_replies(id,review_id,author_id,body,shown_body,status,published_at) VALUES($1,$2,$3,$4,$4,$5,CASE WHEN $5='published' THEN now() END)",[randomUUID(),rid,actor,x.body,status]);
   if(concerns.length)await this.openCheck(tx,rid,'reply',actor,concerns,x.body);return {status};
  });
 }
 async report(actor:string,rid:string,body:unknown){
  uuid.parse(rid);const x=z.object({target:z.enum(['review','reply']),rule:z.enum(reportRules.map(r=>r[0]) as [string,...string[]],{error:'Choose the rule it breaks'}),detail:z.string().trim().min(10,'Say what breaks the rule, in at least 10 characters').max(1000)}).strict().parse(body);
  return this.db.transaction(async tx=>{
   const r=await this.published(tx,actor,rid);const y=(await tx.query("SELECT * FROM review_replies WHERE review_id=$1 AND status='published'",[rid])).rows[0];
   if(x.target==='reply'&&!y)throw new DomainError(404,'Reply not available');if((x.target==='review'?r.author_id:y.author_id)===actor)throw new DomainError(409,'You cannot report your own words');
   if((await tx.query("SELECT 1 FROM review_cases WHERE review_id=$1 AND target=$2 AND kind='report' AND opened_by=$3",[rid,x.target,actor])).rows.length)throw new DomainError(409,'You have already reported this');
   await tx.query("INSERT INTO review_cases(id,review_id,target,kind,opened_by,concerns,detail,content) VALUES($1,$2,$3,'report',$4,$5,$6,$7)",[randomUUID(),rid,x.target,actor,JSON.stringify([reportRules.find(k=>k[0]===x.rule)![1]]),x.detail,x.target==='review'?r.shown_comment:y.shown_body]);
   // Private information and threats are hidden first and checked second. Everything else stays up, marked as being checked.
   const hide=['private_information','threat'].includes(x.rule);
   if(hide&&x.target==='review')await tx.query("UPDATE reviews SET status='hidden' WHERE id=$1",[rid]);if(hide&&x.target==='reply')await tx.query("UPDATE review_replies SET status='held' WHERE review_id=$1",[rid]);
   return {hidden:hide};
  });
 }
 async appeal(actor:string,cid:string,body:unknown){
  uuid.parse(cid);const x=z.object({reason:z.string().trim().min(10,'Say why the decision is wrong, in at least 10 characters').max(1000)}).strict().parse(body);
  return this.db.transaction(async tx=>{
   const c=await this.lockCase(tx,cid),d=c&&(await this.decisionsIn(tx,actor,c.review_id)).find(q=>q.id===cid);
   if(!d)throw new DomainError(404,'Decision not available');if(!d.can_appeal)throw new DomainError(409,'This decision cannot be appealed');
   await tx.query("INSERT INTO review_cases(id,review_id,target,kind,appeal_of,opened_by,concerns,detail,content) VALUES($1,$2,$3,'appeal',$4,$5,$6,$7,$8)",[randomUUID(),c.review_id,c.target,cid,actor,JSON.stringify(c.concerns),x.reason,c.content]);return {status:'open'};
  });
 }
 private decisionsIn(tx:QueryPort,actor:string,rid:string){return new ReviewService({...this.db,query:(s,p)=>tx.query(s,p)} as DatabasePort,this.today).decisions(actor,[rid])}
 private async lockCase(tx:QueryPort,cid:string){
  const found=(await tx.query('SELECT r.tenancy_id FROM review_cases c JOIN reviews r ON r.id=c.review_id WHERE c.id=$1',[cid])).rows[0];if(!found)return null;
  await tx.query('SELECT 1 FROM tenancies WHERE id=$1 FOR UPDATE',[found.tenancy_id]);
  return (await tx.query('SELECT c.*,r.tenancy_id,r.status review_status,r.published_at,t.reviews_published_at FROM review_cases c JOIN reviews r ON r.id=c.review_id JOIN tenancies t ON t.id=r.tenancy_id WHERE c.id=$1',[cid])).rows[0];
 }

 /** Cases this moderator may decide: never their own tenancy, and never an appeal against their own decision. */
 private allowed="EXISTS(SELECT 1 FROM reviewer_grants g WHERE g.user_id=$1) AND NOT (t.creator_id=$1 OR EXISTS(SELECT 1 FROM participants m WHERE m.tenancy_id=t.id AND m.user_id=$1) OR EXISTS(SELECT 1 FROM claims k WHERE k.property_id=t.property_id AND k.user_id=$1)) AND NOT EXISTS(SELECT 1 FROM review_cases a WHERE a.id=c.appeal_of AND a.decided_by=$1)";
 private async moderator(tx:QueryPort,actor:string){if(!(await tx.query('SELECT 1 FROM reviewer_grants WHERE user_id=$1',[actor])).rows.length)throw new DomainError(403,'Reviewer access required')}
 async queue(actor:string){
  await this.moderator(this.db,actor);
  return (await this.db.query(`SELECT c.id,c.kind,c.target,r.about,r.status review_status,c.concerns,CASE WHEN c.kind='check' THEN '' ELSE c.detail END detail,c.content,c.created_at,o.outcome earlier_outcome,o.reason earlier_reason FROM review_cases c JOIN reviews r ON r.id=c.review_id JOIN tenancies t ON t.id=r.tenancy_id LEFT JOIN review_cases o ON o.id=c.appeal_of WHERE c.status='open' AND ${this.allowed} ORDER BY (r.status='hidden') DESC,c.created_at LIMIT 100`,[actor])).rows;
 }
 async decide(actor:string,cid:string,body:unknown){
  uuid.parse(cid);const x=z.object({outcome:z.enum(['allow','redact','refuse']),reason:z.string().trim().min(10,'Write a reason of at least 10 characters').max(1000),redactions:z.array(z.string().min(1).max(1000)).max(20).default([])}).strict().parse(body);
  return this.db.transaction(async tx=>{
   await this.moderator(tx,actor);const c=await this.lockCase(tx,cid);if(!c)throw new DomainError(404,'Case not available');
   if(!(await tx.query(`SELECT 1 FROM review_cases c JOIN reviews r ON r.id=c.review_id JOIN tenancies t ON t.id=r.tenancy_id WHERE c.id=$2 AND ${this.allowed}`,[actor,cid])).rows.length)throw new DomainError(403,c.appeal_of?'A different moderator must decide this':'You cannot moderate a tenancy you are part of');
   if(c.status!=='open')throw new DomainError(409,'This case is no longer open. Reload the list.');
   // A moderator can take words out, visibly. They can never put words in.
   let text=c.content as string;
   if(x.outcome==='redact'){const cuts=x.redactions.map(s=>s.trim()).filter(Boolean).sort((a,b)=>b.length-a.length);if(!cuts.length)throw new DomainError(422,'Copy the exact words to remove');if(cuts.some(cut=>!text.includes(cut)))throw new DomainError(422,'The words to remove must match the text exactly');text=text.replace(new RegExp(cuts.map(cut=>cut.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g'),REMOVED)}
   await tx.query("UPDATE review_cases SET status='decided',outcome=$1,reason=$2,redactions=$3,decided_by=$4,decided_at=clock_timestamp() WHERE id=$5",[x.outcome,x.reason,JSON.stringify(x.outcome==='redact'?x.redactions:[]),actor,cid]);
   const others=(await tx.query("SELECT 1 FROM review_cases WHERE review_id=$1 AND target=$2 AND status='open' AND concerns::text<>'[]' AND kind='report' AND (concerns->>0)=ANY($3::text[])",[c.review_id,c.target,reportRules.slice(0,2).map(r=>r[1])])).rows.length>0;
   // Any other open case on these words carries on from this decision, so it cannot bring back what was just removed.
   if(x.outcome==='refuse')await tx.query("UPDATE review_cases SET status='superseded' WHERE review_id=$1 AND target=$2 AND status='open'",[c.review_id,c.target]);
   else await tx.query("UPDATE review_cases SET content=$3 WHERE review_id=$1 AND target=$2 AND status='open'",[c.review_id,c.target,text]);
   if(c.target==='reply'){const status=x.outcome==='refuse'?'refused':others?'held':'published';await tx.query("UPDATE review_replies SET status=$1,shown_body=$2,published_at=CASE WHEN $1='published' THEN COALESCE(published_at,now()) ELSE published_at END WHERE review_id=$3",[status,text,c.review_id])}
   else{
    const live=!!c.reviews_published_at,status=x.outcome==='refuse'?(c.published_at?'removed':'refused'):live?(others?'hidden':'published'):'cleared';
    await tx.query("UPDATE reviews SET status=$1,shown_comment=$2,published_at=CASE WHEN $1 IN ('published','hidden','removed') THEN COALESCE(published_at,now()) END WHERE id=$3",[status,text,c.review_id]);
    await this.publishIfReady(tx,c.tenancy_id);
   }
   return {outcome:x.outcome};
  });
 }

 /** In-app notices, worked out from saved records. They never hint that the other person has written. */
 async notices(actor:string):Promise<{steps:NextStep[],published:{landlord:number,tenant:number}}>{
  const m=await this.mine(actor),steps:NextStep[]=[],cutoff=new Date(Date.parse(this.today()+'T00:00:00+08:00')-14*864e5),side=(s:string)=>s==='tenant'?'tenant':'manager' as const;
  for(const t of m.toWrite){const left=Math.round((Date.parse(t.lastDay)-Date.parse(m.today))/864e5);steps.push({kind:'response',workspace:side(t.side),page:'Reviews',tenancyId:t.tenancyId,title:left>3?'Write your review':left===0?'Last day to write your review':left===1?'1 day left to write your review':`${left} days left to write your review`,detail:t.label,due:t.lastDay})}
  const recent=(d:any)=>d&&new Date(d)>=cutoff,news=(workspace:'tenant'|'manager',title:string,detail:string)=>{if(!steps.some(s=>s.title===title&&s.detail===detail))steps.push({kind:'news',workspace,page:'Reviews',title,detail})};
  for(const r of m.aboutMe)if(recent(r.publishedAt))news(r.about==='tenant'?'tenant':'manager','A review was published',r.label);
  for(const r of m.written){const w=r.about==='tenant'?'manager':'tenant';if(recent(r.publishedAt))news(w,'Your review was published',r.label);if(r.reply&&recent(r.reply.at))news(w,'Someone replied to your review',r.label)}
  for(const w of m.waiting)for(const p of w.parts)if(p.decisions.some(d=>recent(d.decided_at)))news(side(w.side),'A moderator decided on your review',w.label);
  for(const r of m.written)if(r.decisions.some(d=>recent(d.decided_at)))news(r.about==='tenant'?'manager':'tenant','A moderator made a decision',r.label);
  for(const r of m.aboutMe)if(r.decisions.some(d=>recent(d.decided_at)))news(r.about==='tenant'?'tenant':'manager','A moderator made a decision',r.label);
  return {steps,published:{landlord:m.summaries.landlord.count,tenant:m.summaries.tenant.count}};
 }
}
