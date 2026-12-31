import {dirname,join} from 'node:path';
import {createRequire} from 'node:module';
import sharp from 'sharp';
import {createWorker,OEM} from 'tesseract.js';
import {DomainError} from './domain';
/** What was read from a picture. Null means "could not be read", never a guess. */
export type Reading={amount:number|null,paidOn:string|null,reference:string|null,text:string,confidence:number,failed:boolean,by:string};
export type SlipReader=(png:Buffer)=>Promise<Reading>;
const months:Record<string,number>={jan:1,feb:2,mar:3,mac:3,apr:4,may:5,mei:5,jun:6,jul:7,aug:8,ogo:8,ogos:8,sep:9,oct:10,okt:10,nov:11,dec:12,dis:12};
const iso=(y:number,m:number,d:number)=>{const x=new Date(Date.UTC(y,m-1,d));return y>=2000&&y<2100&&x.getUTCMonth()===m-1&&x.getUTCDate()===d?x.toISOString().slice(0,10):null};
/** Malaysian slips write the day first. */
export function parseSlip(text:string){
 const lines=text.split('\n').map(l=>l.trim()).filter(Boolean),money=/(?:RM|MYR)\s*(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})(?!\d)/i;
 const amountOf=(l?:string)=>{const m=l?.match(money);return m?Number(m[1].replace(/,/g,''))*100+Number(m[2]):null};
 const named=lines.findIndex(l=>/\b(?:amount|amaun|jumlah|total)\b/i.test(l)&&!/\b(?:fee|charge|caj)\b/i.test(l));
 const all=[...new Set(lines.filter(l=>!/\b(?:fee|charge|caj|balance|baki)\b/i.test(l)).map(l=>amountOf(l)).filter(n=>n!==null&&n>0))] as number[];
 const amount=(named>=0?amountOf(lines[named])??amountOf(lines[named+1]):null)??(all.length===1?all[0]:null);
 let paidOn:string|null=null,m:RegExpMatchArray|null;
 if(m=text.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/))paidOn=iso(+m[1],+m[2],+m[3]);
 else if(m=text.match(/\b(\d{1,2})[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(20\d\d)\b/))paidOn=iso(+m[3],months[m[2].toLowerCase()]||months[m[2].slice(0,3).toLowerCase()]||0,+m[1]);
 else if(m=text.match(/\b(\d{1,2})[/.](\d{1,2})[/.](20\d\d)\b/))paidOn=iso(+m[3],+m[2],+m[1]);
 const r=text.match(/(?:reference|ref|rujukan|transaction)\s*(?:no|id|number|nombor)?\s*[.:#]*\s*([A-Z0-9][A-Z0-9-]{5,29})\b/i),reference=r&&/\d{4}/.test(r[1])?r[1].toUpperCase():null;
 return {amount:amount||null,paidOn,reference,failed:/\b(?:unsuccessful|failed|rejected|pending|gagal|tidak berjaya)\b/i.test(text)};
}
/** Checks that an upload is a real picture and removes its hidden details, such as where it was taken. */
export async function cleanImage(contentBase64:string,type:'png'|'jpeg'='png'){
 const source=Buffer.from(contentBase64,'base64');
 if(!source.length||source.length>2097152||source.toString('base64')!==contentBase64)throw new DomainError(422,'Use a picture up to 2 MB');
 const known=source[0]===255&&source[1]===216||source.subarray(0,4).equals(Buffer.from([137,80,78,71]))||source.subarray(8,12).toString()==='WEBP';
 if(!known)throw new DomainError(422,type==='png'?'Use a JPG, PNG or WebP picture. For a PDF slip, send a screenshot.':'Use a JPG, PNG or WebP photo.');
 try{return await sharp(source,{limitInputPixels:20_000_000,failOn:'error'}).rotate().flatten({background:'#fff'}).resize({width:1600,height:2600,fit:'inside',withoutEnlargement:true}).toFormat(type,type==='jpeg'?{quality:82}:{}).toBuffer()}catch{throw new DomainError(422,'This picture could not be opened')}
}
let queue:Promise<unknown>=Promise.resolve();
const languages=join(dirname(createRequire(import.meta.url).resolve('@tesseract.js-data/eng/package.json')),'4.0.0_best_int');
/** Reads the picture on this computer. Nothing is sent anywhere and nothing is charged. */
export const readOnThisComputer:SlipReader=png=>{
 const job=queue.then(async()=>{
  const big=await sharp(png).grayscale().resize({width:1600}).normalise().png().toBuffer();
  const worker=await createWorker('eng',OEM.LSTM_ONLY,{langPath:languages,gzip:true,cacheMethod:'none'});
  try{const {data}=await worker.recognize(big);return {...parseSlip(data.text),text:data.text,confidence:data.confidence,by:'on this computer'}}finally{await worker.terminate()}
 });
 queue=job.catch(()=>{});return job;
};
