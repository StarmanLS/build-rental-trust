import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import {canPrint,wrap} from './agreement-pdf';
import type {DatabasePort} from './db';
import {malaysiaToday} from './dates';
import {agreedDates} from './key-dates';
import {payEveryWords,ringgit} from './money-rules';
import {rentFor} from './payments';
import {nameSQL,tenancyFor} from './tenancy-access';
const day=(s:string)=>new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
const esc=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const safe=(s:string)=>canPrint(s)?s:'(Written in letters this PDF cannot show. Read it in Rental Trust.)';
const stateName:Record<string,string>={paid:'Paid',part:'Part paid',overdue:'Overdue',due:'Due soon',upcoming:'Upcoming'};
const slipName:Record<string,string>={matched:'Details match. Not confirmed by the landlord',needs_check:'Not checked yet. Not counted',received:'Landlord confirmed that it arrived',not_received:'Landlord could not find it. Not counted'};
const text=(s:string)=>s.replace(/[\\;,]/g,c=>'\\'+c).replace(/\r?\n/g,'\\n');
/** Calendar lines may hold 75 bytes. Longer ones continue on the next line after a space. */
function fold(line:string){const out:string[]=[];let part='';for(const c of line){if(Buffer.byteLength(part+c)>74){out.push(part);part=' '}part+=c}out.push(part);return out.join('\r\n')}
/** Copies that either person of a tenancy can keep: the rent record, the messages and the dates. */
export class ExportService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 private async names(tid:string){return (await this.db.query(`SELECT ${nameSQL('t.creator_id')} landlord,(SELECT ${nameSQL('m.user_id')} FROM participants m WHERE m.tenancy_id=t.id AND m.user_id<>t.creator_id LIMIT 1) tenant FROM tenancies t WHERE t.id=$1`,[tid])).rows[0]}
 async rent(actor:string,tid:string,preview:boolean){
  const t=await tenancyFor(this.db,actor,tid),today=this.today(),[r,who,slips]=await Promise.all([rentFor(this.db,t,today),this.names(tid),this.db.query("SELECT amount_minor amount,to_char(paid_on,'YYYY-MM-DD') \"on\",reference,status FROM payment_slips WHERE tenancy_id=$1 ORDER BY paid_on NULLS LAST,created_at",[tid]).then(x=>x.rows)]);
  const doc=await PDFDocument.create(),normal=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold),ink=rgb(.13,.13,.13),grey=rgb(.42,.42,.42),left=56;doc.setTitle('Rent record');let page=doc.addPage([595,842]),y=780;
  const room=(h:number)=>{if(y-h<70){page=doc.addPage([595,842]);y=780}},say=(s:string,o:{bold?:boolean,size?:number,grey?:boolean,gap?:number}={})=>{const size=o.size||10,font=o.bold?bold:normal;for(const l of wrap(safe(s),font,size,483)){room(size+5);page.drawText(l,{x:left,y,size,font,color:o.grey?grey:ink});y-=size+5}y-=o.gap??3};
  const row=(cells:string[],at:number[],head=false)=>{const lines=cells.map((c,i)=>wrap(safe(c),head?bold:normal,9,(at[i+1]??483)-at[i]-8)),h=Math.max(...lines.map(l=>l.length))*12+6;room(h);lines.forEach((ls,i)=>ls.forEach((l,n)=>page.drawText(l,{x:left+at[i],y:y-n*12,size:9,font:head?bold:normal,color:ink})));y-=h;page.drawLine({start:{x:left,y:y+7},end:{x:left+483,y:y+7},thickness:.5,color:rgb(.9,.9,.9)});y-=5};
  const sum=(status:string)=>slips.filter(s=>s.status===status).reduce((n,s)=>n+(s.amount||0),0);
  say('Rent record',{bold:true,size:22,gap:2});say(t.label,{size:12});say(`Landlord: ${who.landlord}. Tenant: ${who.tenant||'Not joined'}.`);say(`${day(t.start)} to ${day(t.last)}. ${ringgit(t.rent)} ${r.every>1?`a month, paid ${payEveryWords[r.every]}`:'each month'}. Made on ${day(today)}.`,{grey:true,gap:r.earnest?3:8});if(r.earnest)say(`Counted from the earnest deposit: ${ringgit(r.earnest.amount)}, paid on ${day(r.earnest.paidOn)}.`,{gap:8});if(preview)say('Fictional preview. Not a real record.',{bold:true,gap:8});
  say(`Confirmed by the landlord: ${ringgit(sum('received'))}`,{bold:true});say(`On slips that match, not confirmed by the landlord: ${ringgit(sum('matched'))}`,{bold:true});say(`Due now: ${ringgit(r.owed)}`,{bold:true,gap:12});
  say(r.every>1?'Rent payments':'Months',{bold:true,size:13,gap:6});const m=[0,150,240,330];row([r.every>1?'Due and covers':'Due',r.months.some(x=>x.parts)?'To pay':'Rent','Counted','State'],m,true);for(const x of r.months.filter(x=>x.state!=='upcoming'))row([r.every>1?`${day(x.due)} to ${day(x.ends)}`:day(x.due),ringgit(x.amount)+(x.parts?` (rent ${ringgit(x.parts.rent)}${x.parts.charge?`, service charge ${ringgit(x.parts.charge)}`:''}${x.parts.tax?`, service tax ${ringgit(x.parts.tax)}`:''})`:''),ringgit(x.paid),stateName[x.state]+(x.state==='paid'?`, ${day(x.paidOn!)}`:'')],m);y-=10;
  say('Payment slips',{bold:true,size:13,gap:6});if(!slips.length)say('None yet.');else{const c=[0,85,165,300];row(['Paid on','Amount','Bank reference','State'],c,true);for(const s of slips)row([s.on?day(s.on):'Not read',s.amount?ringgit(s.amount):'Not read',s.reference||'Not read',slipName[s.status]],c)}
  y-=8;say('A slip shows what was sent. Only the landlord’s bank can show what arrived. Payments made without a slip here are not listed.',{size:8.5,grey:true});
  const pages=doc.getPages();pages.forEach((p,n)=>p.drawText(`Page ${n+1} of ${pages.length}`,{x:left,y:40,size:8,font:normal,color:grey}));return Buffer.from(await doc.save());
 }
 /** A page that opens in any browser, so every language and symbol in a message is kept as written. */
 async messages(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),rows=(await this.db.query(`SELECT c.body,c.created_at,CASE WHEN c.author_id IS NULL THEN 'Rental Trust (automatic)' ELSE ${nameSQL('c.author_id')} END author FROM chat_messages c WHERE c.tenancy_id=$1 ORDER BY c.created_at,c.id`,[tid])).rows;
  const at=(s:string|Date)=>new Date(s).toLocaleString('en-GB',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Messages</title><style>body{font:15px/1.55 Arial,sans-serif;color:#222;max-width:760px;margin:40px auto;padding:0 20px}article{border-top:1px solid #e8e8e8;padding:12px 0;break-inside:avoid}p{margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere}small{color:#666}</style></head><body><h1>Messages</h1><p>${esc(t.label)}. ${rows.length} ${rows.length===1?'message':'messages'}, oldest first. Malaysia time. Copy made ${esc(at(new Date()))}.</p>${rows.map(r=>`<article><strong>${esc(r.author)}</strong> <small>${esc(at(r.created_at))}</small><p>${esc(r.body)}</p></article>`).join('')||'<p>No messages yet.</p>'}<p><small>This copy could be changed after it was saved. The messages in Rental Trust are the original.</small></p></body></html>`;
 }
 /** Rent days and deadlines for the person’s own calendar app. */
 async calendar(actor:string,tid:string,now=new Date()){
  const t=await tenancyFor(this.db,actor,tid),today=this.today(),r=await rentFor(this.db,t,today),agreed=await agreedDates(this.db,t);
  const days:[string,string,string][]=[];if(!['completed','cancelled'].includes(t.status)){for(const m of r.months)if(m.due>=today&&m.state!=='paid')days.push([`rent-${m.due}`,m.due,`Rent due: ${ringgit(m.amount-m.paid)}${r.every>1?`, to ${day(m.ends)}`:''}`]);for(const d of agreed.length?agreed:[{key:'last',on:t.last,title:'Last day of the tenancy'}])if(d.on>=today)days.push([d.key==='last'?'last-day':d.key,d.on,d.title])}
  const made=now.toISOString().replace(/[-:]|\.\d+/g,'');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Rental Trust//EN','CALSCALE:GREGORIAN',...days.flatMap(([id,on,title])=>['BEGIN:VEVENT',`UID:${id}-${tid}@rental-trust`,`DTSTAMP:${made}`,`DTSTART;VALUE=DATE:${on.replace(/-/g,'')}`,`SUMMARY:${text(`${title} (${t.label})`)}`,'TRANSP:TRANSPARENT','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Reminder','TRIGGER:-P2D','END:VALARM','END:VEVENT']),'END:VCALENDAR',''].map(fold).join('\r\n');
 }
}
