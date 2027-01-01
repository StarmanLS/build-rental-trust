'use client';
import {useState,type FormEvent} from 'react';
import {HomePicture} from './topic-art';
import Icon from './ui-icon';
type Api=(path:string,body?:unknown)=>Promise<any>;
import OfferLetter,{businessUse} from './offer-letter';
type Action='terms'|'cancel'|'end_early'|'complete'|'dispute'|'cancel_draft';
const money=(n:number)=>new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR',maximumFractionDigits:0}).format(n/100);
const day=(s:string)=>new Date(s).toLocaleDateString('en-MY',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'short',year:'numeric'});
const input=(s:string)=>new Date(s).toLocaleDateString('en-CA',{timeZone:'Asia/Kuala_Lumpur'});
export const phaseNames:Record<string,string>={draft:'Draft',invitation_sent:'Awaiting tenant',upcoming:'Upcoming',active:'Active',ending:'Ending',term_ended:'Term ended, not yet confirmed',completed:'Completed',cancelled:'Cancelled'};
const tone:Record<string,string>={invitation_sent:'amber',term_ended:'amber',ending:'amber',upcoming:'green',active:'green'};
const asked:Record<string,string>={cancel:'cancel this tenancy',end_early:'end this tenancy early',complete:'record this tenancy as complete'};
const forms:Record<Action,{title:string,text:string,button:string}>={
 terms:{title:'Edit the draft terms',text:'Saving makes a new version. Your tenant confirms the version you invite them to.',button:'Save new version'},
 cancel_draft:{title:'Cancel this draft?',text:'Any pending invitation stops working. The cancelled draft stays in your records.',button:'Cancel draft'},
 cancel:{title:'Ask to cancel before it starts',text:'Nothing changes unless the other person agrees.',button:'Send request'},
 end_early:{title:'Propose an earlier end date',text:'Nothing changes unless the other person agrees. This is not a legal notice.',button:'Send proposal'},
 complete:{title:'Ask to complete this tenancy',text:'The other person confirms that it has finished. This does not settle a deposit or any claim.',button:'Ask to confirm'},
 dispute:{title:'Record a disagreement',text:'Your account is shown to both of you. The tenancy and everyone’s access stay the same.',button:'Record disagreement'}
};
export default function TenancyCard({t,role,userId,busy,api,act,onInvite}:{t:any,role:string,userId:string,busy:boolean,api:Api,act:(fn:()=>Promise<unknown>,success?:string)=>Promise<void>,onInvite:()=>void}){
 const [open,setOpen]=useState<Action|null>(null),[letter,setLetter]=useState(false);
 const manager=role!=='tenant',confirmed=['mutually_confirmed','ending'].includes(t.status),p=t.proposal,shared=['mutually_confirmed','ending','completed'].includes(t.status);
 const actions:[Action,string][]=[];
 if(manager&&t.status==='draft')actions.push(['terms','Edit terms']);
 if(manager&&['draft','invitation_sent'].includes(t.status))actions.push(['cancel_draft','Cancel draft']);
 if(confirmed&&!p){if(t.phase==='upcoming')actions.push(['cancel','Ask to cancel']);if(t.phase==='active'&&input(t.start_date)<input(t.end_date))actions.push(['end_early','Propose earlier end']);if(t.phase==='term_ended'||input(t.last_date)<=input(new Date().toISOString()))actions.push(['complete','Ask to complete'])}
 if(shared&&!t.disputes.some((d:any)=>d.opened_by===userId&&d.status==='open'))actions.push(['dispute','Record a disagreement']);
 const send=(path:string,body:unknown,success:string)=>act(async()=>{await api(path,body);setOpen(null)},success);
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),reason=String(f.get('reason')||'');
  if(open==='terms')return send(`/tenancies/${t.id}/terms`,{startDate:f.get('startDate'),endDate:f.get('endDate'),rent:Number(f.get('rent'))},'New version saved. Invite the tenant when you are ready.');
  if(open==='cancel_draft')return send(`/tenancies/${t.id}/cancel`,{},'Draft cancelled.');
  if(open==='dispute')return send(`/tenancies/${t.id}/disputes`,{reason},'Disagreement recorded.');
  return send(`/tenancies/${t.id}/proposals`,{kind:open,reason,...(open==='end_early'?{endDate:f.get('endDate')}:{})},'Request sent. Awaiting the other person’s response.');
 }
 const letterButton=(t.offer||manager&&t.status==='draft'&&businessUse(t.kind))?<button className="text-button" aria-expanded={letter} onClick={()=>setLetter(!letter)}>{letter?'Close the letter':t.offer?'Letter of offer':'Write a letter of offer'}</button>:null;
 return <article className="tenancy-card">
  <div className="tenancy-main"><span className="home-thumb"><HomePicture id={t.photo_id} n={0} kind={t.kind} label={t.label}/></span><div><h3>{t.label}</h3><p>{day(t.start_date)} – {day(t.last_date)} · {money(t.rent_minor)} a month</p>{t.agreed_end_date&&<p>Originally to {day(t.end_date)}</p>}{manager&&!shared&&<p>{t.invited_email||'No tenant invited yet'}</p>}</div><span className={'badge '+(tone[t.phase]||'neutral')}>{phaseNames[t.phase]||t.phase}</span></div>
  {p&&<div className="tenancy-request">{p.proposer_id===userId?<><p><strong>Awaiting response.</strong> You asked to {asked[p.kind]}{p.end_date&&<> on {day(p.end_date)}</>}. Nothing changes until the other person answers.</p><button className="text-button" disabled={busy} onClick={()=>send(`/proposals/${p.id}/withdraw`,{},'Request withdrawn.')}>Withdraw request</button></>
   :<form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget),decision=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value;send(`/proposals/${p.id}/respond`,{decision,note:f.get('note')},decision==='accept'?'Your agreement was recorded.':'Declined. The tenancy continues as it was.')}}><p><strong>Your response is needed.</strong> The other person asked to {asked[p.kind]}{p.end_date&&<> on {day(p.end_date)}</>}.</p>{p.reason&&<blockquote>{p.reason}</blockquote>}<label>Note (optional)<input name="note" maxLength={500} disabled={busy}/></label><div className="button-pair"><button className="secondary" value="decline" disabled={busy}>Decline</button><button className="primary" value="accept" disabled={busy}>{p.kind==='complete'?'Confirm it is complete':'Agree'}</button></div><small>Not a legal decision.</small></form>}</div>}
  {manager&&t.status==='draft'?<div className="tenancy-actions"><button className="secondary" onClick={onInvite}>Invite tenant <Icon name="arrow"/></button>{letterButton}</div>:manager&&t.status==='invitation_sent'?<div className="tenancy-actions"><button className="text-button" disabled={busy} onClick={()=>act(()=>api(`/tenancies/${t.id}/revoke`,{}),'Invitation revoked.')}>Revoke invitation</button>{letterButton}</div>:letterButton&&<div className="tenancy-actions">{letterButton}</div>}
  {letter&&<OfferLetter key={t.version} tid={t.id} api={api} onChange={()=>act(async()=>{})}/>}
  {t.overlap_warning&&<p className="tenancy-note" role="note">These dates overlap a confirmed tenancy on this property. The tenant won’t be able to confirm until the dates change.</p>}
  {t.disputes.map((d:any)=><div className="tenancy-note" key={d.id}><strong>{d.status==='open'?'Open disagreement':'Resolved disagreement'} · {d.opened_by===userId?'recorded by you':'recorded by the other person'}</strong><p>{d.reason}</p>{d.status==='open'&&d.opened_by===userId&&<button className="text-button" disabled={busy} onClick={()=>send(`/disputes/${d.id}/resolve`,{},'Marked as resolved.')}>Mark resolved</button>}</div>)}
  {actions.length>0&&<div className="tenancy-actions">{actions.map(([key,label])=><button key={key} className="text-button" aria-expanded={open===key} disabled={busy} onClick={()=>setOpen(open===key?null:key)}>{open===key?'Close':label}</button>)}</div>}
  {open&&actions.some(([key])=>key===open)&&<form className="tenancy-form" key={open} onSubmit={submit}><h4>{forms[open].title}</h4><p>{forms[open].text}</p>
   {open==='terms'&&<><div className="form-row"><label>Start date<input type="date" name="startDate" defaultValue={input(t.start_date)} required/></label><label>End date<input type="date" name="endDate" defaultValue={input(t.end_date)} required/></label></div><label>Monthly rent (MYR)<input type="number" name="rent" min="1" max="100000" step="0.01" defaultValue={t.rent_minor/100} required/></label></>}
   {open==='end_early'&&<label>Proposed end date<input type="date" name="endDate" min={input(t.start_date)} required/></label>}
   {['cancel','end_early','complete','dispute'].includes(open)&&<label>{open==='complete'?'Note (optional)':open==='dispute'?'What do you disagree about?':'Reason'}<textarea name="reason" required={open!=='complete'} minLength={open==='dispute'?10:open==='complete'?0:5} maxLength={open==='dispute'?1000:500}/></label>}
   <button className="primary" disabled={busy}>{busy?'Saving…':forms[open].button}</button></form>}
 </article>;
}
