'use client';
import {useState} from 'react';
type Month={state:string,due:string,ends:string,paidOn?:string|null,daysLate?:number};
const words:Record<string,string>={paid:'Paid',part:'Part paid',overdue:'Overdue',due:'Due soon',upcoming:'Upcoming'},round=2*Math.PI*8.75;
const date=(d:string,year=true)=>new Date(d+'T00:00:00Z').toLocaleDateString('en-MY',{day:'numeric',month:'short',...(year?{year:'numeric'}:{}),timeZone:'UTC'});
/** "1 Jan – 31 Mar 2027", with both years when they differ. */
export const range=(from:string,to:string)=>`${date(from,from.slice(0,4)!==to.slice(0,4))} – ${date(to)}`;
/** One circle for each rent payment. Hover, tap or keyboard focus shows its word, or the dates when a payment was delayed. Screen readers always get both. */
export default function StateDot({month:m,every=1}:{month:Month,every?:number}){
 const [open,setOpen]=useState(false),n=m.state==='paid'&&m.paidOn?m.daysLate||0:0,unit=n===1?'day':'days';
 return <button type="button" className={'state-dot '+m.state+(n?' late':'')+(open?' open':'')} aria-label={n?`Delayed ${n} ${unit}. Due ${date(m.due)}, paid ${date(m.paidOn!)}`:words[m.state]} onClick={()=>setOpen(true)} onMouseLeave={()=>setOpen(false)} onBlur={()=>setOpen(false)} onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}>
  {n?<><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="8.75" stroke="#1f883d"/><circle cx="10" cy="10" r="8.75" stroke="#f5b82e" strokeDasharray={`${Math.min(n,30)/30*round} ${round}`} transform="rotate(-90 10 10)"/>{n<100&&<text x="10" y="13.4" textAnchor="middle">{n}</text>}</svg>
   <span className="delay-card" aria-hidden="true"><b>Delayed <span><em>{n}</em> {unit}</span></b>{every>1&&<small>For <strong>{range(m.due,m.ends)}</strong></small>}<small>Due <strong>{date(m.due)}</strong></small><small>Paid <strong>{date(m.paidOn!)}</strong></small></span></>
  :<><i aria-hidden="true"/><span aria-hidden="true">{words[m.state]}</span></>}
 </button>;
}
