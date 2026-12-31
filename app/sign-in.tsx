'use client';
import {useEffect,useState,type FormEvent,type ReactNode} from 'react';
import Icon from './ui-icon';
type Api=(path:string,body?:unknown)=>Promise<any>;
type Pending={id:string,token:string};
const DAY=24*60*60*1000;
// Private links are kept in this browser while a person signs in, then removed. A link is useless to any other account.
export function savePending(kind:'invite'|'confirm-email'|'passport',value:Pending){try{localStorage.setItem('rental-trust:'+kind,JSON.stringify({...value,until:Date.now()+DAY}))}catch{}}
export function readPending(kind:'invite'|'confirm-email'|'passport'):Pending|null{try{const x=JSON.parse(localStorage.getItem('rental-trust:'+kind)||'null');if(x&&x.until>Date.now()&&x.id&&x.token)return {id:String(x.id),token:String(x.token)};clearPending(kind)}catch{}return null}
export function clearPending(kind:'invite'|'confirm-email'|'passport'){try{localStorage.removeItem('rental-trust:'+kind)}catch{}}
export function signInProblem(code:string){
 if(code==='access_denied')return 'You cancelled sign-in. Nothing has changed.';
 if(['invalid_code','state_mismatch','state_not_found'].includes(code))return 'That sign-in expired or was already used. Please try again.';
 return 'Sign-in did not finish. Please try again.';
}
export async function startSignIn(providerId:string){
 const r=await fetch('/api/auth/sign-in/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:providerId,callbackURL:'/?welcome=1',errorCallbackURL:'/',disableRedirect:true})});
 const j=await r.json().catch(()=>null);
 if(r.status===429)throw new Error('Too many sign-in attempts. Wait a minute, then try again.');
 if(!r.ok||!j?.url)throw new Error('Sign-in is not available right now. Please try again.');
 location.assign(j.url);
}
export function InviteNote({children}:{children:ReactNode}){return <div className="info-box"><Icon name="mail"/><p>{children}</p></div>}
export function SignInCard({identity,busy,invited,onStart}:{identity:{mode:string,label:string},busy:boolean,invited:boolean,onStart:()=>void}){
 const [help,setHelp]=useState(false);
 return <section className="auth-card" aria-labelledby="sign-in-title"><div className="auth-card-heading"><h2 id="sign-in-title">Welcome to Rental Trust</h2><p>One sign-in for tenants, landlords and agents.</p></div>
  {invited&&<InviteNote>You have a tenancy invitation. Sign in and we’ll bring you back to it.</InviteNote>}
  <button className="primary full" disabled={busy} onClick={onStart}>{busy?'Opening sign-in…':'Continue with MyDigital ID'}<Icon name="arrow"/></button>
  <button className="text-button" aria-expanded={help} aria-controls="other-sign-in" onClick={()=>setHelp(!help)}>No MyDigital ID?</button>
  <p id="other-sign-in" className="sign-in-help" hidden={!help}>Other ways to sign in are not available yet. For now, Rental Trust can only be used with MyDigital ID.</p>
  {identity.mode==='mock'&&<div className="test-accounts"><span>{identity.label}</span><p className="sign-in-help">This local preview uses a stand-in page with fictional people. No real identity is checked.</p></div>}
 </section>;
}
export function ContactEmail({name,pendingEmail,invited,busy,api,act,refresh}:{name:string,pendingEmail:string|null,invited:boolean,busy:boolean,api:Api,act:(fn:()=>Promise<unknown>,success?:string)=>Promise<void>,refresh:()=>Promise<unknown>}){
 const [changing,setChanging]=useState(false),[mail,setMail]=useState<{id:string,subject:string,link:string}[]|null>(null),[mailError,setMailError]=useState(false);
 const waiting=!!pendingEmail&&!changing;
 async function loadMail(){setMailError(false);setMail(null);try{setMail((await api('/local-mail')).filter((m:any)=>m.recipient===pendingEmail).slice(0,1))}catch{setMail([]);setMailError(true)}}
 useEffect(()=>{if(waiting)loadMail()},[waiting,pendingEmail]);
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const email=new FormData(e.currentTarget).get('email');await act(async()=>{await api('/me/contact-email',{email});setChanging(false);await loadMail()})}
 return <main className="setup-page"><div className="setup-layout"><section><span className="overline">YOUR CONTACT EMAIL</span><h1>Where can<br/>{' '}we reach you?</h1><p>Hi, {name}. Signing in doesn’t give us your email, so tell us where to send invitations and notices.</p><div className="trust-line"><Icon name="shield"/> Your email isn’t used to check who you are.</div></section>
  <div className="setup-card">{invited&&<InviteNote>Use the email address your tenancy invitation was sent to.</InviteNote>}
  {waiting?<><span className="step-chip">Waiting for you to confirm</span><h2>Check your inbox.</h2><p>We sent a link to <strong>{pendingEmail}</strong>. Open it in this browser within one hour.</p>
   <div className="local-mailbox" aria-live="polite"><span className="overline">LOCAL MAILBOX</span>{mail===null?<p>Opening the local mailbox…</p>:mailError?<><p role="alert">The local mailbox could not be opened.</p><button className="text-button" onClick={loadMail}>Try again</button></>:mail.length?mail.map(m=><a key={m.id} href={m.link}>{m.subject}<Icon name="arrow"/></a>):<p>No message yet.</p>}<small>This preview sends no real email. Messages arrive here instead.</small></div>
   <div className="contact-actions"><button className="secondary" disabled={busy} onClick={()=>refresh()}>I’ve confirmed it</button><button className="text-button" onClick={()=>setChanging(true)}>Use a different email</button></div></>
  :<form onSubmit={submit}><span className="step-chip">First-time setup</span><h2>Add your contact email.</h2><label>Contact email<input type="email" name="email" autoComplete="email" placeholder="name@example.invalid" required maxLength={200} autoFocus/></label><p className="sign-in-help">This preview accepts made-up addresses ending in @example.invalid only.</p><button className="primary full" disabled={busy}>{busy?'Sending…':'Send confirmation link'}<Icon name="arrow"/></button>{pendingEmail&&<button type="button" className="text-button" onClick={()=>setChanging(false)}>Keep {pendingEmail}</button>}</form>}
  </div></div></main>;
}
