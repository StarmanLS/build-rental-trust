'use client';
import {useState} from 'react';
import {PHOTO_LIMIT,listingSteps,photoTour,publicWords} from '../server/listing-guide';
import {HomePage,asVisitor} from './homes-panel';
import ListingEditor from './listing-editor';
import {day,toPicture} from './money-panels';
import PropertyWorkspace from './property-workspace';
import Icon from './ui-icon';
type Api=(path:string,body?:unknown)=>Promise<any>;
const tabs=[['steps','Get ready'],['photos','Photos'],['details','Details'],['checks','Checks'],['preview','What tenants see']] as const;
type Tab=typeof tabs[number][0];
/** Everything a landlord does to put one home online, in one place. */
export default function ListingGuide({property:p,api,today,onSaved,start='steps'}:{property:any,api:Api,today:string,onSaved:()=>Promise<unknown>,start?:Tab}){
 const [tab,setTab]=useState<Tab>(start),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[extra,setExtra]=useState('');
 const {steps,done,ready}=listingSteps(p,today),live=p.listing_status==='published',ended=p.listing_status==='withdrawn',next=steps.find(s=>s.needed&&!s.done)||steps.find(s=>!s.done);
 async function run(fn:()=>Promise<unknown>,message:string){setBusy(true);setError('');setNotice('');try{await fn();setNotice(message)}catch(e){setError(e instanceof Error?e.message:'Unable to save')}finally{await onSaved();setBusy(false)}}
 const add=(room:string,files:FileList|null)=>{const list=[...(files||[])];if(list.length)run(async()=>{for(const f of list)await api(`/properties/${p.id}/photos`,{filename:'photo.jpg',roomArea:room,contentBase64:await small(f),syntheticOnly:true});setExtra('')},list.length===1?`Photo added to ${room.toLowerCase()}.`:`${list.length} photos added to ${room.toLowerCase()}.`)};
 const move=(id:string,action:string,message:string)=>run(()=>api(`/property-photos/${id}`,{action}),message);
 return <div className="listing-guide"><div className="guide-tabs" role="tablist" aria-label="Listing">{tabs.map(([k,v])=><button key={k} role="tab" aria-selected={tab===k} onClick={()=>{setTab(k);setError('');setNotice('')}}>{v}</button>)}</div>
  {error&&<p className="error" role="alert">{error}</p>}{notice&&<p role="status" className="review-notice">{notice}</p>}
  {tab==='steps'&&<><div className="guide-progress"><div><h3>{p.held_reason?'Taken down for now':live?'Your home is online':ready?'Ready to go online':`${done} of ${steps.length} done`}</h3><p>{ended?'This listing was withdrawn and cannot be used again.':p.held_reason?'A reviewer took this listing down.':live&&p.rented_until?`Hidden from search, because it is rented until ${day(p.rented_until)}.`:live?'People who are signed in can find it.':next?`Next: ${next.label.toLowerCase()}.`:'Everything is in place.'}</p></div><progress max={steps.length} value={done} aria-label={`${done} of ${steps.length} steps done`}/></div>
   {p.held_reason&&<div className="tenancy-note"><strong>What the reviewer said</strong><p>{p.held_reason}</p><p>Correct it. A reviewer then releases the listing.</p></div>}
   <ul className="guide-steps">{steps.map(s=><li key={s.key} className={s.done?'done':''}><span className="guide-tick" aria-hidden="true">{s.done?'✓':''}</span><div><strong>{s.label}</strong>{!s.done&&<p>{s.hint}</p>}</div>{s.done?<span className="badge green">Done</span>:<button className="text-button" aria-label={`Open: ${s.label}`} onClick={()=>setTab(s.go)}>{s.needed?'Needed':'Helps'} <Icon name="arrow"/></button>}</li>)}</ul>
   {publicWords(p).fair&&<p className="tenancy-note">Some words may be about who can rent, not the home. Describe the place, and let everyone ask to see it.</p>}
   {!ended&&(live?<button className="secondary full" disabled={busy} onClick={()=>run(()=>api(`/properties/${p.id}/listing-status`,{status:'paused'}),'Paused. Nobody new can find it.')}>Take it offline</button>:<button className="primary full" disabled={busy||!ready||!!p.held_reason} onClick={()=>run(()=>api(`/properties/${p.id}/listing-status`,{status:'published'}),'Your home is online.')}>Put it online</button>)}</>}
  {tab==='photos'&&<><p className="modal-description">Stand in a corner, use daylight and keep the phone level. The first photo is the one people see in search. {p.photos.length} of {PHOTO_LIMIT} used.</p><div className="tour-rooms">{photoTour(p,p.photos).map(r=><section key={r.name}><div className="section-heading"><h3>{r.name}</h3><label className="text-button file-button">{busy?'Please wait…':r.photos.length?'Add more':'Add photos'}<input type="file" accept="image/*" multiple disabled={busy} aria-label={`Add photos of ${r.name}`} onChange={e=>{add(r.name,e.target.files);e.target.value=''}}/></label></div>
    {r.photos.length?<div className="tour-photos">{r.photos.map(f=><div key={f.id}><img src={`/api/v1/property-photos/${f.id}`} alt={r.name}/>{f.is_cover?<span className="badge green">First photo</span>:<button className="text-button" disabled={busy} aria-label={`Show this ${r.name} photo first`} onClick={()=>move(f.id,'cover','This photo now comes first.')}>Show first</button>}<button className="text-button" disabled={busy} aria-label={`Remove this ${r.name} photo`} onClick={()=>{if(confirm('Remove this photo?'))move(f.id,'remove','Photo removed.')}}>Remove</button></div>)}</div>:<p className="muted">No photo yet.</p>}</section>)}
    <form className="tour-extra" onSubmit={e=>e.preventDefault()}><label>Another place<input value={extra} onChange={e=>setExtra(e.target.value)} placeholder="Balcony, pool, parking" maxLength={80}/></label><label className={'secondary file-button'+(extra.trim().length<2?' off':'')}>Add photos<input type="file" accept="image/*" multiple disabled={busy||extra.trim().length<2} aria-label="Add photos of another place" onChange={e=>{add(extra.trim(),e.target.files);e.target.value=''}}/></label></form></div>
   <p className="evidence-note"><Icon name="lock"/> Hidden details, such as where a photo was taken, are removed. Leave out people, papers and unit numbers.</p></>}
  {tab==='details'&&<ListingEditor property={p} onSaved={onSaved}/>}
  {tab==='checks'&&<PropertyWorkspace propertyId={p.id} api={api} onSaved={onSaved} photos={false}/>}
  {tab==='preview'&&(p.listing_rent_minor==null?<div className="empty-state"><Icon name="home"/><h3>Nothing to show yet.</h3><p>Add the rent, size and dates first.</p><button className="secondary" onClick={()=>setTab('details')}>Add details</button></div>:<HomePage h={asVisitor(p)} api={api}/>)}
 </div>;
}
/** Shrinks a phone photo until it fits the 1 MB limit. */
async function small(f:File){for(const size of [1800,1400,1000]){const x=await toPicture(f,size);if(x.length<=1398100)return x}throw new Error('This photo is too large. Try a different one.')}
