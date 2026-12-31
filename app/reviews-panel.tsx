'use client';
import {useEffect,useState,type FormEvent} from 'react';
import {COMMENT_LIMIT,AVERAGE_MINIMUM,relationshipNames,rentAgain,reportRules,scale,topics,type About} from '../server/review-questions';
import Icon from './ui-icon';
type Api=(path:string,body?:unknown)=>Promise<any>;
type Run=(fn:()=>Promise<unknown>,success:string)=>Promise<boolean>;
const day=(s:string)=>new Date(s).toLocaleDateString('en-MY',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'short',year:'numeric'});
const month=(s:string)=>new Date(s).toLocaleDateString('en-MY',{timeZone:'Asia/Kuala_Lumpur',month:'long',year:'numeric'});
const word=(v:number|string)=>v==='na'?'Not applicable':scale.find(s=>s[0]===v)?.[1]||'Not answered';
const text=(e:unknown)=>e instanceof Error?e.message:'Please try again';
const recordNames:Record<string,string>={handover:'A handover record',agreement:'An agreement file',dispute:'A recorded disagreement'};
const outcomes:Record<string,string>={allow:'Kept as written',redact:'Some words removed',refuse:'Not shown'};

function Topics({about,values}:{about:About,values?:any}){
 return <div className="review-topics">{topics[about].map(([key,label])=><label key={key}>{label}<select name={`${about}.${key}`} required defaultValue={values?.[key]??''}><option value="" disabled>Choose an answer</option>{scale.map(([n,name])=><option key={n} value={n}>{name}</option>)}<option value="na">Not applicable</option></select></label>)}</div>;
}
function Comment({name,value}:{name:string,value?:string}){
 const [n,setN]=useState(value?.length||0);
 return <label>Comment (optional)<small>Describe what happened, not what kind of person they are. Leave out names, addresses and contact details.</small><textarea name={name} maxLength={COMMENT_LIMIT} defaultValue={value} onChange={e=>setN(e.target.value.length)}/><small>{n} of {COMMENT_LIMIT} characters</small></label>;
}
function ReviewForm({item,busy,onSave,onClose}:{item:any,busy:boolean,onSave:(body:unknown)=>void,onClose:()=>void}){
 const about:About=item.side==='tenant'?'landlord':'tenant',mine=item.parts?.find((p:any)=>p.about===about),home=item.parts?.find((p:any)=>p.about==='property'),near=item.parts?.find((p:any)=>p.about==='area');
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),read=(a:About)=>Object.fromEntries(topics[a].map(([k])=>{const v=String(f.get(`${a}.${k}`));return [k,v==='na'?v:Number(v)]}));
  onSave({person:{answers:read(about),rentAgain:f.get('rentAgain'),comment:f.get('comment'),linkedRecord:f.get('linkedRecord')||null},...(item.side==='tenant'?{property:{answers:read('property'),comment:f.get('propertyComment')},area:{answers:read('area'),comment:f.get('areaComment')}}:{})});
 }
 return <form className="tenancy-form review-form" onSubmit={submit}>
  <h4>About {item.otherName}</h4><p>{about==='landlord'?'Your experience of renting from them.':'Your experience of renting to them.'}</p><Topics about={about} values={mine?.answers}/>
  <label>Would you rent with them again?<select name="rentAgain" required defaultValue={mine?.rentAgain??''}><option value="" disabled>Choose an answer</option>{rentAgain.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
  <Comment name="comment" value={mine?.comment}/>
  {item.linkable.length>0&&<label>Link a tenancy record (optional)<small>Readers see “Linked to a tenancy record”. They cannot open it, and it is not proof.</small><select name="linkedRecord" defaultValue={mine?.linkedRecord??''}><option value="">No link</option>{item.linkable.map((k:string)=><option key={k} value={k}>{recordNames[k]}</option>)}</select></label>}
  {about==='landlord'&&<><h4>About the property</h4><p>This stays with the property. It does not count for or against a person.</p><Topics about="property" values={home?.answers}/><Comment name="propertyComment" value={home?.comment}/><h4>About the surrounding area</h4><p>What is it like to live around there?</p><Topics about="area" values={near?.answers}/><Comment name="areaComment" value={near?.comment}/></>}
  <p className="muted">{about==='landlord'?'People viewing this landlord’s published listing, and tenants they invite, can read your review with your preferred name.':'Only this tenant and you can read it. It is never public or searchable.'} You can change it until it is published.</p>
  <div className="button-pair"><button className="secondary" type="button" onClick={onClose}>Close</button><button className="primary" disabled={busy}>{busy?'Saving…':'Save review'}</button></div>
 </form>;
}
export function Answers({r}:{r:any}){return <dl className="review-answers">{topics[r.about as About].map(([k,label])=><div key={k}><dt>{label}</dt><dd>{word(r.answers[k])}</dd></div>)}{r.rentAgain&&<div><dt>Would rent again</dt><dd>{rentAgain.find(a=>a[0]===r.rentAgain)?.[1]}</dd></div>}</dl>}
function Decisions({list,busy,run,api}:{list:any[],busy:boolean,run:Run,api:Api}){
 const [open,setOpen]=useState('');
 return <>{list.map(d=><div className="tenancy-note" key={d.id}><strong>{d.kind==='appeal'?'Appeal decision':d.kind==='report'?'Decision on a report':'Decision'}{d.target==='reply'?' about the reply':''}: {outcomes[d.outcome]}</strong><p>{d.reason}</p>
  {d.appealing&&<p className="muted">Your appeal is with a different moderator.</p>}
  {d.can_appeal&&(open===d.id?<form className="review-inline" onSubmit={async e=>{e.preventDefault();const reason=new FormData(e.currentTarget).get('reason');if(await run(()=>api(`/review-cases/${d.id}/appeal`,{reason}),'Appeal sent to a different moderator.'))setOpen('')}}><label>Why is this decision wrong?<textarea name="reason" required minLength={10} maxLength={1000}/></label><div className="button-pair"><button className="secondary" type="button" onClick={()=>setOpen('')}>Close</button><button className="primary" disabled={busy}>Send appeal</button></div></form>:<button className="text-button" onClick={()=>setOpen(d.id)}>Appeal once</button>)}</div>)}</>;
}
const aboutName=(r:any)=>r.about==='property'?'About the property':r.about==='area'?'About the surrounding area':r.about==='landlord'?`About the landlord side · ${relationshipNames[r.relationship]}`:'About the tenant';
function ReviewItem({r,busy,run,api,heading}:{r:any,busy:boolean,run:Run,api:Api,heading:string}){
 const [open,setOpen]=useState<'reply'|'report'|'report-reply'|null>(null),live=r.status==='published';
 async function send(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget);
  const ok=open==='reply'?await run(()=>api(`/reviews/${r.id}/reply`,{body:f.get('body')}),'Reply saved. If its wording needs a check, it appears after that.'):await run(()=>api(`/reviews/${r.id}/report`,{target:open==='report'?'review':'reply',rule:f.get('rule'),detail:f.get('detail')}),'Report sent to a moderator.');
  if(ok)setOpen(null);
 }
 return <article className="tenancy-card"><div className="tenancy-main"><span className="record-icon"><Icon name={['property','area'].includes(r.about)?'home':'user'}/></span><div><h3>{heading}</h3><p>{aboutName(r)}{r.publishedAt&&` · ${month(r.publishedAt)}`}</p></div>{r.status==='hidden'?<span className="badge amber">Hidden while checked</span>:r.status==='removed'?<span className="badge neutral">Removed</span>:r.beingChecked?<span className="badge amber">Being checked</span>:null}</div>
  {live?<div className="review-body"><Answers r={r}/>{r.comment&&<blockquote>{r.comment}</blockquote>}{r.linkedRecord&&<p className="muted"><Icon name="file"/> Linked to a tenancy record</p>}{r.reply&&<div className="review-reply"><strong>Reply</strong><p>{r.reply.body}</p></div>}{r.myReply&&r.myReply.status!=='published'&&<div className="review-reply"><strong>{r.myReply.status==='held'?'Your reply is being checked':'Your reply was not published'}</strong><p>{r.myReply.body}</p></div>}</div>:<p className="tenancy-note">{r.status==='hidden'?'It was reported for private information or a threat, so nobody can read it until a moderator decides.':'A moderator removed this review.'}</p>}
  <Decisions list={r.decisions} busy={busy} run={run} api={api}/>
  {live&&(r.canReply||r.myReply!==undefined&&!r.reported||r.ownComment!==undefined&&r.reply&&!r.replyReported)&&<div className="tenancy-actions">{r.canReply&&<button className="text-button" aria-expanded={open==='reply'} onClick={()=>setOpen(open==='reply'?null:'reply')}>Reply once</button>}{r.myReply!==undefined&&!r.reported&&<button className="text-button" aria-expanded={open==='report'} onClick={()=>setOpen(open==='report'?null:'report')}>Report</button>}{r.ownComment!==undefined&&r.reply&&!r.replyReported&&<button className="text-button" aria-expanded={open==='report-reply'} onClick={()=>setOpen(open==='report-reply'?null:'report-reply')}>Report the reply</button>}</div>}
  {open&&<form className="tenancy-form" key={open} onSubmit={send}>{open==='reply'?<><h4>Your reply</h4><p>You can reply once. Everyone who can read the review can read your reply.</p><label>Reply<textarea name="body" required minLength={2} maxLength={COMMENT_LIMIT}/></label></>:<><h4>Report for breaking a rule</h4><p>Disagreeing with it is not a reason for removal. You can use your reply for that.</p><label>Rule it breaks<select name="rule" required defaultValue=""><option value="" disabled>Choose a rule</option>{reportRules.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>What breaks the rule?<textarea name="detail" required minLength={10} maxLength={1000}/></label></>}<div className="button-pair"><button className="secondary" type="button" onClick={()=>setOpen(null)}>Close</button><button className="primary" disabled={busy}>{open==='reply'?'Publish reply':'Send report'}</button></div></form>}
 </article>;
}
export function Summary({s,title}:{s:any,title:string}){
 return <div className="review-summary"><h3>{title} <span className="count">{s.count}</span></h3>{s.count===0?<p className="muted">No published reviews yet.</p>:!s.topics?<p className="muted">Averages appear after {AVERAGE_MINIMUM} reviews. Until then, read each answer.</p>:<><dl className="review-answers">{s.topics.map((t:any)=><div key={t.key}><dt>{t.label}</dt><dd>{t.average===null?'Too few answers':`${word(Math.round(t.average))} (${t.average} of 5)`}<small>{t.answers} {t.answers===1?'answer':'answers'}</small></dd></div>)}</dl>{s.rentAgain&&<p className="muted">Would rent again: {s.rentAgain.yes} yes, {s.rentAgain.no} no.</p>}</>}</div>;
}
export default function ReviewsPanel({role,api,onChange}:{role:string,api:Api,onChange:()=>void}){
 const [data,setData]=useState<any>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[open,setOpen]=useState('');
 async function load(){try{setData(await api('/reviews'));return true}catch(e){setError(text(e));return false}}
 useEffect(()=>{load()},[]);
 const run:Run=async(fn,success)=>{setBusy(true);setError('');setNotice('');try{await fn();setNotice(success);await load();onChange();return true}catch(e){setError(text(e));return false}finally{setBusy(false)}};
 if(!data)return <section className="records-section">{error?<div className="empty-state" role="alert"><h3>We couldn’t load your reviews.</h3><p>{error}</p><button className="secondary" onClick={()=>{setError('');load()}}>Try again</button></div>:<p role="status">Loading reviews…</p>}</section>;
 const side=role==='tenant'?'tenant':'landlord',toWrite=data.toWrite.filter((x:any)=>x.side===side),waiting=data.waiting.filter((x:any)=>x.side===side),about=data.aboutMe.filter((r:any)=>(r.about==='tenant')===(side==='tenant')),written=data.written.filter((r:any)=>(r.about==='tenant')===(side==='landlord'));
 const save=(x:any)=>async(body:unknown)=>{if(await run(()=>api(`/tenancies/${x.tenancyId}/review`,body),'Review saved. It stays private until publication.'))setOpen('')};
 return <section className="records-section reviews">
  {error&&<p className="error" role="alert">{error}</p>}{notice&&<p role="status" className="review-notice">{notice}</p>}
  <p className="evidence-note"><Icon name="shield"/> {side==='tenant'?'Reviews about you are never public or searchable. Only you, the person who wrote one, and moderators can read it.':'Before you review: tenants’ reviews of you and your property can be read by signed-in people viewing your published listing, and by tenants you invite.'}</p>
  <h2>To write <span className="count">{toWrite.length}</span></h2>
  {toWrite.map((x:any)=><article className="tenancy-card" key={x.tenancyId}><div className="tenancy-main"><span className="record-icon"><Icon name="file"/></span><div><h3>{x.label}</h3><p>With {x.otherName} · Write by {day(x.lastDay)}</p></div>{open!==x.tenancyId&&<button className="secondary" onClick={()=>setOpen(x.tenancyId)}>Write review</button>}</div>{open===x.tenancyId&&<ReviewForm item={x} busy={busy} onSave={save(x)} onClose={()=>setOpen('')}/>}</article>)}
  {!toWrite.length&&<p className="muted">Nothing to write. When both people confirm that a tenancy is complete, each has 14 days to review it.</p>}
  <h2>Waiting <span className="count">{waiting.length}</span></h2>
  {waiting.map((x:any)=>{const state=x.parts.some((p:any)=>p.status==='refused')?'Needs a change':x.parts.some((p:any)=>p.status==='held')?'Being checked':'Saved';return <article className="tenancy-card" key={x.tenancyId}><div className="tenancy-main"><span className="record-icon"><Icon name="clock"/></span><div><h3>{x.label}</h3><p>With {x.otherName} · {x.canEdit?`Open until ${day(x.lastDay)}`:'Checks are being finished'}</p></div><span className={'badge '+(state==='Saved'?'neutral':'amber')}>{state}</span></div>
   <p className="tenancy-note">{state==='Needs a change'?'A moderator decided that part of this review cannot be shown.'+(x.canEdit?' You can change it.':''):'Reviews are published together when both are ready, or after the last day.'}</p>
   <Decisions list={x.parts.flatMap((p:any)=>p.decisions)} busy={busy} run={run} api={api}/>
   {x.canEdit&&(open===x.tenancyId?<ReviewForm item={x} busy={busy} onSave={save(x)} onClose={()=>setOpen('')}/>:<div className="tenancy-actions"><button className="text-button" onClick={()=>setOpen(x.tenancyId)}>Change review</button></div>)}</article>})}
  {!waiting.length&&<p className="muted">No reviews are waiting to be published.</p>}
  <h2>About me <span className="count">{about.length}</span></h2>
  {about.length>0?<><div className="review-summaries"><Summary s={data.summaries[side]} title={side==='tenant'?'As a tenant':'As a landlord'}/>{side==='landlord'&&<><Summary s={data.summaries.property} title="Your properties"/><Summary s={data.summaries.area} title="Surrounding areas"/></>}</div>{about.map((r:any)=><ReviewItem key={r.id} r={r} heading={`${r.author} · ${r.label}`} busy={busy} run={run} api={api}/>)}</>:<div className="empty-state"><Icon name="file"/><h3>{data.completed[side]?'No published reviews yet':'No completed rentals yet'}</h3><p>Reviews come only from completed rentals. Having none says nothing about you.</p></div>}
  <h2>Written by me <span className="count">{written.length}</span></h2>
  {written.map((r:any)=><ReviewItem key={r.id} r={r} heading={r.subject?`${r.subject} · ${r.label}`:r.label} busy={busy} run={run} api={api}/>)}{!written.length&&<p className="muted">Reviews you write appear here once they are published.</p>}
 </section>;
}
/** What a tenant can read about the landlord who invited them, before deciding. */
/** Published reviews, as anyone outside those tenancies reads them. */
export function ReviewList({rows}:{rows:any[]}){return <>{rows.map((r:any)=><article className="tenancy-card" key={r.id}><div className="review-body"><h3>{r.author}</h3><p className="muted">{aboutName(r)} · {month(r.publishedAt)}{r.beingChecked&&' · Being checked'}</p><Answers r={r}/>{r.comment&&<blockquote>{r.comment}</blockquote>}{r.linkedRecord&&<p className="muted">Linked to a tenancy record</p>}{r.reply&&<div className="review-reply"><strong>Reply</strong><p>{r.reply.body}</p></div>}</div></article>)}</>}
export function InviterReviews({invitationId,api}:{invitationId:string,api:Api}){
 const [data,setData]=useState<any>(null),[error,setError]=useState(false),[open,setOpen]=useState(false);
 useEffect(()=>{setError(false);api(`/invitations/${invitationId}/reviews`).then(setData,()=>setError(true))},[invitationId]);
 if(error)return <p className="muted">Reviews could not be loaded.</p>;if(!data)return <p className="muted" role="status">Loading reviews…</p>;
 const rows=[...data.landlord.reviews,...data.property.reviews,...data.area.reviews],n=rows.length;
 if(!n)return <p className="muted">{data.name}: {data.completed?'no published reviews yet':'no completed rentals yet'}. This is normal for new users.</p>;
 return <div className="inviter-reviews"><button className="text-button" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Hide reviews':`Read ${n} ${n===1?'review':'reviews'} of ${data.name} and this property`}</button>{open&&<><div className="review-summaries"><Summary s={data.landlord.summary} title={data.name}/><Summary s={data.property.summary} title="This property"/><Summary s={data.area.summary} title="Surrounding area"/></div><ReviewList rows={rows}/></>}</div>;
}
export function ModerationQueue({api}:{api:Api}){
 const [rows,setRows]=useState<any[]|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[outcome,setOutcome]=useState<Record<string,string>>({});
 async function load(){try{setRows(await api('/review-cases'))}catch(e){setRows([]);setError(text(e))}}
 useEffect(()=>{load()},[]);
 async function decide(e:FormEvent<HTMLFormElement>,c:any){e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError('');setNotice('');try{await api(`/review-cases/${c.id}/decision`,{outcome:f.get('outcome'),reason:f.get('reason'),redactions:String(f.get('redactions')||'').split('\n').map(s=>s.trim()).filter(Boolean)});setNotice('Decision saved. The person affected can see your reason.');await load()}catch(x){setError(text(x))}finally{setBusy(false)}}
 return <section className="records-section"><h2>Rental reviews to check {rows&&<span className="count">{rows.length}</span>}</h2>{error&&<p className="error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {rows===null?<p role="status">Loading reviews to check…</p>:!rows.length?<p className="muted">No rental reviews are waiting for you.</p>:rows.map(c=><article className="tenancy-card location-review" key={c.id}><h3>{c.kind==='appeal'?'Appeal':c.kind==='report'?'Report':'Check before publication'} · {c.target==='reply'?'Reply':c.about==='property'?'Property review':c.about==='area'?'Area review':c.about==='landlord'?'Landlord review':'Tenant review'}</h3>
   <blockquote>{c.content||'No comment, answers only.'}</blockquote>{c.concerns.length>0&&<><strong>Why it is here</strong><ul>{c.concerns.map((x:string)=><li key={x}>{x}</li>)}</ul></>}{c.detail&&<p><strong>{c.kind==='appeal'?'Appeal: ':'Report: '}</strong>{c.detail}</p>}{c.earlier_outcome&&<p className="muted">Earlier decision: {outcomes[c.earlier_outcome]}. {c.earlier_reason}</p>}
   <form className="property-form" onSubmit={e=>decide(e,c)}><label>Decision<select name="outcome" value={outcome[c.id]||'allow'} onChange={e=>setOutcome({...outcome,[c.id]:e.target.value})}><option value="allow">Show as written</option><option value="redact">Remove some words</option><option value="refuse">Do not show</option></select></label>{outcome[c.id]==='redact'&&<label>Words to remove, one per line<textarea name="redactions" required/></label>}<label>Reason<textarea name="reason" required minLength={10} maxLength={1000}/></label><button className="primary" disabled={busy}>{busy?'Saving…':'Save review decision'}</button></form></article>)}
 </section>;
}
