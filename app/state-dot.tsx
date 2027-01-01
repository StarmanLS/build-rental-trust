'use client';
import {useState} from 'react';
type Month={state:string,daysLate?:number};
const words:Record<string,string>={paid:'Paid',part:'Part paid',overdue:'Overdue',due:'Due soon',upcoming:'Upcoming'};
/** One circle for each month of rent. Its word shows on hover, tap or keyboard focus, and is always there for screen readers. */
export default function StateDot({month:m}:{month:Month}){
 const [open,setOpen]=useState(false),late=m.state==='paid'&&!!m.daysLate,word=late?'Delayed':words[m.state];
 return <button type="button" className={'state-dot '+m.state+(late?' late':'')+(open?' open':'')} aria-label={word} onClick={()=>setOpen(true)} onMouseLeave={()=>setOpen(false)} onBlur={()=>setOpen(false)} onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}><i aria-hidden="true"/><span aria-hidden="true">{word}</span></button>;
}
