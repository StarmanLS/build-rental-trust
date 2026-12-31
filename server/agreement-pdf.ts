import {PDFDocument,StandardFonts,rgb,type PDFFont} from 'pdf-lib';
import type {Body} from './agreement-text';
export type Signed={side:string,name:string,at:string};
/** The built-in PDF letters cover English and Malay. Other writing is refused before an agreement is saved, never replaced with a guess. */
const allowed=/^[\x20-\x7e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\n]*$/;
export const canPrint=(s:string)=>allowed.test(s);
export function wrap(text:string,font:PDFFont,size:number,width:number){
 const lines:string[]=[];let line='';
 for(let word of text.split(/\s+/)){
  while(font.widthOfTextAtSize(word,size)>width){let n=word.length;while(font.widthOfTextAtSize(word.slice(0,n),size)>width)n--;if(line){lines.push(line);line=''}lines.push(word.slice(0,n));word=word.slice(n)}
  const next=line?line+' '+word:word;if(font.widthOfTextAtSize(next,size)>width){lines.push(line);line=word}else line=next;
 }
 if(line)lines.push(line);return lines;
}
export async function agreementPDF(body:Body,x:{version:number,sha256:string,signedOn:string|null,signatures:Signed[],preview:boolean}){
 const doc=await PDFDocument.create(),normal=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold),ink=rgb(.13,.13,.13),grey=rgb(.42,.42,.42),left=56,width=483;
 doc.setTitle(body.title);let page=doc.addPage([595,842]),y=780;
 const room=(h:number)=>{if(y-h<70){page=doc.addPage([595,842]);y=780}};
 const say=(text:string,o:{font?:PDFFont,size?:number,color?:typeof ink,gap?:number}={})=>{const size=o.size||10.5;for(const l of wrap(text,o.font||normal,size,width)){room(size+5);page.drawText(l,{x:left,y,size,font:o.font||normal,color:o.color||ink});y-=size+5}y-=o.gap??4};
 say(body.title,{font:bold,size:22,gap:2});say(`Version ${x.version}. ${x.signedOn?'Signed by both people on '+new Date(x.signedOn+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}):'Not signed by both people yet'}.`,{color:grey,gap:12});
 if(x.preview)say('Fictional preview. Not a real agreement. Do not send it to LHDN.',{font:bold,gap:12});
 body.clauses.forEach((c,i)=>{room(46);say(`${i+1}. ${c.title}`,{font:bold,size:12,gap:0});for(const t of c.text)say(t);y-=6});
 room(215);say('Signatures',{font:bold,size:12,gap:6});
 for(const side of ['landlord','tenant']){const s=x.signatures.find(v=>v.side===side);say(`${side==='landlord'?'Landlord':'Tenant'}: ${s?`${s.name}, signed electronically on ${s.at} (Malaysia time)`:'not signed yet'}`,{gap:0});say('IC or passport number (write by hand after printing, it is not kept in Rental Trust): ______________________',{size:9,color:grey,gap:14})}
 say(`Record of this version: ${x.sha256}`,{size:7.5,color:grey});
 const pages=doc.getPages();pages.forEach((p,i)=>p.drawText(`Page ${i+1} of ${pages.length}`,{x:left,y:40,size:8,font:normal,color:grey}));
 return Buffer.from(await doc.save());
}
