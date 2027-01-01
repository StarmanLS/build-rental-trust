'use client';
import {useState,type FormEvent} from 'react';
import {repairKinds,urgencies,visitTimes} from '../server/repair-guide';
import {fromRepair} from '../server/job-kinds';
import {NoTenancy,PhotoStrip,day,rm,toPicture,usePicked,useRecords,type Props} from './money-panels';
import Icon from './ui-icon';
import {Art,KindArt} from './topic-art';
const state=(x:any,side:string):[string,string]=>({reported:side==='landlord'?['Your answer is needed','amber']:['Waiting for the landlord','neutral'],offered:side==='tenant'?['Check the plan','amber']:['Waiting for the tenant','neutral'],agreed:['Visit agreed','green'],done:side==='tenant'?['Is it fixed?','amber']:['Tenant is checking','neutral'],closed:['Fixed','green'],declined:['Declined','neutral'],withdrawn:['Withdrawn','neutral']} as Record<string,[string,string]>)[x.status];
const said:Record<string,string>={report:'Reported',offer:'Planned a visit',agree:'Agreed to the visit',change:'Asked for another plan',decline:'Declined',done:'Said it is finished',confirm:'Confirmed it is fixed',not_fixed:'Said it is not fixed',withdraw:'Withdrew the report'};
const planText=(p:any)=>`${day(p.visitOn)}, ${visitTimes[p.visitTime].toLowerCase()}. The ${p.payer} pays${p.cost===null?'. The price is not known yet':`, about ${rm(p.cost)}`}.`;
const pictures=async(f:FormData)=>Promise.all((f.getAll('photos') as File[]).filter(x=>x.size).slice(0,3).map(x=>toPicture(x,1400)));
export type JobDraft={propertyId:string,repairId?:string,againOf?:string,vendor?:string,wantedBy?:string,repeat?:number,kind:string,title:string,description:string};
export default function RepairsPanel(p:Props&{askVendors?:(d:JobDraft)=>void}){
 const {rows,id,pick}=usePicked(p),r=useRecords(id?`/tenancies/${id}/repairs`:null,p.api,p.onChange),d=r.data,[adding,setAdding]=useState(''),[old,setOld]=useState(false);
 if(!rows.length)return <NoTenancy what="Repairs"/>;
 const open=d?.repairs.filter((x:any)=>!['closed','withdrawn'].includes(x.status))||[],past=d?.repairs.filter((x:any)=>['closed','withdrawn'].includes(x.status))||[];
 return <section className="records-section money repairs"><div className="section-heading"><h2>Repairs</h2>{pick}</div>{r.messages}
  {!d?r.waiting:<>
   {d.canReport&&(adding===id?<ReportForm busy={r.busy} close={()=>setAdding('')} save={async(f,kind)=>{if(await r.run(async()=>p.api(`/tenancies/${id}/repairs`,{kind,area:f.get('area'),item:f.get('item'),urgency:f.get('urgency'),description:f.get('description'),photos:await pictures(f)}),'Sent. Your landlord can see it now.'))setAdding('')}}/>:open.length>0&&<button className="primary" onClick={()=>setAdding(id)}><Icon name="plus"/>Report a repair</button>)}
   {!open.length&&adding!==id&&<div className="empty-state"><Art name="tools"/><h3>Nothing is waiting to be fixed.</h3><p>{d.starts?`Repairs can be reported from ${day(d.starts)}, when the tenancy starts.`:d.side==='tenant'?'Report a problem with a photo.':'When your tenant reports a problem, it appears here with photos.'}</p>{d.canReport&&<button className="primary" onClick={()=>setAdding(id)}>Report a repair</button>}</div>}
   {open.map((x:any)=><RepairCard key={x.id} x={x} d={d} r={r} api={p.api} ask={p.askVendors&&(()=>p.askVendors!({propertyId:rows.find(t=>t.id===id).property_id,repairId:x.id,kind:fromRepair[x.kind]||'other',title:`${x.area}: ${x.item}`,description:x.description}))}/>)}
   {past.length>0&&<><button className="text-button" aria-expanded={old} onClick={()=>setOld(!old)}>{old?'Hide':'Show'} {past.length} finished {past.length===1?'repair':'repairs'}</button>{old&&past.map((x:any)=><RepairCard key={x.id} x={x} d={d} r={r} api={p.api}/>)}</>}
   <p className="evidence-note"><Icon name="shield"/> In danger, call 999 first.</p>
  </>}</section>;
}
function ReportForm({busy,close,save}:{busy:boolean,close:()=>void,save:(f:FormData,kind:string)=>void}){
 const [kind,setKind]=useState('');const k=repairKinds[kind];
 return <form className="repair-form boxed" onSubmit={e=>{e.preventDefault();save(new FormData(e.currentTarget),kind)}}><h3>What is wrong?</h3>
  <div className="kind-grid" role="group" aria-label="Kind of problem">{Object.entries(repairKinds).map(([key,v])=><button type="button" key={key} aria-pressed={kind===key} onClick={()=>setKind(key)}><KindArt name={key}/>{v.name}</button>)}</div>
  {k&&<>{k.tips.length>0&&<div className="repair-tips"><strong>Try this first, if it is safe</strong><ul>{k.tips.map(t=><li key={t}>{t}</li>)}</ul></div>}
   <div className="form-row"><label>Room or area<input name="area" required minLength={2} maxLength={40} placeholder="Kitchen"/></label><label>What needs repair<input name="item" required minLength={2} maxLength={60} placeholder="Sink pipe"/></label></div>
   <label>What is wrong, and since when?<textarea name="description" required minLength={10} maxLength={1000} rows={3} placeholder="Water drips under the sink since Monday."/></label>
   <fieldset className="choice-list"><legend>How urgent is it?</legend>{Object.entries(urgencies).map(([key,v])=><label key={key}><input type="radio" name="urgency" value={key} required/><span><strong>{v.name}</strong><small>{v.detail}</small></span></label>)}</fieldset>
   <label>Photos, up to 3<input name="photos" type="file" accept="image/*" multiple required/></label></>}
  <div className="button-pair"><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={busy||!kind}>{busy?'Sending…':'Send report'}</button></div></form>;
}
function RepairCard({x,d,r,api,ask}:{x:any,d:any,r:any,api:Props['api'],ask?:()=>void}){
 const [form,setForm]=useState(''),[text,tone]=state(x,d.side),can=(k:string)=>x.can.includes(k),last=x.steps[x.steps.length-1],plan=['offered','agreed','done'].includes(x.status)&&[...x.steps].reverse().find((s:any)=>s.plan);
 const act=(body:any,done:string)=>r.run(()=>api(`/repairs/${x.id}/act`,body),done).then((ok:boolean)=>{if(ok)setForm('')});
 async function send(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget),note=String(f.get('note')||'');
  if(form==='offer')return act({do:'offer',visitOn:f.get('visitOn'),visitTime:f.get('visitTime'),payer:f.get('payer'),cost:f.get('cost')?Number(f.get('cost')):null,note},'Sent. The tenant can now agree to the visit.');
  if(form==='change'||form==='decline')return act({do:form,note},form==='change'?'Sent. The landlord can suggest another plan.':'Declined. The tenant can see your reason.');
  await r.run(async()=>api(`/repairs/${x.id}/act`,{do:form,note,photos:await pictures(f)}),form==='done'?'Saved. The tenant now checks that it works.':'Saved. The landlord can see that it is not fixed.').then((ok:boolean)=>{if(ok)setForm('')});
 }
 return <article className="tenancy-card repair-card"><div className="tenancy-main"><span className="kind-chip"><KindArt name={x.kind}/></span><div><h3>{x.area}: {x.item}</h3><p>{urgencies[x.urgency].name} · Reported {day(x.reportedOn)}{x.status==='reported'?` · Answer by ${day(x.answerBy)}`:''}</p></div><span className={'badge '+tone}>{text}</span></div>
  <div className="tenancy-actions repair-body"><p>{x.description}</p>{x.early&&<p className="muted">Reported in the first two weeks, so it may have been there at move-in.</p>}{x.late&&<p className="muted">The suggested answer date has passed.</p>}
   {x.steps[0].photos.length>0&&<PhotoStrip photos={x.steps[0].photos} src="repair-photos" name={x.item}/>}
   {plan&&<div className="repair-plan"><strong>{x.status==='offered'?'Suggested plan':'Agreed plan'}</strong><p>{planText(plan.plan)}</p>{plan.note&&<p>{plan.note}</p>}{x.status==='offered'&&plan.plan.payer==='tenant'&&<p className="muted">{d.limit===null?'No signed agreement here says who pays for small repairs.':d.limit?`Your signed agreement says the tenant pays for small repairs up to ${rm(d.limit)} each.`:'Your signed agreement says the tenant pays only for damage they or their guests cause.'}</p>}</div>}
   {['change','decline','not_fixed'].includes(last.action)&&last.note&&<div className="repair-plan"><strong>{last.mine?'You':last.author}</strong><p>{last.note}</p></div>}
  </div>
  {!form&&x.can.length>0&&<div className="button-pair tenancy-actions">
   {can('agree')&&<button className="primary" disabled={r.busy} onClick={()=>act({do:'agree'},'Agreed. The landlord can see it.')}>Agree to this plan</button>}{can('confirm')&&<button className="primary" disabled={r.busy} onClick={()=>act({do:'confirm'},'Good. The repair is finished.')}>Yes, it is fixed</button>}
   {can('offer')&&<button className={x.status==='reported'?'primary':'secondary'} onClick={()=>setForm('offer')}>{x.status==='reported'?'Plan the repair':'Change the plan'}</button>}{ask&&can('offer')&&<button className="secondary" onClick={ask}>Ask vendors for a price</button>}{can('done')&&<button className="primary" onClick={()=>setForm('done')}>It is finished</button>}
   {can('not_fixed')&&<button className="secondary" onClick={()=>setForm('not_fixed')}>Not yet</button>}{can('change')&&<button className="secondary" onClick={()=>setForm('change')}>Ask for another plan</button>}{can('decline')&&<button className="text-button" onClick={()=>setForm('decline')}>Decline</button>}{can('withdraw')&&<button className="text-button" disabled={r.busy} onClick={()=>act({do:'withdraw'},'Withdrawn.')}>Withdraw</button>}</div>}
  {form&&<form className="repair-form tenancy-actions" onSubmit={send}>
   {form==='offer'&&<><div className="form-row"><label>Visit date<input type="date" name="visitOn" required min={d.today}/></label><label>Time<select name="visitTime">{Object.entries(visitTimes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div><div className="form-row"><label>Who pays?<select name="payer"><option value="landlord">Landlord</option><option value="tenant">Tenant</option></select></label><label>Price in RM, if you know it<input type="number" name="cost" min="0" step="0.01" inputMode="decimal"/></label></div>{d.limit!==null&&<p className="muted">{d.limit?`Small repairs up to ${rm(d.limit)} are for the tenant in your signed agreement.`:'In your signed agreement the tenant pays only for damage.'}</p>}</>}
   <label>{{offer:'Note (needed if the tenant pays)',change:'What would you like instead?',decline:'Reason',done:'What was done? (optional)',not_fixed:'What is still wrong?'}[form]}<textarea name="note" rows={2} maxLength={1000} required={['change','decline','not_fixed'].includes(form)} minLength={form==='decline'?10:undefined}/></label>
   {['done','not_fixed'].includes(form)&&<label>Photos (optional)<input name="photos" type="file" accept="image/*" multiple/></label>}
   <div className="button-pair"><button type="button" className="secondary" onClick={()=>setForm('')}>Cancel</button><button className="primary" disabled={r.busy}>{r.busy?'Sending…':'Send'}</button></div></form>}
  {x.steps.length>1&&<details className="repair-history tenancy-actions"><summary>All steps</summary><ol>{x.steps.map((s:any)=><li key={s.id}><strong>{said[s.action]}</strong><small>{s.mine?'You':s.author}, {day(s.at)}</small>{s.plan&&<p>{planText(s.plan)}</p>}{s.note&&<p>{s.note}</p>}{s.action!=='report'&&s.photos.length>0&&<PhotoStrip photos={s.photos} src="repair-photos" name={`${x.item}, ${said[s.action].toLowerCase()}`}/>}</li>)}</ol></details>}
 </article>;
}
