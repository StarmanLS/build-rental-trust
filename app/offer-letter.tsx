'use client';
import {useState,type FormEvent} from 'react';
import {count,useOf} from '../server/agreement-text';
import {plans,type Plan} from '../server/money-rules';
import {offerReasons} from '../server/offer-rules';
import {day,useRecords} from './money-panels';
import YearRents from './year-rents';
type Api=(path:string,body?:unknown)=>Promise<any>;
export const businessUse=(kind:string)=>useOf(kind)==='business';
const Words=({body}:{body:any})=><ol className="whole-agreement letter">{body.clauses.map((c:any)=><li key={c.title}><strong>{c.title}</strong>{c.text.map((t:string,i:number)=><p key={i}>{t}</p>)}</li>)}</ol>;
/** The landlord writes it on a draft. Afterwards both people can read it here. */
export default function OfferLetter({tid,api,onChange}:{tid:string,api:Api,onChange:()=>void}){
 const r=useRecords(`/tenancies/${tid}/offer`,api,onChange),d=r.data,l=d?.letter,[editing,setEditing]=useState(false),[steps,setSteps]=useState<number[]|null>(null);if(!d)return <div className="tenancy-form">{r.waiting}</div>;
 const t=l?.terms,years=steps??t?.rentSteps??[];
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget),n=(k:string)=>Number(f.get(k));if(await r.run(()=>api(`/tenancies/${tid}/offer`,{businessUse:f.get('businessUse'),fitOutWeeks:n('fitOutWeeks'),earnest:n('earnest'),signDays:n('signDays'),plan:f.get('plan'),rentSteps:years,reasons:f.getAll('reasons'),ownerName:f.get('ownerName')||'',fullName:f.get('fullName')}),'Saved. Your tenant reads it when you invite them.'))setEditing(false)}
 if(l&&!editing)return <div className="tenancy-form">{r.messages}{d.outdated&&<p className="tenancy-note">The terms changed after this letter. Write it again before you invite the tenant.</p>}
  <div className="letter-head"><h4>Letter of offer</h4><span className={'badge '+(l.status==='accepted'?'green':'neutral')}>{l.status==='accepted'?`Accepted by ${l.acceptedName}`:'Goes with the invitation'}</span></div>{l.signBy&&<p>Sign the agreement by {day(l.signBy)}.</p>}<Words body={l.body}/>
  <div className="tenancy-actions"><a className="text-button" href={`/api/v1/tenancies/${tid}/offer.pdf`} download>Download</a>{d.canWrite&&<><button className="text-button" onClick={()=>setEditing(true)}>Change it</button><button className="text-button" disabled={r.busy} onClick={()=>r.run(()=>api(`/tenancies/${tid}/offer-remove`,{}),'Letter removed.')}>Remove</button></>}</div></div>;
 if(!d.canWrite)return <p className="muted">No letter of offer.</p>;
 return <form className="tenancy-form offer-form" onSubmit={save}>{r.messages}<h4>Letter of offer</h4><label>What business will the tenant run?<input name="businessUse" required minLength={3} maxLength={200} defaultValue={t?.businessUse} placeholder="Bakery with takeaway"/></label>{d.needsOwnerName&&<label>Owner’s full name<input name="ownerName" required minLength={3} maxLength={100} defaultValue={t?.ownerName}/></label>}
  <div className="form-row"><label>Earnest deposit (RM)<input type="number" name="earnest" required min="1" step="0.01" defaultValue={t?.earnest??d.rent/100}/></label><label>Time to sign the agreement<select name="signDays" defaultValue={t?.signDays??14}>{[7,14,21,30,45,60].map(n=><option key={n} value={n}>{count(n,'day')}</option>)}</select></label></div>
  <div className="form-row"><label>Deposit<select name="plan" defaultValue={t?.plan??'3+1'}>{(Object.keys(plans) as Plan[]).map(k=><option key={k} value={k}>{plans[k].name} months</option>)}</select></label><label>Time to renovate, without rent<select name="fitOutWeeks" defaultValue={t?.fitOutWeeks??4}>{[0,2,4,6,8,12].map(n=><option key={n} value={n}>{n?count(n,'week'):'None'}</option>)}</select></label></div>
  {d.laterYears>0&&<YearRents rent={d.rent} steps={years} years={d.laterYears} set={setSteps}/>}
  <fieldset className="choice-list"><legend>Return the earnest deposit if</legend>{Object.entries(offerReasons).map(([k,v])=><label key={k}><input type="checkbox" name="reasons" value={k} defaultChecked={t?t.reasons.includes(k):true}/><span><strong>{v.name}</strong></span></label>)}</fieldset>
  <label>Your full name<input name="fullName" required minLength={3} maxLength={100} defaultValue={l?.authorName} autoComplete="name"/></label><div className="button-pair">{l&&<button type="button" className="secondary" onClick={()=>setEditing(false)}>Cancel</button>}<button className="primary" disabled={r.busy}>{r.busy?'Saving…':'Save letter'}</button></div></form>;
}
/** The tenant reads the letter, when there is one, and answers the invitation. */
export function InviteAnswer({id,api,busy,respond}:{id:string,api:Api,busy:boolean,respond:(d:'accept'|'decline',offer?:{fullName:string,sha256:string})=>void}){
 const r=useRecords(`/invitations/${id}/offer`,api,()=>{}),l=r.data?.letter;if(!r.data)return <>{r.waiting}</>;
 return <form className={l?'invite-letter':''} onSubmit={e=>{e.preventDefault();respond('accept',l?{fullName:String(new FormData(e.currentTarget).get('fullName')),sha256:l.sha256}:undefined)}}>
  {l&&<><h3>Letter of offer</h3><Words body={l.body}/><label>Your full name<input name="fullName" required minLength={3} maxLength={100} autoComplete="name"/></label></>}
  <div className="button-pair"><button type="button" className="secondary" disabled={busy} onClick={()=>respond('decline')}>Decline</button><button className="primary" disabled={busy}>{l?'Accept the offer':'Confirm tenancy'}</button></div></form>;
}
