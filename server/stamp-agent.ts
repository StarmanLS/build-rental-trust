import {createHmac,timingSafeEqual} from 'node:crypto';
import {DomainError} from './domain';
/** One interface for a stamping agent, so another company can be used later without touching the rest. */
export type Charges={duty:number,penalty:number,copies:number,fee:number,total:number};
export type StampOrder={reference:string,agreementDate:string,rent:number,start:string,last:string,copies:number,customer:{name:string,email:string},pdf:Buffer};
export type OrderState={status:'awaiting_payment'|'processing'|'needs_action'|'stamped'|'cancelled',charges:Charges,paymentUrl:string|null,certificateUrl:string|null,adjudicationNo:string|null};
export interface StampAgent{name:string,quote(o:Omit<StampOrder,'pdf'|'customer'>):Promise<Charges>,create(o:StampOrder):Promise<OrderState>,find(reference:string):Promise<OrderState>}
const statuses:Record<string,OrderState['status']>={order_accepted:'awaiting_payment',payment_received:'processing',review:'processing',processing:'processing',stamp_completed:'stamped',sending:'stamped',sent:'stamped',need_action:'needs_action',cancelled:'cancelled'};
const minor=(n:unknown)=>{const v=Math.round(Number(n)*100);if(!Number.isSafeInteger(v)||v<0)throw new Error('Unexpected amount from the stamping agent');return v};
const webLink=(s:unknown,host?:RegExp)=>{if(typeof s!=='string'||!s)return null;try{const u=new URL(s);return u.protocol==='https:'&&(!host||host.test(u.hostname))?u.href:null}catch{return null}};
/** eSetem Bulk API v1, https://esetem.my/en/api/docs/ (read 31 December 2026). A private company, not LHDN. LHDN's own bulk upload does not take tenancies. */
export class ESetemAgent implements StampAgent{
 name='eSetem';
 constructor(private key:string,private send:typeof fetch=fetch){}
 private async call(path:string,body?:unknown){
  let r:Response,j:any;
  try{r=await this.send('https://esetem.my/wp-json/esetem/v1'+path,{method:body?'POST':'GET',redirect:'error',headers:{Authorization:`Bearer ${this.key}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});j=await r.json()}catch{throw new DomainError(503,'The stamping agent did not answer. Nothing was charged. Try again.')}
  if(!r.ok&&r.status!==422){console.error('Stamping agent answered',r.status,String(j?.code||''));throw new DomainError(503,'The stamping agent could not take this request. Try again later.')}
  return j;
 }
 private charges(c:any):Charges{return {duty:minor(c.stamp_duty),penalty:minor(c.late_penalty),copies:minor(c.extra_copies),fee:minor(c.processing_fee),total:minor(c.total)}}
 private fields(o:Omit<StampOrder,'pdf'|'customer'>){return {reference:o.reference,document_type:'sewa',agreement_date:o.agreementDate,monthly_rent:o.rent/100,tenancy_start:o.start,tenancy_end:o.last,extra_copies:o.copies}}
 private state(o:any,link?:unknown):OrderState{const status=statuses[o?.status];if(!status)throw new DomainError(503,'The stamping agent sent an answer we do not know. Try again later.');
  return {status,charges:this.charges(o.charges),paymentUrl:status==='awaiting_payment'?webLink(link||o.billing?.payment_url):null,certificateUrl:webLink(o.stamped_file_url,/(^|\.)esetem\.my$/),adjudicationNo:o.adjudication_no?String(o.adjudication_no).slice(0,40):null}}
 private refuse(item:any):never{throw new DomainError(422,`The stamping agent needs a correction: ${(Array.isArray(item?.errors)?item.errors:[]).map((e:any)=>typeof e==='string'?e:e?.message||'').filter(Boolean).join(' ').slice(0,300)||'details were not accepted'}`)}
 async quote(o:Omit<StampOrder,'pdf'|'customer'>){const item=(await this.call('/quote',this.fields(o))).items?.[0];return item?.ok?this.charges(item.charges):this.refuse(item)}
 async create(o:StampOrder){const j=await this.call('/orders',{orders:[{...this.fields(o),customer:{type:'individual',...o.customer},file:{filename:'tenancy-agreement.pdf',content_base64:o.pdf.toString('base64')}}]}),item=j.results?.[0];return item?.ok?this.state(item.order,j.batch?.payment_url):this.refuse(item)}
 async find(reference:string){return this.state(await this.call('/orders/ref/'+encodeURIComponent(reference)))}
}
export type StampConfig={key:string,webhookSecret:string};
/** Off unless the owner approves it and every setting is present. Incomplete settings stop the start with a clear message. */
export function loadStampConfig(env:NodeJS.ProcessEnv):StampConfig|null{
 if(env.STAMPING_APPROVED!=='1')return null;const missing=['ESETEM_API_KEY','ESETEM_WEBHOOK_SECRET'].filter(n=>!env[n]?.trim());
 if(missing.length)throw new Error(`Stamping is switched on but these settings are missing: ${missing.join(', ')}`);
 if(!env.ESETEM_API_KEY!.trim().startsWith('esk_'))throw new Error('Check ESETEM_API_KEY. It should start with esk_');return {key:env.ESETEM_API_KEY!.trim(),webhookSecret:env.ESETEM_WEBHOOK_SECRET!.trim()};
}
/** Returns the order reference from a signed message, or refuses it. The message only says "look again"; the order is then read from the agent. */
export function readStampWebhook(raw:Buffer,headers:Record<string,unknown>,secret:string,now=Date.now()):string|null{
 const ts=String(headers['x-esetem-timestamp']||''),got=Buffer.from(String(headers['x-esetem-signature']||'')),want=Buffer.from('sha256='+createHmac('sha256',secret).update(ts+'.').update(raw).digest('hex'));
 if(!/^\d{9,11}$/.test(ts)||got.length!==want.length||!timingSafeEqual(got,want)||Math.abs(now/1000-Number(ts))>300)throw new DomainError(401,'Signature not accepted');
 let ref:unknown;try{ref=JSON.parse(raw.toString('utf8'))?.data?.order?.reference}catch{throw new DomainError(400,'Message not readable')}return typeof ref==='string'?ref:null;
}
