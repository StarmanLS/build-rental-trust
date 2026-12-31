'use client';
import {useEffect,useState,type FormEvent} from 'react';
import qrcode from 'qrcode-generator';
import {allSections,DEFAULT_DAYS,passportSections,shareDays,type Section} from '../server/passport-rules';
import {useRecords,type Props} from './money-panels';
import PassportView from './passport-view';
import Icon from './ui-icon';
type Api=Props['api'];
const time=(s:string)=>new Date(s).toLocaleString('en-GB',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}),day=(s:string)=>new Date(s).toLocaleDateString('en-GB',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'short',year:'numeric'});
const message=(e:unknown)=>e instanceof Error?e.message:'Please try again',names=(s:Section[])=>s.map(k=>passportSections[k].name).join(', ');
/** Drawn in the browser. The link is never sent anywhere to make the code. */
function QR({text}:{text:string}){const q=qrcode(0,'M');q.addData(text);q.make();const n=q.getModuleCount();let d='';for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))d+=`M${c+4} ${r+4}h1v1h-1z`;return <svg className="passport-qr" viewBox={`0 0 ${n+8} ${n+8}`} role="img" aria-label="QR code for the private link" shapeRendering="crispEdges"><path d={`M0 0h${n+8}v${n+8}H0z`} fill="#fff"/><path d={d} fill="#222"/></svg>}
export default function PassportPanel({api,onChange}:{api:Api,onChange:()=>void}){
 const r=useRecords('/passport',api,onChange),d=r.data,[form,setForm]=useState<any>(null),[made,setMade]=useState<any>(null),[old,setOld]=useState(false);
 if(!d)return <section className="records-section passport-page">{r.waiting}</section>;
 const active=d.shares.filter((s:any)=>s.state==='active'),past=d.shares.filter((s:any)=>s.state!=='active'),empty=!d.record.history.length&&!d.record.reviews.summary.count;
 const start=(request?:any)=>{setMade(null);setForm({request})};
 return <section className="records-section passport-page">{r.messages}
  {!form&&!made&&d.requests.map((q:any)=><div className="record-next due" key={q.id}><div><strong>{q.landlord} asks to see your Passport</strong><p>For {q.label}. You choose what to show. If you decline or do nothing, they see only “Not shared”.</p></div><div className="button-pair"><button className="secondary" disabled={r.busy} onClick={()=>r.run(()=>api(`/passport-requests/${q.id}/decline`,{}),'Declined. They are not told.')}>Decline</button><button className="primary" onClick={()=>start(q)}>Choose what to show</button></div></div>)}
  {made?<div className="passport-made"><div><h2>{made.link?'Your private link is ready.':'Shared.'}</h2><p>{made.link?`Send it to ${made.recipient}. The first person to open and accept it becomes the only reader. It works until ${day(made.expiresAt)}.`:`${made.recipient} can open it from their Tenancies page until ${day(made.expiresAt)}.`}</p>{made.link&&<><label>Private link<input readOnly value={made.link} onFocus={e=>e.currentTarget.select()}/></label><p className="muted">You can see this link only now. If you lose it, stop this share and make a new one.</p></>}<div className="button-pair">{made.link&&<button className="secondary" onClick={()=>navigator.clipboard.writeText(made.link)}>Copy link</button>}<button className="primary" onClick={()=>setMade(null)}>Done</button></div></div>{made.link&&<QR text={made.link}/>}</div>
  :form?<ShareForm request={form.request} api={api} busy={r.busy} close={()=>setForm(null)} send={async body=>{let out:any;if(await r.run(async()=>{out=await api('/passport/shares',body)},'Your consent is saved with this share.')){setForm(null);setMade({...out,recipient:body.recipient})}}}/>
  :<>
   <div className="section-heading"><h2>My record</h2><button className="primary" onClick={()=>start()}><Icon name="plus"/>Share my Passport</button></div>
   {empty&&<div className="passport-start"><h3>Your Passport starts with your first finished tenancy.</h3><p>When you and a landlord both confirm that a tenancy is complete, it appears here. Reviews follow after that. A new Passport is normal and says nothing bad about you.</p></div>}
   <PassportView sections={d.record} openedAt={d.openedAt}/>
   <div className="section-heading"><h2>Who can read it now <span className="count">{active.length}</span></h2></div>
   {active.map((s:any)=><ShareCard key={s.id} s={s} r={r} api={api}/>)}{!active.length&&<p className="muted">Nobody. Your record is private until you share it.</p>}
   {past.length>0&&<><button className="text-button" aria-expanded={old} onClick={()=>setOld(!old)}>{old?'Hide':'Show'} {past.length} ended {past.length===1?'share':'shares'}</button>{old&&past.map((s:any)=><ShareCard key={s.id} s={s} r={r} api={api}/>)}</>}
   <div className="record-next"><div><strong>A copy of everything about you</strong><p>One file with your tenancies, payments, messages, reviews and shares. It opens in any browser.</p></div><a className="secondary button-link" href="/api/v1/my-data" download>Download my data</a></div>
   <p className="evidence-note"><Icon name="shield"/> Payments and open disagreements are never part of a Passport. Stopping a share works at once, but a reader could already have taken a screenshot.</p>
  </>}</section>;
}
function ShareForm({request,api,busy,close,send}:{request?:any,api:Api,busy:boolean,close:()=>void,send:(b:any)=>void}){
 const [parts,setParts]=useState<Section[]>(allSections),[view,setView]=useState<any>(null),[error,setError]=useState('');
 useEffect(()=>{let on=true;setView(null);setError('');if(parts.length)api('/passport/preview',{sections:parts}).then(v=>{if(on)setView(v)},e=>{if(on)setError(message(e))});return()=>{on=false}},[parts.join()]);
 const submit=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=new FormData(e.currentTarget);send({recipient:f.get('recipient'),purpose:f.get('purpose'),days:Number(f.get('days')),sections:parts,...(request?{requestId:request.id}:{})})};
 return <div className="passport-share"><form className="repair-form" onSubmit={submit}><h2>Share my Passport</h2>
  <label>Who is it for?<input name="recipient" required minLength={2} maxLength={80} defaultValue={request?.landlord} placeholder="Puan Lim"/></label><label>Why are you sharing it?<input name="purpose" required minLength={5} maxLength={200} defaultValue={request?`Renting ${request.label}`:''} placeholder="Renting the unit at Example Heights"/></label>
  <fieldset className="choice-list one"><legend>What will they see?</legend>{allSections.map(k=><label key={k}><input type="checkbox" checked={parts.includes(k)} onChange={e=>setParts(allSections.filter(p=>p===k?e.target.checked:parts.includes(p)))}/><span><strong>{passportSections[k].name}</strong><small>{passportSections[k].detail}</small></span></label>)}</fieldset>
  <label>For how long?<select name="days" defaultValue={DEFAULT_DAYS}>{shareDays.map(n=><option key={n} value={n}>{n} days</option>)}</select></label>
  {!parts.length&&<p className="error" role="alert">Choose at least one part to share.</p>}<p className="muted">By sharing, you agree that this person may read these parts for this reason until the end date. You can stop it at any time.</p>
  <div className="button-pair"><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={busy||!parts.length}>{busy?'Sharing…':'Share'}</button></div></form>
  <div><span className="overline">EXACTLY WHAT THEY WILL SEE</span>{error?<p className="error" role="alert">{error}</p>:view?<PassportView {...view}/>:<p className="muted" role="status">{parts.length?'Loading preview…':'Nothing chosen.'}</p>}</div></div>;
}
function ShareCard({s,r,api}:{s:any,r:any,api:Api}){
 return <article className="tenancy-card"><div className="tenancy-main"><span className="record-icon"><Icon name="user"/></span><div><h3>{s.recipient}</h3><p>{s.purpose}</p></div><span className={'badge '+(s.state==='active'?'green':'neutral')}>{s.state==='active'?`Until ${day(s.expiresAt)}`:s.state==='stopped'?'Stopped':'Ended'}</span></div>
  <div className="tenancy-actions share-facts"><p><strong>Shared:</strong> {names(s.sections)}, on {day(s.createdAt)}</p><p><strong>Reader:</strong> {s.viewer||'Nobody has opened it yet'}</p>{s.views.length>0&&<details><summary>Opened {s.views.length} {s.views.length===1?'time':'times'}</summary><ul>{s.views.map((v:string,i:number)=><li key={i}>{time(v)}</li>)}</ul></details>}{s.state==='active'&&<button className="secondary" disabled={r.busy} onClick={()=>r.run(()=>api(`/passport-shares/${s.id}/stop`,{}),'Stopped. They cannot open it any more.')}>Stop sharing</button>}</div></article>;
}
/** The reader's page. It closes itself soon after the tenant stops sharing or the time ends. */
export function PassportReader({share,api,close}:{share:{id:string,token?:string},api:Api,close:()=>void}){
 const [d,setD]=useState<any>(null),[error,setError]=useState(''),[agree,setAgree]=useState(false),[busy,setBusy]=useState(false);
 const load=async(accept?:boolean)=>{setBusy(true);try{setD(await api(`/passport-shares/${share.id}/open`,{...(share.token?{token:share.token}:{}),...(accept?{accept:true}:{})}));setError('')}catch(e){setD(null);setError(message(e))}finally{setBusy(false)}};
 useEffect(()=>{load()},[]);
 useEffect(()=>{if(!d?.sections)return;const t=setInterval(()=>{api(`/passport-shares/${share.id}/live`).catch(e=>{if(/not available/i.test(message(e))){setD(null);setError('This Passport is no longer shared.')}})},15000);return()=>clearInterval(t)},[!!d?.sections]);
 return <section className="passport-reader">{error?<div className="empty-state" role="alert"><Icon name="lock"/><h3>This Passport cannot be opened.</h3><p>{error}</p><div className="button-pair"><button className="secondary" disabled={busy} onClick={()=>load()}>Try again</button><button className="primary" onClick={close}>Go to my workspace</button></div></div>
  :!d?<p role="status">Opening the Passport…</p>
  :d.needsAcceptance?<div className="passport-accept"><span className="overline">RENTAL PASSPORT</span><h1>A tenant has shared their rental record.</h1><dl><div><dt>For</dt><dd>{d.recipient}</dd></div><div><dt>Reason</dt><dd>{d.purpose}</dd></div><div><dt>Until</dt><dd>{day(d.expiresAt)}</dd></div></dl><p>Your account becomes the only one that can open it. The tenant can see your name and each time you open it.</p><label className="tick"><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/>I will use this only for this rental decision.</label><div className="button-pair"><button className="secondary" onClick={close}>Not now</button><button className="primary" disabled={!agree||busy} onClick={()=>load(true)}>{busy?'Opening…':'Open the Passport'}</button></div></div>
  :<><div className="reader-bar"><p>For {d.recipient}. {d.purpose}. Use it only for this rental decision. Ends {day(d.expiresAt)}.</p><button className="secondary" onClick={close}>Close</button></div><PassportView sections={d.sections} openedAt={d.openedAt}/></>}</section>;
}
export function ReceivedPassports({api,open}:{api:Api,open:(id:string)=>void}){
 const r=useRecords('/passport/received',api,()=>{}),d=r.data;if(!d)return <section className="records-section">{r.waiting}</section>;if(!d.shares.length&&!d.invited.length)return null;
 return <section className="records-section received-passports"><div className="section-heading"><h2>Rental Passports</h2></div>{r.messages}
  {d.shares.map((s:any)=><article className="tenancy-card" key={s.id}><div className="tenancy-main"><span className="record-icon"><Icon name="user"/></span><div><h3>{s.tenant}</h3><p>{s.purpose} · Until {day(s.expiresAt)}</p></div><button className="primary" onClick={()=>open(s.id)}>Open Passport</button></div></article>)}
  {d.invited.filter((i:any)=>!i.shared).map((i:any)=><article className="tenancy-card" key={i.tenancyId}><div className="tenancy-main"><span className="record-icon"><Icon name="mail"/></span><div><h3>{i.label}</h3><p>{i.askedAt?`Not shared. Asked on ${day(i.askedAt)}. Sharing is the tenant’s choice.`:'You can ask the invited tenant to show their rental record.'}</p></div>{!i.askedAt&&<button className="secondary" disabled={r.busy} onClick={()=>r.run(()=>api(`/tenancies/${i.tenancyId}/passport-request`,{}),'Asked. It is their choice.')}>Ask for Passport</button>}</div></article>)}</section>;
}
