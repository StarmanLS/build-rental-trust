import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import sharp from 'sharp';
import {canPrint,wrap} from './agreement-pdf';
import {difference,placeOf,sameItem} from './home-template';
const words:Record<string,string>={good:'Good',wear:'Worn',damaged:'Damaged',not_checked:'Not checked'};
const value=(i:any)=>i.kind==='condition'?words[i.condition]:i.kind==='keys'?String(i.quantity):`${i.reading} ${i.unit}`;
const when=(s:string|Date)=>new Date(s).toLocaleString('en-GB',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}),day=(s:string)=>new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'});
/** Letters the built-in fonts cannot draw are pointed out, never replaced with a guess. */
const safe=(s:string)=>canPrint(s)?s:'(Written in letters this PDF cannot show. Read it in Rental Trust.)';
export async function recordPDF(x:{label:string,record:any,before:any,images:Map<string,string>,seal:string|null,preview:boolean}){
 const doc=await PDFDocument.create(),normal=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold),ink=rgb(.13,.13,.13),grey=rgb(.42,.42,.42),left=56,width=483,r=x.record,out=r.phase==='move_out';
 doc.setTitle(out?'Move-out record':'Move-in record');let page=doc.addPage([595,842]),y=780;const room=(h:number)=>{if(y-h<70){page=doc.addPage([595,842]);y=780}};
 const say=(text:string,o:{bold?:boolean,size?:number,grey?:boolean,gap?:number}={})=>{const size=o.size||10,font=o.bold?bold:normal;for(const l of wrap(safe(text),font,size,width)){room(size+5);page.drawText(l,{x:left,y,size,font,color:o.grey?grey:ink});y-=size+5}y-=o.gap??3};
 say(out?'Move-out record':'Move-in record',{bold:true,size:22,gap:2});say(x.label,{size:12});say(`Version ${r.version}, sent by ${r.author} on ${day(r.on)}.`,{grey:true});
 say(r.lockedAt?`Accepted by both people and locked on ${when(r.lockedAt)} (Malaysia time).`:'Not accepted by both people yet.',{bold:true,gap:10});if(x.preview)say('Fictional preview. Not a real record.',{bold:true,gap:10});
 // Smaller copies keep the file easy to send. The app keeps the full photos.
 const drawn=new Map<string,any>();await Promise.all([...x.images].map(async([id,b])=>{drawn.set(id,await sharp(Buffer.from(b,'base64')).resize({width:460,height:460,fit:'inside',withoutEnlargement:true}).jpeg({quality:68}).toBuffer())}));for(const [id,b] of drawn)drawn.set(id,await doc.embedJpg(b));
 const picture=(title:string,p:any,px:number,w:number)=>{const im=drawn.get(p.id);if(!im)return;const s=im.scaleToFit(w,w*.75);page.drawImage(im,{x:px,y:y-s.height,width:s.width,height:s.height});page.drawText(`${title}${when(p.at)}`,{x:px,y:y-w*.75-11,size:7,font:normal,color:grey})};
 const strip=(photos:any[])=>{for(let n=0;n<photos.length;n+=3){room(142);photos.slice(n,n+3).forEach((p,k)=>picture('',p,left+k*166,151));y-=142}};
 // Move-in on the left and move-out on the right, so the same place can be compared at a glance.
 const pair=(was:any[],now:any[])=>{for(let n=0;n<Math.max(was.length,now.length);n++){room(188);if(was[n])picture('Move-in, ',was[n],left,220);if(now[n])picture('Move-out, ',now[n],left+250,220);y-=194}};
 let area='';for(const i of r.items){
  if((i.area||'Home')!==area){area=i.area||'Home';y-=8;room(out?240:190);say(area,{bold:true,size:14,gap:4})}
  const b=x.before?.items.find((v:any)=>sameItem(v,i)),last=i.answers[0];room(i.photos?.length||b?.photos?.length?out?218:165:40);say(`${placeOf(i)}: ${value(i)}${b?` (move-in: ${value(b)}${difference(b,i)==='same'?'':', different'})`:''}`,{bold:true});if(i.note)say(i.note);if(last?.response==='disputed')say(`${last.name} disagreed: ${last.note}`,{grey:true});
  if(out)pair(b?.photos||[],i.photos||[]);else strip(i.photos||[]);y-=4;
 }
 y-=8;say('This is a record of what both people saw. It does not decide who pays, and it does not take away anyone’s right to go to court.',{size:8.5,grey:true});if(x.seal)say(`Record fingerprint: ${x.seal}`,{size:7.5,grey:true});
 const pages=doc.getPages();pages.forEach((p,n)=>p.drawText(`Page ${n+1} of ${pages.length}`,{x:left,y:40,size:8,font:normal,color:grey}));return Buffer.from(await doc.save());
}
