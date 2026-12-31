import {allSections,NOT_SHARED,passportSections,type Section} from '../server/passport-rules';
import {AVERAGE_MINIMUM} from '../server/review-questions';
import {Answers,Summary} from './reviews-panel';
import {HomeArt} from './topic-art';
const when=(s:string)=>new Date(s).toLocaleString('en-GB',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
const month=(s:string)=>new Date(s).toLocaleDateString('en-GB',{timeZone:'Asia/Kuala_Lumpur',month:'long',year:'numeric'});
/** The one drawing of a Passport. The tenant's preview and the reader both use it. */
export default function PassportView({sections:s,openedAt}:{sections:any,openedAt:string}){
 const body:Record<Section,()=>React.ReactNode>={
  identity:()=><div className="passport-person"><span className="passport-initial" aria-hidden="true">{s.identity.name.slice(0,1)}</span><div><strong>{s.identity.name}</strong><p>{s.identity.label}{s.identity.note&&`. ${s.identity.note}`}</p></div></div>,
  history:()=>s.history.length?<ul className="passport-stays">{s.history.map((h:any,i:number)=><li key={i}><span className="stay-art"><HomeArt n={i} kind={h.kind}/></span><div><strong>{h.length}</strong><p>{h.kind}, {h.area}</p><span className="badge green">{h.label}</span></div></li>)}</ul>:<p className="muted">No finished tenancy in Rental Trust yet. Everyone starts here.</p>,
  handover:()=>s.handover.moveIn+s.handover.moveOut?<dl className="passport-counts"><div><dt>Move-in records</dt><dd>{s.handover.moveIn}</dd></div><div><dt>Move-out records</dt><dd>{s.handover.moveOut}</dd></div><p className="muted">Responded to by both people.</p></dl>:<p className="muted">No record answered by both people yet.</p>,
  reviews:()=><>{s.reviews.summary.count>=AVERAGE_MINIMUM?<Summary s={s.reviews.summary} title="From previous landlords"/>:s.reviews.summary.count===0?<p className="muted">No published reviews yet.</p>:<p className="muted">{s.reviews.summary.count===1?'One review':`${s.reviews.summary.count} reviews`} from a completed tenancy.</p>}
   {s.reviews.checking>0&&<p className="muted">{s.reviews.checking} more {s.reviews.checking===1?'is':'are'} being checked by a moderator and cannot be read now.</p>}
   {s.reviews.reviews.map((r:any)=><details className="passport-review" key={r.id} open={s.reviews.reviews.length<3}><summary>Previous landlord, {month(r.publishedAt)}</summary><Answers r={r}/>{r.comment&&<blockquote>{r.comment}</blockquote>}{r.reply&&<div className="review-reply"><strong>Tenant’s reply</strong><p>{r.reply.body}</p></div>}</details>)}</>,
 };
 return <div className="passport"><div className="passport-cover"><span className="overline">RENTAL PASSPORT</span><h2>{s.identity?.name||'A tenant’s record'}</h2><p>Current records, opened {when(openedAt)}.</p></div>
  {allSections.map(k=><section className={'passport-part'+(s[k]?'':' not-shared')} key={k}><h3>{passportSections[k].name}</h3>{s[k]?body[k]():<><strong>Not shared</strong><p className="muted">{NOT_SHARED}</p></>}</section>)}
 </div>;
}
