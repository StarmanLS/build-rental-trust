import {createHmac,timingSafeEqual} from 'node:crypto';
import type {DatabasePort} from './db';
import {DomainError} from './domain';
import {ringgit} from './money-rules';
import type {PaymentService} from './payments';
export type Incoming={id:string,phone:string,text?:string,image?:()=>Promise<string>};
const day=(iso:string)=>new Date(iso+'T00:00:00Z').toLocaleDateString('en-MY',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
/** The same steps serve the simulator and the real service. A phone is linked once with a code from the app; after that no login is needed. */
export class WhatsAppService{
 constructor(private db:DatabasePort,private payments:PaymentService){}
 async receive(m:Incoming):Promise<string|null>{
  if((await this.db.query('SELECT 1 FROM whatsapp_messages WHERE id=$1',[m.id])).rows.length)return null; // WhatsApp may deliver a message twice.
  const {reply,slip}=await this.answer(m);
  return this.db.transaction(async tx=>{
   const first=await tx.query('INSERT INTO whatsapp_messages(id,phone,from_person,body,slip_id) VALUES($1,$2,true,$3,$4) ON CONFLICT(id) DO NOTHING RETURNING id',[m.id,m.phone,m.image?'Picture sent':(m.text||'').slice(0,1000)||'Message',slip||null]);
   if(!first.rows.length)return null;
   await tx.query('INSERT INTO whatsapp_messages(id,phone,from_person,body) VALUES($1,$2,false,$3)',[m.id+':reply',m.phone,reply]);return reply;
  });
 }
 private async answer(m:Incoming):Promise<{reply:string,slip?:string}>{
  const code=m.text?.toUpperCase().match(/RENT-[A-Z2-9]{8}/)?.[0];
  if(code)return this.db.transaction(async tx=>{
   const l=(await tx.query('SELECT l.tenancy_id,l.user_id,p.label FROM whatsapp_links l JOIN tenancies t ON t.id=l.tenancy_id JOIN properties p ON p.id=t.property_id WHERE l.code=$1 AND l.phone IS NULL AND l.code_expires_at>now() FOR UPDATE OF l',[code])).rows[0];
   if(!l)return {reply:'That code has expired or was already used. Open Payments in Rental Trust to get a new one.'};
   await tx.query('UPDATE whatsapp_links SET phone=NULL,linked_at=NULL WHERE phone=$1',[m.phone]);await tx.query('UPDATE whatsapp_links SET phone=$1,linked_at=now() WHERE tenancy_id=$2 AND user_id=$3',[m.phone,l.tenancy_id,l.user_id]);
   return {reply:`This phone is now linked to ${l.label}. Send a picture of your payment slip here each time you pay rent.`};
  });
  const link=(await this.db.query('SELECT tenancy_id,user_id FROM whatsapp_links WHERE phone=$1',[m.phone])).rows[0];
  // After a renewal the same phone keeps working: once every month of one period is paid, slips count for the next.
  while(link){const next=(await this.db.query("SELECT r.new_tenancy_id id FROM renewals r JOIN tenancies t ON t.id=r.new_tenancy_id WHERE r.tenancy_id=$1 AND t.status<>'cancelled'",[link.tenancy_id])).rows[0];if(!next||(await this.payments.view(link.user_id,link.tenancy_id)).months.some(x=>x.state!=='paid'))break;link.tenancy_id=next.id}
  if(!link)return {reply:'This phone is not linked yet. Open Payments in Rental Trust, copy your code and send it here once.'};
  if(!m.image){
   const v=await this.payments.view(link.user_id,link.tenancy_id),next=v.months.find(x=>x.state!=='paid');
   return {reply:`${v.label}\n${v.owed?`Rent to pay now: ${ringgit(v.owed)}.`:'No rent is overdue.'}${next?`\nNext unpaid rent: ${day(next.due)}${v.every>1?` to ${day(next.ends)}`:''}, ${ringgit(next.amount-next.paid)}.`:''}\nTo record a payment, send a picture of the slip.`};
  }
  try{
   const s=await this.payments.submit(link.user_id,link.tenancy_id,{imageBase64:await m.image()},'whatsapp');
   if(s.status==='matched')return {slip:s.id,reply:`Slip recorded: ${ringgit(s.amount!)} paid on ${day(s.paidOn!)}. Your landlord can now confirm that it arrived.`};
   return {slip:s.id,reply:`Slip saved. Your landlord needs to check it because:\n${s.reasons.map(r=>'- '+r).join('\n')}`};
  }catch(e){if(e instanceof DomainError)return {reply:e.message};throw e}
 }
 async conversation(phone:string){return (await this.db.query('SELECT id,from_person,body,created_at FROM whatsapp_messages WHERE phone=$1 ORDER BY created_at,id LIMIT 200',[phone])).rows}
}
export type WhatsAppConfig={verifyToken:string,appSecret:string,accessToken:string,phoneNumberId:string,version:string};
/** Off unless the owner approves it and every setting is present. Incomplete settings stop the start with a clear message. */
export function loadWhatsAppConfig(env:NodeJS.ProcessEnv):WhatsAppConfig|null{
 if(env.WHATSAPP_APPROVED!=='1')return null;
 const names=['WHATSAPP_VERIFY_TOKEN','WHATSAPP_APP_SECRET','WHATSAPP_ACCESS_TOKEN','WHATSAPP_PHONE_NUMBER_ID','WHATSAPP_GRAPH_VERSION'],missing=names.filter(n=>!env[n]?.trim());
 if(missing.length)throw new Error(`WhatsApp is switched on but these settings are missing: ${missing.join(', ')}`);
 const [verifyToken,appSecret,accessToken,phoneNumberId,version]=names.map(n=>env[n]!.trim());if(!/^v\d+\.\d+$/.test(version)||!/^\d+$/.test(phoneNumberId))throw new Error('Check WHATSAPP_GRAPH_VERSION and WHATSAPP_PHONE_NUMBER_ID');
 return {verifyToken,appSecret,accessToken,phoneNumberId,version};
}
const same=(a:string,b:string)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)};
export class WhatsAppGateway{
 constructor(private config:WhatsAppConfig,private service:WhatsAppService,private send:typeof fetch=fetch){}
 verify(q:Record<string,unknown>){return q['hub.mode']==='subscribe'&&typeof q['hub.verify_token']==='string'&&same(q['hub.verify_token'],this.config.verifyToken)?String(q['hub.challenge']||''):null}
 private async call(url:string,init:RequestInit={}){const r=await this.send(url,{...init,headers:{...init.headers as object,Authorization:`Bearer ${this.config.accessToken}`},signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error(`WhatsApp answered ${r.status}`);return r}
 private async picture(id:string){
  if(!/^[\w.-]+$/.test(id))throw new DomainError(422,'This picture could not be opened');
  const info=await (await this.call(`https://graph.facebook.com/${this.config.version}/${id}`)).json() as any;if(Number(info.file_size)>2097152)throw new DomainError(422,'Use a picture up to 2 MB');
  const url=new URL(info.url);if(url.protocol!=='https:'||!/(^|\.)(fbsbx\.com|facebook\.com|whatsapp\.net)$/.test(url.hostname))throw new Error('Unexpected picture address'); // Never send the access key elsewhere.
  return Buffer.from(await (await this.call(url.href)).arrayBuffer()).toString('base64');
 }
 async handle(raw:Buffer,signature:string|undefined){
  if(!signature||!same(signature,'sha256='+createHmac('sha256',this.config.appSecret).update(raw).digest('hex')))throw new DomainError(401,'Signature not accepted');
  const body=JSON.parse(raw.toString('utf8'));
  for(const entry of body.entry||[])for(const change of entry.changes||[]){
   const v=change.value;if(v?.metadata?.phone_number_id!==this.config.phoneNumberId)continue;
   for(const m of v.messages||[]){
    if(!m.id||!m.from)continue;const media=m.type==='image'?m.image?.id:m.type==='document'&&/^image\//.test(m.document?.mime_type||'')?m.document.id:null;
    const reply=await this.service.receive({id:m.id,phone:m.from,text:m.text?.body||(m.type==='document'&&!media?'':m.image?.caption),...(media?{image:()=>this.picture(media)}:{})});
    if(reply)await this.call(`https://graph.facebook.com/${this.config.version}/${this.config.phoneNumberId}/messages`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:m.from,type:'text',text:{body:reply}})}).catch(e=>console.error('WhatsApp reply not sent:',e instanceof Error?e.message:'unknown'));
   }
  }
 }
}
/** A made-up slip for trying the reader. It says so on the picture. */
export function exampleSlipSVG(x:{amount:number,paidOn:string,payee:string,last4:string,reference:string}){
 const esc=(s:string)=>s.replace(/[<>&"]/g,c=>`&#${c.charCodeAt(0)};`),row=(y:number,k:string,v:string)=>`<text x="50" y="${y}" font-size="24" fill="#717171">${k}</text><text x="50" y="${y+38}" font-size="30" fill="#222">${esc(v)}</text>`;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="900" font-family="Arial,Helvetica,DejaVu Sans,sans-serif"><rect width="800" height="900" fill="#fff"/><text x="50" y="80" font-size="34" font-weight="bold" fill="#222">Example Bank (not a real slip)</text><text x="50" y="140" font-size="30" fill="#167753">Transfer successful</text>${row(210,'Amount','RM '+(x.amount/100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g,','))}${row(320,'Date',new Date(x.paidOn+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'2-digit',month:'short',year:'numeric'}).replace('Sept','Sep'))}${row(430,'Recipient',x.payee)}${row(540,'Account','XXXX XXXX '+x.last4)}${row(650,'Reference No',x.reference)}${row(760,'Details','Monthly rent')}</svg>`;
}
