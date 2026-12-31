'use client';
import {useEffect,useState,type FormEvent} from 'react';
import Icon from '../ui-icon';
type Person={subject:string,name:string,note:string};
export default function TestSignIn(){
 const [people,setPeople]=useState<Person[]|null>(null),[request,setRequest]=useState(''),[ended,setEnded]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function load(id:string){
  setEnded('');try{const r=await fetch('/test-identity/requests/'+encodeURIComponent(id)),j=await r.json();if(!r.ok)setEnded(j.message||'This test sign-in cannot continue.');else setPeople(j.people)}catch{setEnded('The test sign-in page could not load.')}
 }
 useEffect(()=>{const id=new URLSearchParams(location.search).get('request')||'';setRequest(id);if(id)load(id);else setEnded('Start from the Rental Trust sign-in page.')},[]);
 async function answer(body:unknown){
  setBusy(true);setError('');
  try{const r=await fetch('/test-identity/requests/'+encodeURIComponent(request),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),j=await r.json();if(r.status===410){setEnded(j.message);setBusy(false);return}if(!r.ok)throw new Error(j.message);location.assign(j.redirect)}
  catch(e){setError(e instanceof Error&&e.message?e.message:'Please try again');setBusy(false)}
 }
 function add(e:FormEvent<HTMLFormElement>){e.preventDefault();answer({action:'new',name:new FormData(e.currentTarget).get('name')})}
 return <div className="app"><header className="topbar"><a className="brand" href="/" aria-label="Rental Trust home"><span className="brand-icon"><Icon name="home"/></span>rental<span>trust</span><span className="brand-dot"/></a></header>
  <main className="test-sign-in-page"><div className="role-intro"><span className="overline">LOCAL PREVIEW ONLY</span><h1>Test sign-in</h1><p>This is not MyDigital ID. No real identity is checked.</p></div>
  {ended?<div className="empty-state" role="alert"><Icon name="clock"/><h3>This page has ended.</h3><p>{ended}</p><a className="secondary" href="/">Back to sign-in</a></div>:!people?<div className="loading" role="status">Loading test people…</div>:<div className="setup-card">
   {error&&<div className="global-message error" role="alert">{error}</div>}
   <h2>Choose a fictional person</h2><ul className="test-people">{people.map(p=><li key={p.subject}><button disabled={busy} onClick={()=>answer({action:'person',subject:p.subject})}><span className="record-icon"><Icon name="user"/></span><span><strong>{p.name}</strong><small>{p.note}</small></span><Icon name="arrow"/></button></li>)}</ul>
   <form onSubmit={add}><h3>Or add a new test person</h3><label>Fictional name<input name="name" minLength={2} maxLength={60} autoComplete="off" required/></label><button className="secondary" disabled={busy}>Continue as new person <Icon name="arrow"/></button></form>
   <div className="test-problems"><h3>Try what happens when</h3><div><button className="secondary" disabled={busy} onClick={()=>answer({action:'fail'})}>Sign-in fails</button><button className="secondary" disabled={busy} onClick={()=>answer({action:'expire'})}>Sign-in expires</button></div></div>
   <button className="text-button" disabled={busy} onClick={()=>answer({action:'cancel'})}>Cancel and go back</button>
  </div>}</main></div>;
}
