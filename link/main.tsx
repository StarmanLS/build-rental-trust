import {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import Page from '@repo/app/page';
import TestSignIn from './signin';
import {fetch as api,go,onNavigate,setAsk} from './shims/env.js';
import {start,setUser} from './backend';
import {pages} from './shims/pdf.js';
const DIR='rental-trust-live-2';
const step=(t:string,p:number)=>{const s=document.getElementById('boot-step'),b=document.getElementById('boot-bar');if(s)s.textContent=t;if(b)b.style.width=p+'%'};
async function load(url:string,from:number,to:number,total:number){
 const inside=(window as any).__files?.[url];if(inside){const t=atob(inside),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);return u}
 const r=await window.fetch(url);if(!r.ok)throw new Error(`${url} did not load (${r.status})`);
 if(!r.body)return new Uint8Array(await r.arrayBuffer());
 const rd=r.body.getReader(),parts:Uint8Array[]=[];let n=0;for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;step('Loading…',from+(to-from)*Math.min(1,n/total))}
 const out=new Uint8Array(n);let o=0;for(const p of parts){out.set(p,o);o+=p.length}return out;
}
// One tab owns the saved copy. A second tab, or a browser without storage, uses a temporary one.
async function claim(){try{return await new Promise<boolean>(r=>{navigator.locks.request(DIR,{ifAvailable:true},l=>{r(!!l);return l?new Promise(()=>{}):undefined}).catch(()=>r(false))})}catch{return false}}
const idbWorks=()=>new Promise<boolean>(r=>{try{const q=indexedDB.open('rental-trust-probe');q.onsuccess=()=>{q.result.close();r(true)};q.onerror=()=>r(false);setTimeout(()=>r(false),3000)}catch{r(false)}});
function Shell({saved}:{saved:boolean}){
 const [nav,setNav]=useState({path:'/',n:0}),[mail,setMail]=useState<any[]|null>(null),[ask,setQ]=useState<any>(null),[doc,setDoc]=useState<any>(null),[copied,setCopied]=useState(''),dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{setAsk((message:string)=>new Promise(done=>setQ({message,done})));return onNavigate((path:string)=>{setNav(v=>({path,n:v.n+1}));window.scrollTo(0,0)}) as any},[]);
 const open=!!(mail||ask||doc);
 useEffect(()=>{const d=dialog.current!;if(open&&!d.open)d.showModal();if(!open&&d.open)d.close()},[open]);
 function close(){ask?.done(false);setMail(null);setQ(null);setDoc(null);setCopied('')}
 async function openLink(link:string,signOut:boolean){close();if(signOut)setUser(null);go(link)}
 useEffect(()=>{const click=async(e:MouseEvent)=>{const a=(e.target as Element).closest?.('a');const h=a?.getAttribute('href');if(!h)return;
  if(h==='/'){e.preventDefault();go('/')}
  else if(h.startsWith('/api/v1/')){e.preventDefault();const r=await api(h),kind=String(r.headers['content-type']||''),label=a!.textContent?.trim()||'Record';if(r.ok&&/pdf|image/.test(kind)){setDoc({name:label,text:'',pages:[]});try{const p=/pdf/.test(kind)?await pages(r.bytes):[{url:URL.createObjectURL(new Blob([r.bytes],{type:kind})),text:label}];setDoc((d:any)=>d?{...d,pages:p,text:p.map(x=>x.text).join('\n\n')}:d)}catch(e){console.error(e);setDoc({name:label,text:'This could not be shown here.'})}return}
   const t=new TextDecoder().decode(r.bytes);let text=t;if(/html/.test(kind)){const d=new DOMParser().parseFromString(t,'text/html');d.querySelectorAll('style,script,title').forEach(x=>x.remove());d.querySelectorAll('p,li,tr,h1,h2,h3,div,section').forEach(x=>x.append('\n'));text=(d.body.textContent||'').replace(/\n\s*\n+/g,'\n\n').trim()}else try{const j=JSON.parse(t);text=r.ok?JSON.stringify(j,null,2):j.message}catch{}setDoc({text,name:/filename="([^"]+)"/.exec(r.headers['content-disposition']||'')?.[1]||'Record'})}
  else if(h.startsWith('http://localhost:5199/')){e.preventDefault();go(h)}};
  document.addEventListener('click',click);return()=>document.removeEventListener('click',click)},[]);
 async function reset(){setQ({message:'Start over? Everything added in this browser will be removed.',done:async(ok:boolean)=>{if(!ok)return;setUser(null);try{Object.keys(localStorage).filter(k=>k.startsWith('rental-trust')).forEach(k=>localStorage.removeItem(k));localStorage.setItem('rental-trust-app:reset','1')}catch{}window.location.reload()}})}
 return <>
  {nav.path==='/test-sign-in'?<TestSignIn key={nav.n}/>:<Page key={nav.n}/>}
  <footer className="page-links"><button onClick={async()=>setMail(await (await api('/api/v1/local-mail')).json())}>Messages</button><button onClick={reset}>Start over</button></footer>
  <dialog ref={dialog} className="page-dialog" onCancel={e=>{e.preventDefault();close()}} aria-label="Rental Trust">
   {ask?<><p>{ask.message}</p><div className="button-pair"><button className="secondary" onClick={close}>Cancel</button><button className="primary" onClick={()=>{const d=ask.done;setQ(null);d(true)}}>Continue</button></div></>
   :doc?<><h2>{doc.name}</h2>{doc.pages?doc.pages.length?<div className="doc-pages">{doc.pages.map((p:any,i:number)=><img key={i} src={p.url} alt={`Page ${i+1}: ${p.text.slice(0,2000)}`}/>)}</div>:<p role="status">Opening…</p>:<pre>{doc.text}</pre>}<div className="button-pair"><button className="secondary" onClick={()=>navigator.clipboard.writeText(doc.text).then(()=>setCopied('Copied'),()=>setCopied('Select the text to copy it'))}>{copied||'Copy'}</button><button className="primary" onClick={close}>Close</button></div></>
   :mail&&<><h2>Messages</h2><p>Invitations and notices from Rental Trust.</p>{!mail.length&&<p><strong>Nothing yet.</strong> Invite a tenant to see the invitation arrive.</p>}<ul>{mail.map(m=>{const inv=m.link.includes('invite=');return <li key={m.id}><strong>{m.subject}</strong><small>To {m.recipient}</small><button className="secondary" onClick={()=>openLink(m.link,inv)}>{inv?'Sign out and open invitation':'Open link'}</button></li>})}</ul><button className="primary" onClick={close}>Close</button></>}
  </dialog></>;
}
(async()=>{
 try{
  let reset=false;try{reset=localStorage.getItem('rental-trust-app:reset')==='1'||localStorage.getItem('rental-trust-app:first')==='1';localStorage.removeItem('rental-trust-app:reset');
   // The first visit fills the database. If the page is closed in the middle, the next visit begins again.
   const known=reset||!(await indexedDB.databases?.())?.some(d=>d.name==='/pglite/'+DIR);if(known)localStorage.setItem('rental-trust-app:first','1')}catch{}
  if(reset)await new Promise<void>(r=>{try{const q=indexedDB.deleteDatabase('/pglite/'+DIR);q.onsuccess=q.onerror=q.onblocked=()=>r()}catch{r()}});
  let saved=await idbWorks()&&await claim();
  const [wasm,init,fs]=await Promise.all([load('pglite.wasm',5,70,9086480),load('initdb.wasm',5,6,298788),load('pglite-data.bin',5,60,6242272)]);
  step('Almost ready…',80);
  const telling=(d:number)=>step('Preparing your homes…',80+d*19);
  const photo=(name:string)=>load(name,80,80,350000);
  const options=async()=>({pgliteWasmModule:await WebAssembly.compile(wasm),initdbWasmModule:await WebAssembly.compile(init),fsBundle:new Blob([fs]),relaxedDurability:true});
  try{await start(await options(),photo,telling,saved?'idb://'+DIR:undefined)}catch(e){if(!saved)throw e;console.error(e);saved=false;setUser(null);await start(await options(),photo,telling)}
  if(!saved)setUser(null);try{localStorage.removeItem('rental-trust-app:first')}catch{}
  createRoot(document.getElementById('root')!).render(<Shell saved={saved}/>);
 }catch(e){console.error(e);step('Rental Trust could not start here. '+(e instanceof Error?e.message:'')+' Try reloading, or open the link in Safari or Chrome.',100)}
})();
