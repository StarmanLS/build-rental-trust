import {moveInFor} from './handover';
import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort,QueryPort} from './db';
import {malaysiaToday} from './dates';
import {DomainError} from './domain';
import {ACCEPT_DAYS,ANSWER_DAYS,CLAIM_DAYS,addDays,ringgit} from './money-rules';
import {rentFor} from './payments';
import {checkText} from './review-text';
import {cleanImage,readOnThisComputer,type SlipReader} from './slip-reader';
import {nameSQL,partySQL,tenancyFor,uuid,type Tenancy} from './tenancy-access';
export type Finding={amount:number,strength:'strong'|'some'|'none',reasons:string[],missing:string[],plain?:string};
export type Explainer=(facts:{topic:string,item:string,claimed:number,finding:Finding})=>Promise<string|null>;
const w=(...list:string[])=>new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.join('|')})(?![\\p{L}\\p{N}])`,'iu');
const abuse=w('idiots?','stupid','bastards?','bitch','bloody liar','fuck\\w*','shit\\w*','bodoh','babi','sial(?:an)?','celaka','bangsat','anjing','puki\\w*','pukimak');
const asDeposit=/(?:use|guna|pakai|offset|deduct|potong|tolak|take)[^.?!]{0,40}(?:deposit|depo)[^.?!]{0,60}(?:rent|sewa|month|bulan)|(?:rent|sewa|month|bulan)[^.?!]{0,40}(?:use|guna|pakai|from|dari|deduct|potong|tolak)[^.?!]{0,20}(?:deposit|depo)/i;
const topicsIn:[string,RegExp,string][]=[
 ['last_rent',asDeposit,'A deposit is not rent. It stays locked until the tenancy is complete, so the last months are still due as usual. This protects both of you: the tenant gets the full amount back when nothing is owed, and the landlord is covered for real damage.'],
 ['damage',w('damag\\w*','broken?','crack\\w*','stain\\w*','rosak\\w*','pecah','retak'),'This sounds like it is about damage. Who said it first does not decide it. The move-in and move-out records do. If you cannot agree, open a case below and add a photo of the quotation.'],
 ['repair',w('repairs?','leak\\w*','bocor','baiki','not working','tak berfungsi','aircond?','plumb\\w*'),'This sounds like a repair. Say what is wrong and since when, here in the chat, so there is a dated record. Keep the receipt if you pay for it.'],
 ['rent',w('overdue','unpaid','late rent','rent is late','owe\\w*','tunggakan','hutang','lambat bayar'),'This sounds like it is about rent. The Payments page shows each rent payment and the slips received, for both of you.']];
export class JudgeService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday,private read:SlipReader=readOnThisComputer,private explain:Explainer=async()=>null){}
 private event(tx:QueryPort,tid:string,actor:string|null,action:string,detail:string){return tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,action,detail])}
 async chat(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid);await this.settle(tid);
  const messages=(await this.db.query(`SELECT c.id,c.body,c.created_at,c.author_id=$2 mine,c.author_id IS NULL judge,CASE WHEN c.author_id IS NULL THEN 'Rental Trust' ELSE ${nameSQL('c.author_id')} END author FROM (SELECT * FROM chat_messages WHERE tenancy_id=$1 ORDER BY created_at DESC LIMIT 200) c ORDER BY c.created_at,c.id`,[tid,actor])).rows;
  const cases=(await this.db.query(`SELECT c.*,to_char(c.opened_on,'YYYY-MM-DD') opened_on,to_char(c.found_on,'YYYY-MM-DD') found_on,${nameSQL('c.claimant_id')} claimant,(SELECT count(*)::int FROM judge_files f WHERE f.case_id=c.id) files FROM judge_cases c WHERE c.tenancy_id=$1 ORDER BY c.created_at DESC`,[tid])).rows;
  const records=await this.homeRecords(this.db,tid),places=((records[1]||records[0])?.items||[]).filter((i:any)=>i.kind==='condition');places.sort((a:any,b:any)=>Number(b.condition==='damaged')-Number(a.condition==='damaged'));
  return {side:t.side,label:t.label,canWrite:!t.cancelled,messages,items:places.map((i:any)=>i.label),cases:cases.map(c=>({id:c.id,photos:this.pair(records,c),topic:c.topic,item:c.item,amount:c.amount_minor,statement:c.statement,claimant:c.claimant,mine:c.claimant_id===actor,deposit:!!c.deposit_id,answer:c.answer,answerText:c.answer_text,status:c.status,finding:c.finding,iAccepted:c.claimant_id===actor?c.claimant_accepted:c.other_accepted,theyAccepted:c.claimant_id===actor?c.other_accepted:c.claimant_accepted,final:c.final_minor,byPerson:!!c.decided_by,reason:c.decision_reason,files:c.files,answerBy:addDays(c.opened_on,ANSWER_DAYS),acceptBy:c.found_on&&addDays(c.found_on,ACCEPT_DAYS)}))};
 }
 /** Threats, abuse and IC numbers are stopped before they reach the other person. Ordinary disagreement is always allowed. */
 async say(actor:string,tid:string,body:unknown){
  const x=z.object({body:z.string().trim().min(1,'Write a message').max(2000)}).strict().parse(body),found=checkText(x.body).fix;
  if(found.some(f=>f.includes('threat'))||abuse.test(x.body.normalize('NFKC')))throw new DomainError(422,'This was not sent because it could hurt or frighten the other person. Say what happened, when, and what you would like them to do.');
  if(found.some(f=>f.includes('IC number')))throw new DomainError(422,'This was not sent. Please remove the IC number. Nobody here needs it.');
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true);if(t.cancelled)throw new DomainError(409,'This tenancy was cancelled. The chat can still be read.');
   await tx.query('INSERT INTO chat_messages(id,tenancy_id,author_id,body) VALUES($1,$2,$3,$4)',[randomUUID(),tid,actor,x.body]);
   const hit=topicsIn.find(([,re])=>re.test(x.body));
   if(hit&&!(await tx.query("SELECT 1 FROM chat_messages WHERE tenancy_id=$1 AND author_id IS NULL AND topic=$2 AND created_at>now()-interval '7 days'",[tid,hit[0]])).rows.length)await tx.query('INSERT INTO chat_messages(id,tenancy_id,topic,body) VALUES($1,$2,$3,$4)',[randomUUID(),tid,hit[0],hit[2]]);
   return {sent:true};
  });
 }
 async open(actor:string,tid:string,body:unknown){
  const x=z.object({topic:z.enum(['damage','cleaning','repair','rent','other']),item:z.string().trim().min(2,'Name the item').max(100),amount:z.number({error:'Enter the amount'}).finite().min(1).max(100000),statement:z.string().trim().min(10,'Say what happened, in at least 10 characters').max(1000)}).strict().parse(body);
  if(checkText(x.statement).fix.some(f=>/threat|IC number/.test(f))||abuse.test(x.statement))throw new DomainError(422,'Keep to what happened. Leave out threats, insults and IC numbers.');
  return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true);if(t.cancelled)throw new DomainError(409,'This tenancy was cancelled');
   if(t.side==='tenant'&&['damage','cleaning','rent'].includes(x.topic))throw new DomainError(422,'Choose “Repair I paid for” or “Something else”');if(t.side==='landlord'&&x.topic==='repair')throw new DomainError(422,'Choose damage, cleaning, unpaid rent or something else');
   if(Number((await tx.query("SELECT count(*) n FROM judge_cases WHERE tenancy_id=$1 AND status<>'closed'",[tid])).rows[0].n)>=20)throw new DomainError(409,'Finish the open cases first');
   if((await tx.query("SELECT 1 FROM judge_cases WHERE tenancy_id=$1 AND claimant_id=$2 AND topic=$3 AND (topic='rent' OR lower(item)=lower($4)) AND (status<>'closed' OR final_minor>0)",[tid,actor,x.topic,x.item])).rows.length)throw new DomainError(409,'There is already a case about this');
   const d=(await tx.query('SELECT id,status FROM deposits WHERE tenancy_id=$1',[tid])).rows[0],fromDeposit=t.side==='landlord'&&d?.status==='held'&&t.status==='completed';
   if(t.side==='landlord'&&d&&t.status==='completed'&&(d.status==='released'||this.today()>addDays(t.closed!,CLAIM_DAYS)))throw new DomainError(409,`The ${CLAIM_DAYS} days to claim from this deposit have passed`);
   const id=randomUUID();await tx.query("INSERT INTO judge_cases(id,tenancy_id,claimant_id,other_id,deposit_id,topic,item,amount_minor,statement,opened_on,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'open')",[id,tid,actor,t.otherId,fromDeposit?d.id:null,x.topic,x.item,Math.round(x.amount*100),x.statement,this.today()]);
   await this.event(tx,tid,actor,'Case opened',`${x.item}. The other person has ${ANSWER_DAYS} days to answer.`);return {id};
  });
 }
 private async load(tx:QueryPort,actor:string,cid:string){
  uuid.parse(cid);const tid=(await tx.query('SELECT tenancy_id FROM judge_cases WHERE id=$1',[cid])).rows[0]?.tenancy_id,none=()=>{throw new DomainError(404,'Case not available')};if(!tid)none();
  const t=await tenancyFor(tx,actor,tid,true).catch(none) as Tenancy;return {t,c:(await tx.query("SELECT *,to_char(opened_on,'YYYY-MM-DD') opened_on,to_char(found_on,'YYYY-MM-DD') found_on FROM judge_cases WHERE id=$1",[cid])).rows[0]};
 }
 async addFile(actor:string,cid:string,body:unknown){
  const x=z.object({imageBase64:z.string().min(4).max(2796204)}).strict().parse(body);await this.db.transaction(async tx=>{const {c}=await this.load(tx,actor,cid);if(!['open','finding'].includes(c.status))throw new DomainError(409,'This case no longer takes files')});
  const png=await cleanImage(x.imageBase64),r=await this.read(png);
  const tid=await this.db.transaction(async tx=>{
   const {t,c}=await this.load(tx,actor,cid);if(!['open','finding'].includes(c.status))throw new DomainError(409,'This case no longer takes files');
   if(Number((await tx.query('SELECT count(*) n FROM judge_files WHERE case_id=$1',[cid])).rows[0].n)>=6)throw new DomainError(409,'A case can hold 6 pictures');
   await tx.query('INSERT INTO judge_files(id,case_id,uploader_id,sha256,image_base64,amount_minor) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(case_id,sha256) DO NOTHING',[randomUUID(),cid,actor,createHash('sha256').update(png).digest('hex'),png.toString('base64'),r.amount]);
   // New evidence means a new look. Earlier acceptance was of the earlier finding.
   if(c.status==='finding')await this.find(tx,t,c);return t.id;
  });
  await this.addPlainWords(tid);return {amount:r.amount};
 }
 async files(actor:string,cid:string){
  uuid.parse(cid);return (await this.db.query(`SELECT f.id,f.amount_minor amount,f.uploader_id=$2 mine FROM judge_files f JOIN judge_cases c ON c.id=f.case_id JOIN tenancies t ON t.id=c.tenancy_id WHERE f.case_id=$1 AND (${partySQL('$2')} OR (c.status='person' AND ${this.outsideReviewer('$2')})) ORDER BY f.created_at`,[cid,actor])).rows;
 }
 async picture(actor:string,fid:string){
  uuid.parse(fid);const f=(await this.db.query(`SELECT f.image_base64 FROM judge_files f JOIN judge_cases c ON c.id=f.case_id JOIN tenancies t ON t.id=c.tenancy_id WHERE f.id=$1 AND (${partySQL('$2')} OR (c.status='person' AND ${this.outsideReviewer('$2')}))`,[fid,actor])).rows[0];
  if(!f)throw new DomainError(404,'Picture not available');return Buffer.from(f.image_base64,'base64');
 }
 async answer(actor:string,cid:string,body:unknown){
  const x=z.object({answer:z.enum(['agree','disagree']),text:z.string().trim().max(1000).default('')}).strict().parse(body);
  if(x.answer==='disagree'&&x.text.length<10)throw new DomainError(422,'Say what you see differently, in at least 10 characters');if(checkText(x.text).fix.some(f=>/threat|IC number/.test(f))||abuse.test(x.text))throw new DomainError(422,'Keep to what happened. Leave out threats, insults and IC numbers.');
  const tid=await this.db.transaction(async tx=>{
   const {t,c}=await this.load(tx,actor,cid);if(c.other_id!==actor)throw new DomainError(403,'The other person answers this case');if(c.status!=='open'||c.answer)throw new DomainError(409,'This case was already answered');
   await tx.query('UPDATE judge_cases SET answer=$1,answer_text=$2 WHERE id=$3',[x.answer,x.text,cid]);
   if(x.answer==='agree')await this.close(tx,t.id,cid,c.amount_minor,'Both agreed on the full amount.');else await this.find(tx,t,{...c,answer:'disagree'});return t.id;
  });
  await this.addPlainWords(tid);return {saved:true};
 }
 private async close(tx:QueryPort,tid:string,cid:string,final:number,detail:string){await tx.query("UPDATE judge_cases SET status='closed',final_minor=$1,closed_at=now() WHERE id=$2",[final,cid]);await this.event(tx,tid,null,'Case closed',detail)}
 /**
  * Weighs saved records, never who complained first or loudest. A statement alone proves nothing for either side.
  * Fixed rules, so the same records always give the same result.
  */
 private async weigh(tx:QueryPort,t:Tenancy,c:any):Promise<Finding>{
  const claimed=c.amount_minor as number,reasons:string[]=[],missing:string[]=[],files=(await tx.query('SELECT amount_minor FROM judge_files WHERE case_id=$1 AND uploader_id=$2',[c.id,c.claimant_id])).rows,priced=files.map(f=>f.amount_minor).filter(Boolean) as number[];
  const costed=priced.length?Math.min(claimed,Math.max(...priced)):null;
  if(c.answer===null)reasons.push('The other person did not answer in time. Silence is not agreement, so only the records count.');
  if(c.topic==='rent'){
   const {owed}=await rentFor(tx,t,this.today()),amount=Math.min(claimed,owed);
   reasons.push(owed?`The payment record shows ${ringgit(owed)} still unpaid.`:'The payment record shows no unpaid rent.');return {amount,strength:'strong',reasons,missing};
  }
  if(c.topic==='damage'||c.topic==='cleaning'){
   const [before,after]=await this.homeRecords(tx,t.id),same=(a:string,b:string)=>a.trim().toLowerCase()===b.trim().toLowerCase(),item=(h:any)=>h?.items.find((i:any)=>i.kind==='condition'&&same(i.label,c.item));
   const was=item(before),now=item(after),reply=async(h:any,i:any)=>h&&i?(await tx.query('SELECT response FROM handover_responses WHERE handover_id=$1 AND item_id=$2 ORDER BY created_at DESC,id DESC LIMIT 1',[h.id,i.id])).rows[0]?.response:null;
   if(!was)missing.push(`A move-in record for “${c.item}”`);if(!now)missing.push(`A move-out record for “${c.item}”`);if(!priced.length)missing.push('A picture of a quotation or receipt that shows the price');
   if(!was||!now||was.condition==='not_checked'||now.condition==='not_checked'){reasons.push('There is no before-and-after record for this item, so nothing shows that it changed during the tenancy.');return {amount:0,strength:'none',reasons,missing}}
   if(was.condition==='damaged'){reasons.push('The move-in record already shows damage here.');return {amount:0,strength:'strong',reasons,missing}}
   if(now.condition==='good'){reasons.push('The move-out record shows this item in good condition.');return {amount:0,strength:'strong',reasons,missing}}
   if(now.condition==='wear'){reasons.push('The move-out record shows wear, not damage. Normal wear is part of living in a home.');return {amount:0,strength:'strong',reasons,missing}}
   const [r0,r1]=[await reply(before,was),await reply(after,now)],disputed=r0==='disputed'||r1==='disputed';
   if(was.photos?.length&&now.photos?.length)reasons.push('Photos of the same place at move-in and move-out are saved with the records.');
   // A record counts fully only when the other person wrote it or confirmed it.
   const shared=[before.author_id!==c.claimant_id||r0==='acknowledged',after.author_id!==c.claimant_id||r1==='acknowledged'].filter(Boolean).length;
   reasons.push(`The records show it ${was.condition==='good'?'in good condition':'worn'} at move-in and damaged at move-out.`);
   if(!shared){missing.push('The other person’s confirmation of a move-in or move-out record');reasons.push(disputed?'Only one side wrote these records, and the other side disputed them.':'Only one side wrote these records, and the other side has not confirmed them.');return {amount:0,strength:'none',reasons,missing}}
   if(costed===null){reasons.push('The damage is recorded, but nothing shows what it costs to repair. Add a quotation or receipt.');return {amount:0,strength:'some',reasons,missing}}
   let amount=costed;
   reasons.push(costed<claimed?`The price shown is ${ringgit(costed)}, less than the amount claimed.`:'The price shown supports the amount.');
   if(shared<2||was.condition==='wear'){amount=Math.round(amount/2);reasons.push(shared<2?'Only one of the two records is confirmed by both people, so the cost is shared equally.':'Because it was already worn, the cost is shared equally.')}else reasons.push('Both people’s records support this.');
   return {amount,strength:shared===2?'strong':'some',reasons,missing};
  }
  if(c.topic==='repair'){
   const told=(await tx.query("SELECT to_char(created_at AT TIME ZONE 'Asia/Kuala_Lumpur','YYYY-MM-DD') told_on FROM chat_messages WHERE tenancy_id=$1 AND author_id=$2 AND created_at<$3 AND position(lower($4) in lower(body))>0 ORDER BY created_at LIMIT 1",[t.id,c.claimant_id,c.created_at,c.item])).rows[0],reported=c.claimant_id===t.tenantId&&(await tx.query("SELECT to_char(reported_on,'YYYY-MM-DD') told_on FROM repairs WHERE tenancy_id=$1 AND created_at<$2 AND status<>'withdrawn' AND (lower(area||': '||item)=lower($3) OR lower(item)=lower($3)) ORDER BY created_at LIMIT 1",[t.id,c.created_at,c.item])).rows[0],known=told||reported;
   if(costed===null){missing.push('A picture of the receipt that shows the price');reasons.push('There is no receipt, so the cost is not shown.')}if(!known){missing.push(`A repair report or chat message about “${c.item}” sent before this case`);reasons.push('No earlier repair report or chat message shows that the landlord was told.')}else reasons.push(reported?'A repair report shows that the landlord was told first.':'The chat shows that the landlord was told first.');
   if(costed===null)return {amount:0,strength:'none',reasons,missing};
   reasons.push('The receipt shows the cost.');return known?{amount:costed,strength:'strong',reasons,missing}:{amount:Math.round(costed/2),strength:'some',reasons:[...reasons,'The cost is shared equally because the landlord had no chance to arrange the repair.'],missing};
  }
  reasons.push('No fixed rule fits this kind of case, so a person should decide it.');return {amount:0,strength:'none',reasons,missing};
 }
 private async homeRecords(tx:QueryPort,tid:string){return [await moveInFor(tx,tid),(await tx.query("SELECT id,items,author_id FROM handovers WHERE tenancy_id=$1 AND phase='move_out' ORDER BY version DESC LIMIT 1",[tid])).rows[0]]}
 /** The photos both people can compare for a damage or cleaning case. */
 private pair(records:any[],c:any){if(!['damage','cleaning'].includes(c.topic))return null;const [before,after]=records.map(h=>(h?.items.find((i:any)=>i.kind==='condition'&&i.label.trim().toLowerCase()===c.item.trim().toLowerCase())?.photos||[]).map((p:any)=>({id:p.id,at:p.at})));return before.length||after.length?{before,after}:null}
 private async find(tx:QueryPort,t:Tenancy,c:any){
  const f=await this.weigh(tx,t,c),person=c.topic==='other';
  await tx.query('UPDATE judge_cases SET status=$1,finding=$2,found_on=$3,claimant_accepted=false,other_accepted=false WHERE id=$4',[person?'person':'finding',JSON.stringify(f),this.today(),c.id]);
  await this.event(tx,t.id,null,person?'Case sent to a person':'Suggested outcome ready',c.item);
 }
 /** The optional AI only rewrites the reasons in plain words. It cannot change the amount, and a failure changes nothing. */
 private async addPlainWords(tid:string){
  for(const c of (await this.db.query("SELECT id,topic,item,amount_minor,finding FROM judge_cases WHERE tenancy_id=$1 AND status='finding' AND finding->>'plain' IS NULL",[tid])).rows){
   const text=await this.explain({topic:c.topic,item:c.item,claimed:c.amount_minor,finding:c.finding}).catch(()=>null);
   if(text)await this.db.query("UPDATE judge_cases SET finding=finding||jsonb_build_object('plain',$1::text) WHERE id=$2 AND status='finding' AND finding=$3::jsonb",[text.slice(0,800),c.id,JSON.stringify(c.finding)]);
  }
 }
 async respond(actor:string,cid:string,body:unknown){
  const x=z.object({response:z.enum(['accept','ask_person'])}).strict().parse(body);
  return this.db.transaction(async tx=>{
   const {t,c}=await this.load(tx,actor,cid);if(c.status!=='finding')throw new DomainError(409,'There is no suggested outcome to answer');
   if(x.response==='ask_person'){await tx.query("UPDATE judge_cases SET status='person' WHERE id=$1",[cid]);await this.event(tx,t.id,actor,'Case sent to a person',c.item);return {status:'person'}}
   const mine=c.claimant_id===actor?'claimant_accepted':'other_accepted',theirs=c.claimant_id===actor?c.other_accepted:c.claimant_accepted;await tx.query(`UPDATE judge_cases SET ${mine}=true WHERE id=$1`,[cid]);
   if(theirs){await this.close(tx,t.id,cid,c.finding.amount,'Both accepted the suggested outcome.');return {status:'closed'}}return {status:'finding'};
  });
 }
 /** Moves cases on when someone has not answered. Called before a tenancy's cases or deposit are shown. */
 async settle(tid:string){
  const today=this.today(),late=(await this.db.query("SELECT 1 FROM judge_cases WHERE tenancy_id=$1 AND ((status='open' AND opened_on+$3::int<$2::date) OR (status='finding' AND found_on+$4::int<$2::date)) LIMIT 1",[tid,today,ANSWER_DAYS,ACCEPT_DAYS])).rows.length;if(!late)return;
  await this.db.transaction(async tx=>{
   const owner=(await tx.query('SELECT creator_id FROM tenancies WHERE id=$1',[tid])).rows[0].creator_id,t=await tenancyFor(tx,owner,tid,true);
   for(const c of (await tx.query("SELECT * FROM judge_cases WHERE tenancy_id=$1 AND status='open' AND opened_on+$3::int<$2::date",[tid,today,ANSWER_DAYS])).rows)await this.find(tx,t,c);
   await tx.query("UPDATE judge_cases SET status='person' WHERE tenancy_id=$1 AND status='finding' AND found_on+$3::int<$2::date",[tid,today,ACCEPT_DAYS]);
  });
 }
 private outsideReviewer=(n:string)=>`(EXISTS(SELECT 1 FROM reviewer_grants g WHERE g.user_id=${n}) AND NOT ${partySQL(n)} AND NOT EXISTS(SELECT 1 FROM claims k WHERE k.property_id=t.property_id AND k.user_id=${n}))`;
 async queue(actor:string){
  if(!(await this.db.query('SELECT 1 FROM reviewer_grants WHERE user_id=$1',[actor])).rows.length)throw new DomainError(403,'Reviewer access required');
  for(const {tenancy_id} of (await this.db.query("SELECT DISTINCT tenancy_id FROM judge_cases WHERE status IN ('open','finding') LIMIT 200")).rows)await this.settle(tenancy_id);
  const rows=(await this.db.query(`SELECT c.id,c.tenancy_id tid,c.topic,c.item,c.amount_minor amount,c.statement,c.answer,c.answer_text "answerText",c.finding,c.claimant_id=t.creator_id "fromLandlord",c.created_at FROM judge_cases c JOIN tenancies t ON t.id=c.tenancy_id WHERE c.status='person' AND ${this.outsideReviewer('$1')} ORDER BY c.created_at LIMIT 100`,[actor])).rows;
  return Promise.all(rows.map(async({tid,...c})=>({...c,photos:this.pair(await this.homeRecords(this.db,tid),c)})));
 }
 async decide(actor:string,cid:string,body:unknown){
  uuid.parse(cid);const x=z.object({amount:z.number({error:'Enter the amount'}).finite().min(0).max(100000),reason:z.string().trim().min(10,'Write a reason of at least 10 characters').max(1000)}).strict().parse(body);
  return this.db.transaction(async tx=>{
   if(!(await tx.query('SELECT 1 FROM reviewer_grants WHERE user_id=$1',[actor])).rows.length)throw new DomainError(403,'Reviewer access required');
   const tid=(await tx.query('SELECT tenancy_id FROM judge_cases WHERE id=$1',[cid])).rows[0]?.tenancy_id;if(!tid)throw new DomainError(404,'Case not available');await tx.query('SELECT 1 FROM tenancies WHERE id=$1 FOR UPDATE',[tid]);
   const c=(await tx.query(`SELECT c.*,${this.outsideReviewer('$2')} allowed FROM judge_cases c JOIN tenancies t ON t.id=c.tenancy_id WHERE c.id=$1`,[cid,actor])).rows[0];
   if(!c.allowed)throw new DomainError(403,'You cannot decide a case you are part of');if(c.status!=='person')throw new DomainError(409,'This case is not waiting for a person');
   const final=Math.round(x.amount*100);if(final>c.amount_minor)throw new DomainError(422,'The decision cannot be more than the amount claimed');
   await tx.query("UPDATE judge_cases SET status='closed',final_minor=$1,decided_by=$2,decision_reason=$3,closed_at=now() WHERE id=$4",[final,actor,x.reason,cid]);await this.event(tx,tid,null,'Case decided by a person',c.item);return {final};
  });
 }
}
