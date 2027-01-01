'use client';
import {day,useRecords,type Props} from './money-panels';
/** What to sort out around the first and last day, besides photos and keys. Each person ticks their own steps. */
export default function MoveList({tid,api,onChange}:{tid:string,api:Props['api'],onChange:()=>void}){
 const r=useRecords(`/tenancies/${tid}/move-list`,api,onChange),d=r.data;
 if(!d)return <>{r.waiting}</>;if(!d.lists.length)return null;
 return <>{r.messages}{d.lists.map((l:any)=>{const done=l.tasks.filter((t:any)=>t.doneOn).length;return <details className="record-area move-list" key={l.when} open={done<l.tasks.length||undefined}><summary><strong>{l.when==='in'?'Before the first day':'Before the last day'}</strong><span className={'badge '+(done===l.tasks.length?'green':'neutral')}>{done} of {l.tasks.length} done</span></summary>
  <ul>{l.tasks.map((t:any)=>{const late=!t.doneOn&&t.by<d.today,owner=t.mine?'You':t.who==='tenant'?'Tenant':'Landlord';return <li key={t.key}><label className="check-line"><input type="checkbox" checked={!!t.doneOn} disabled={!t.mine||r.busy} onChange={e=>r.run(()=>api(`/tenancies/${tid}/move-list`,{task:t.key,done:e.target.checked}),e.target.checked?'Marked as done.':'Marked as not done.')}/><span><strong>{t.title}</strong><small>{t.hint}</small></span></label><span className={late?'late':''}>{owner} · {t.doneOn?`done ${day(t.doneOn)}`:`by ${day(t.by)}`}</span></li>})}</ul></details>})}</>;
}
