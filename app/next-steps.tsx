'use client';
import Icon from './ui-icon';
export type Step={kind:string,workspace:'tenant'|'manager',page:string,title:string,detail:string,due?:string,tenancyId?:string};
const day=(s:string)=>new Date(s).toLocaleDateString('en-MY',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
/** Worked out by fixed rules from saved records. Nothing here is AI output. */
export default function NextSteps({steps,role,navigate,switchRole}:{steps:Step[],role:string,navigate:(page:string,tenancyId?:string)=>void,switchRole:()=>void}){
 const side=role==='tenant'?'tenant':'manager',here=steps.filter(s=>s.workspace===side),other=steps.length-here.length;
 const list=(title:string,rows:Step[])=>rows.length>0&&<><h3>{title} <span className="count">{rows.length}</span></h3><ul>{rows.map((s,i)=><li key={i}><button className="next-step-row" onClick={()=>navigate(s.page,s.tenancyId)}><span className="record-icon"><Icon name={s.kind==='date'?'clock':s.kind==='news'?'check':'mail'}/></span><span><strong>{s.title}</strong><small>{s.detail}{s.due&&` · ${day(s.due)}`}</small></span><Icon name="arrow"/></button></li>)}</ul></>;
 return <section className="next-steps" aria-label="What needs you">
  <div className="section-heading"><h2>What needs you</h2></div>
  {here.length?<>{list('Waiting for your response',here.filter(s=>s.kind==='response'))}{list('Coming up',here.filter(s=>s.kind==='date'))}{list('Recent',here.filter(s=>s.kind==='news').slice(0,5))}</>:<p className="muted">No open requests or key dates right now. They will appear here.</p>}
  {other>0&&<button className="text-button" onClick={switchRole}>{other} more in your {side==='tenant'?'landlord':'tenant'} workspace</button>}
 </section>;
}
