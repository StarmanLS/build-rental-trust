import {useEffect,useState,type FormEvent} from 'react';
import Icon from '@repo/app/ui-icon';
import {fetch,go} from './shims/env.js';
export default function ChooseAccount(){
 const [people,setPeople]=useState<any[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{fetch('/test-identity/requests/local').then((r:any)=>r.json()).then((j:any)=>setPeople(j.people))},[]);
 async function answer(body:unknown){setBusy(true);setError('');const r=await fetch('/test-identity/requests/local',{method:'POST',body:JSON.stringify(body)} as any),j=await r.json();if(!r.ok){setError(j.message);setBusy(false);return}go(j.redirect)}
 return <div className="app"><header className="topbar"><a className="brand" href="/" aria-label="Rental Trust home"><span className="brand-icon"><Icon name="home"/></span>rental<span>trust</span><span className="brand-dot"/></a></header>
  <main className="test-sign-in-page"><div className="role-intro"><span className="overline">SIGN IN</span><h1>Choose your account</h1><p>One account for renting, letting and managing.</p></div>
  <div className="setup-card">{error&&<div className="global-message error" role="alert">{error}</div>}
   <ul className="test-people">{people.map(p=><li key={p.subject}><button disabled={busy} onClick={()=>answer({action:'person',subject:p.subject})}><span className="record-icon"><Icon name="user"/></span><span><strong>{p.name}</strong><small>{p.note}</small></span><Icon name="arrow"/></button></li>)}</ul>
   <form onSubmit={(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();answer({action:'new',name:new FormData(e.currentTarget).get('name')})}}><h3>New to Rental Trust?</h3><label>Your name<input name="name" minLength={2} maxLength={60} autoComplete="off" required/></label><button className="secondary" disabled={busy}>Create account <Icon name="arrow"/></button></form>
   <button className="text-button" onClick={()=>go('/')}>Back</button></div></main></div>;
}
