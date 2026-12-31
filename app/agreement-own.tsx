'use client';
import {useEffect,useState} from 'react';
import {AiGlow,AiOrb} from './ai-glow';
import {ideas,legalCheck,type Finding} from '../server/legal-check';
import type {Options,Use} from '../server/agreement-text';
type Fav={id:string,kind:'item'|'rule',use:Use,value:string};
type Api=(path:string,body?:unknown)=>Promise<any>;
const message=(e:unknown)=>e instanceof Error?e.message:'Something went wrong. Try again.';
const Heart=({on}:{on:boolean})=><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 20.500S3.500 15.500 3.500 9.300A4.700 4.700 0 0 1 12 6.600a4.700 4.700 0 0 1 8.500 2.700c0 6.200-8.500 11.200-8.500 11.200Z" fill={on?'#ef4e60':'none'} stroke={on?'#ef4e60':'#222'} strokeWidth="1.800" strokeLinejoin="round"/></svg>;
/** The person's saved items and rules. They belong to the account, so they are there for every property. */
export function useFavourites(api:Api,use:Use){
 const [all,setAll]=useState<Fav[]>([]),[error,setError]=useState('');
 useEffect(()=>{let live=true;api('/favourites').then(x=>live&&setAll(x),e=>live&&setError(message(e)));return()=>{live=false}},[]);
 const list=(kind:Fav['kind'])=>all.filter(f=>f.kind===kind&&f.use===use),find=(kind:Fav['kind'],value:string)=>list(kind).find(f=>f.value===value);
 async function toggle(kind:Fav['kind'],value:string){setError('');try{const f=find(kind,value);await (f?api(`/favourites/${f.id}/remove`,{}):api('/favourites',{kind,use,value}));setAll(await api('/favourites'))}catch(e){setError(message(e))}}
 return {list,find,toggle,error};
}
type Favourites=ReturnType<typeof useFavourites>;
const FavButton=({fav,kind,value}:{fav:Favourites,kind:Fav['kind'],value:string})=>{const on=!!fav.find(kind,value);return <button type="button" className="fav" aria-pressed={on} aria-label={`${on?'Remove from':'Save to'} favourites: ${value}`} onClick={()=>fav.toggle(kind,value)}><Heart on={on}/></button>};
const Saved=({fav,kind,used,add}:{fav:Favourites,kind:Fav['kind'],used:string[],add:(v:string)=>void})=>{const left=fav.list(kind);return left.length?<div className="saved"><strong><Heart on/> Your favourites</strong><ul>{left.map(f=><li key={f.id}><button type="button" disabled={used.includes(f.value)} onClick={()=>add(f.value)}>{used.includes(f.value)?'Added: ':'Add: '}{f.value}</button><FavButton fav={fav} kind={kind} value={f.value}/></li>)}</ul></div>:null};
export function OwnItems({o,set,fav}:{o:Options,set:(x:Partial<Options>)=>void,fav:Favourites}){
 const [text,setText]=useState(''),list=o.addedItems,add=(v:string)=>{const x=v.trim().replace(/\s+/g,' ');if(x.length<2||list.length>=20)return;if(!list.some(y=>y.toLowerCase()===x.toLowerCase()))set({addedItems:[...list,x]});setText('')};
 return <div className="own">{list.length>0&&<ul className="own-list">{list.map(v=><li key={v}><span>{v}</span><FavButton fav={fav} kind="item" value={v}/><button type="button" className="text-button" aria-label={`Remove ${v}`} onClick={()=>set({addedItems:list.filter(x=>x!==v)})}>Remove</button></li>)}</ul>}
  <div className="own-add"><label>Add something else<input value={text} maxLength={40} placeholder="Piano, water filter, study lamp" onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add(text)}}}/></label><button type="button" className="secondary" disabled={text.trim().length<2||list.length>=20} onClick={()=>add(text)}>Add item</button></div><Saved fav={fav} kind="item" used={list} add={add}/></div>;
}
const Notice=({f,use}:{f:Finding,use?:(v:string)=>void})=><div className={'legal '+f.level} role="status"><strong>{f.level==='stop'?'This is not allowed':'This may not hold up'}</strong><p>{f.why} <span>{f.law}.</span></p>{use&&<><p className="better"><b>A lawful way to say it</b>{f.instead}</p><button type="button" className="secondary" onClick={()=>use(f.instead)}>Use this wording</button></>}</div>;
export const LegalNotes=({text,use}:{text:string,use:Use})=>{const found=legalCheck(text,use);return found.length?<div className="legal-notes"><h4>Rules to talk about before you sign</h4>{found.map(f=><Notice key={f.id+f.line} f={f}/>)}</div>:null};
export function OwnRules({o,set,use,fav,aiHelp,ask}:{o:Options,set:(x:Partial<Options>)=>void,use:Use,fav:Favourites,aiHelp:boolean,ask:(text:string)=>Promise<any>}){
 const list=o.extra.split(/\n+/).map(x=>x.trim()).filter(Boolean),[text,setText]=useState(''),[advice,setAdvice]=useState<any>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),draft=text.trim().replace(/\s+/g,' '),found=draft.length>4?legalCheck(draft,use):[],save=(l:string[])=>set({extra:l.join('\n')}),full=[...list,draft].join('\n').length>3000;
 const change=(v:string)=>{setText(v);setAdvice(null);setError('')},add=(v:string)=>{const x=v.trim().replace(/\s+/g,' ');if(x&&!list.includes(x))save([...list,x]);change('')};
 async function help(){setBusy(true);setError('');try{setAdvice(await ask(draft))}catch(e){setError(message(e))}finally{setBusy(false)}}
 return <div className="own">{list.length>0&&<ul className="own-list rules">{list.map((v,i)=>{const bad=legalCheck(v,use);return <li key={v} className={bad.length?'flag':''}><span>{v}</span><FavButton fav={fav} kind="rule" value={v}/><button type="button" className="text-button" aria-label={`Remove rule: ${v}`} onClick={()=>save(list.filter(x=>x!==v))}>Remove</button>{bad.map(f=><Notice key={f.id} f={f} use={n=>save([...new Set(list.map((x,j)=>j===i?n:x))])}/>)}</li>})}</ul>}
  {(()=>{const field=<label className="words">Write your own rule<textarea rows={3} maxLength={300} value={text} placeholder={use==='home'?'Bicycles stay inside the home.':'Deliveries use the back entrance.'} onChange={e=>change(e.target.value.replace(/\n/g,' '))}/></label>;return aiHelp?<AiGlow busy={busy} label={busy?'Thinking about your rule':'AI can check this rule'}>{field}<button type="button" className="ai-ask" disabled={draft.length<5||busy} onClick={help}><AiOrb busy={busy}/>{busy?'Asking…':'Ask AI to check it'}</button></AiGlow>:field})()}
  {found.map(f=><Notice key={f.id} f={f} use={change}/>)}{draft.length>4&&!found.length&&<p className="legal-clear">No common legal problem found. This check does not see everything.</p>}
  {advice?.ai&&<div role="status"><AiGlow label="AI suggestion"><p><b>{{fine:'Looks fine',care:'Take care',stop:'Not allowed'}[advice.ai.verdict as 'fine']}</b></p><p>{advice.ai.why}</p><p className="better"><b>Suggested wording</b>{advice.ai.instead}</p><button type="button" className="secondary" onClick={()=>change(advice.ai.instead)}>Use this wording</button><small>AI can be wrong. A lawyer should check anything important.</small></AiGlow></div>}{advice&&!advice.ai&&<p className="muted">The AI could not answer. The fixed legal check above still works.</p>}{error&&<p className="error" role="alert">{error}</p>}
  <div className="button-pair"><button type="button" className="secondary" disabled={draft.length<5||full||found.some(f=>f.level==='stop')} onClick={()=>add(draft)}>Add rule</button></div>
  <Saved fav={fav} kind="rule" used={list} add={add}/>
  <div className="saved"><strong>Ideas</strong><ul>{ideas[use].filter(x=>!list.includes(x)).map(x=><li key={x}><button type="button" onClick={()=>add(x)}>Add: {x}</button><FavButton fav={fav} kind="rule" value={x}/></li>)}</ul></div>{fav.error&&<p className="error" role="alert">{fav.error}</p>}</div>;
}
