'use client';
import {useState} from 'react';
import TopicArt,{tone} from './topic-art';
export type Step={kind:string,workspace:'tenant'|'manager'|'vendor',page:string,title:string,detail:string,due?:string,tenancyId?:string};
const day=(s:string)=>new Date(s).toLocaleDateString('en-MY',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
/** Worked out by fixed rules from saved records. Nothing here is AI output. */
export default function NextSteps({steps,role,navigate,switchRole}:{steps:Step[],role:string,navigate:(page:string,tenancyId?:string)=>void,switchRole:()=>void}){
 const side=role==='tenant'||role==='vendor'?role:'manager',here=steps.filter(s=>s.workspace===side),other=steps.length-here.length;
 const [all,setAll]=useState(false),news=here.filter(s=>s.kind==='news').slice(0,5),rows=[...here.filter(s=>s.kind==='response'),...here.filter(s=>s.kind==='date'),...news],waiting=here.filter(s=>s.kind==='response').length,few=Math.max(6,waiting),shown=all?rows:rows.slice(0,few);
 return <section className="next-steps" aria-label="What needs you">
  <div className="section-heading"><h2>What needs you {waiting>0&&<span className="count">{waiting}</span>}</h2>{rows.length>few&&<button className="text-button" aria-expanded={all} onClick={()=>setAll(!all)}>{all?'Show fewer':`Show all ${rows.length}`}</button>}</div>
  {rows.length?<ul>{shown.map((s,i)=><li key={i}><button className={'next-step-row '+s.kind+' '+tone(s.page)} onClick={()=>navigate(s.page,s.tenancyId)}><TopicArt name={s.page}/><span><strong>{s.title}</strong><small>{s.detail}{s.due&&` · ${day(s.due)}`}</small></span></button></li>)}</ul>:<p className="muted">Nothing right now.</p>}
  {other>0&&<button className="text-button" onClick={switchRole}>{other} more in your other {new Set(steps.filter(s=>s.workspace!==side).map(s=>s.workspace)).size>1?'workspaces':'workspace'}</button>}
 </section>;
}
