import {mountApi} from '@repo/server/api';
import {openDatabase} from '@repo/server/db';
import {RentalService} from '@repo/server/domain';
import {PropertyVerificationService} from '@repo/server/property-verification';
import {linkTestPeople,endSessionsFromOtherProviders} from '@repo/server/identity-accounts';
import {accountKey,type IdentityConfig} from '@repo/server/identity-config';
import {PENDING_EMAIL_DOMAIN} from './shims/pending';
import {createHash,randomUUID} from './shims/crypto.js';
import {setOptions} from './shims/pglite.js';
import {BASE,setHandler,Buffer} from './shims/env.js';
import {tellStory} from '@repo/scripts/demo-story';
import {addHomes} from '@repo/scripts/demo-homes';
import {addJobs} from '@repo/scripts/demo-jobs';
import {roomPhotos} from '@repo/scripts/demo-buildings';
const identity={mode:'mock',providerId:'test-sign-in',label:'Rental Trust account',issuer:BASE} as IdentityConfig;
export let db:any;
let userId:string|null=null;try{userId=localStorage.getItem('rental-trust-app:user')}catch{}
export function setUser(id:string|null){userId=id;try{id?localStorage.setItem('rental-trust-app:user',id):localStorage.removeItem('rental-trust-app:user')}catch{}}
const chain:any[]=[];
function mount(){
 const server:any={use:(a:any,b:any)=>chain.push(typeof a==='string'?{at:a,fn:b}:{at:'',fn:a})};
 const auth:any={api:{getSession:async()=>{if(!userId)return null;const u=(await db.query('SELECT id,name,email,email_verified FROM auth_user WHERE id=$1',[userId])).rows[0];return u?{user:{id:u.id,name:u.name,email:u.email,emailVerified:u.email_verified}}:null}}};
 mountApi(server,db,auth,BASE,identity);
}
const reply=(status:number,body:unknown)=>{const s=JSON.stringify(body);return {status,headers:{} as any,text:()=>s,bytes:Buffer.from(s)}};
const people=async()=>(await db.query('SELECT subject,name,note FROM test_identity_people WHERE subject NOT IN (\'test-unrelated\') ORDER BY CASE subject WHEN \'demo-landlord\' THEN 1 WHEN \'demo-tenant\' THEN 2 WHEN \'demo-agency\' THEN 3 ELSE 4 END,created_at,subject LIMIT 50')).rows;
async function handle(method:string,path:string,body?:string):Promise<any>{
 const x=body?JSON.parse(body):undefined;
 if(path==='/api/auth/sign-in/social')return reply(200,{url:'/test-sign-in?request=local'});
 if(path==='/api/auth/sign-out'){setUser(null);return reply(200,{success:true})}
 if(path.startsWith('/test-identity/requests/')){
  if(method==='GET')return reply(200,{people:await people()});
  if(x.action==='cancel')return reply(200,{redirect:'/?error=access_denied'});
  if(x.action==='fail')return reply(200,{redirect:'/?error=server_error'});
  if(x.action==='expire')return reply(200,{redirect:'/?error=invalid_code'});
  let subject=x.subject;
  if(x.action==='new'){
   const name=String(x.name||'').trim().slice(0,60);if(name.length<2)return reply(422,{message:'Enter your name'});
   subject='test-person-'+randomUUID();const id=randomUUID(),key=accountKey(identity,subject);
   await db.transaction(async(tx:any)=>{await tx.query('INSERT INTO test_identity_people(subject,name,note) VALUES($1,$2,$3)',[subject,name,'Added by you']);
    await tx.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,false,now(),now())',[id,name,createHash('sha256').update(key).digest('hex').slice(0,40)+PENDING_EMAIL_DOMAIN]);
    await tx.query('INSERT INTO auth_account(id,account_id,provider_id,user_id,created_at,updated_at) VALUES($1,$2,$3,$4,now(),now())',[randomUUID(),key,identity.providerId,id])});
  }
  const a=(await db.query('SELECT user_id FROM auth_account WHERE account_id=$1 AND provider_id=$2',[accountKey(identity,subject),identity.providerId])).rows[0];
  if(!a)return reply(404,{message:'Choose a person from the list'});
  setUser(a.user_id);return reply(200,{redirect:'/?welcome=1'});
 }
 const [where,search='']=path.split('?'),query=Object.fromEntries(new URLSearchParams(search));path=where;
 return new Promise(resolve=>{
  const headers:any={};let status=200;
  const end=(b:any)=>resolve({status,headers,bytes:b,text:()=>Buffer.from(b).toString()});
  const res:any={setHeader:(k:string,v:string)=>{headers[k.toLowerCase()]=v},status:(n:number)=>{status=n;return res},sendStatus:(n:number)=>{status=n;return end(Buffer.from(''))},json:(v:any)=>end(Buffer.from(JSON.stringify(v))),send:(v:any)=>end(typeof v==='string'?Buffer.from(v):v)};
  const layers=chain.filter(l=>!l.fn.skip&&l.fn.length<4&&path.startsWith(l.at));let i=0;
  const next=()=>{const l=layers[i++];if(!l){status=404;return res.json({message:'Page not available'})}
   Promise.resolve(l.fn({method,path:path.slice(l.at.length),headers:{host:'localhost:5199',origin:BASE},ip:'local',body:x,query},res,next)).catch(()=>{status=500;res.json({message:'Unable to process request'})})};
  next();
 });
}
/** The three starter homes are real buildings with a photo. A copy saved before that is brought up to date, and only where nobody changed it. */
const starters=[['Seri Maya, A-12-03','Jalan Jelatek, Setapak, Kuala Lumpur','Vista Mutiara, A-12-03','Vista Mutiara, Kuala Lumpur','vista-mutiara.jpg'],['Damansara, B-08-11','Damansara Perdana, Petaling Jaya, Selangor','UNA Residence, 08-11','UNA Residence, Kuala Lumpur','una-residence.jpg'],['Taman Melati, No. 18','Taman Melati, Kuala Lumpur','Orion Condominium, 18-3','Orion Condominium, Kuala Lumpur','orion-condominium.jpg']];
async function buildings(owner:string,photo:(name:string)=>Promise<Uint8Array>){
 const places=new PropertyVerificationService(db);
 for(const [label,address,next,where,file] of starters)try{
  await db.query("UPDATE properties SET label=$3,address=$4,kind='Condominium' WHERE label=$1 AND address=$2 AND id IN (SELECT property_id FROM claims WHERE user_id=$5)",[label,address,next,where,owner]);
  const p=(await db.query('SELECT p.id FROM properties p JOIN claims c ON c.property_id=p.id WHERE c.user_id=$1 AND p.label=$2 AND p.address=$3 AND NOT EXISTS(SELECT 1 FROM property_photos f WHERE f.property_id=p.id)',[owner,next,where])).rows[0];
  if(p)await places.uploadPhoto(owner,p.id,{filename:file,roomArea:'Outside',contentBase64:Buffer.from(await photo(file)).toString('base64'),syntheticOnly:true});
 }catch(e){console.error('Building photo skipped',e)}
}
export async function start(options:any,photo:(name:string)=>Promise<Uint8Array>,progress:(done:number)=>void,dir="memory://"){
 setOptions(options);
 const opened:any=await openDatabase(dir);db=opened.pg;
 // The browser database expects ISO strings, exactly as the web server sends them.
 await endSessionsFromOtherProviders(db,identity);await linkTestPeople(db,identity);
 const service=new RentalService(db,BASE),aina=(await db.query("SELECT id FROM auth_user WHERE email='manager@rentaltrust.example'")).rows[0];
 const fresh=!(await db.query('SELECT id FROM claims WHERE user_id=$1',[aina.id])).rows.length;
 if(!(await db.query('SELECT id FROM claims WHERE user_id=$1',[aina.id])).rows.length)
  {const daniel=(await db.query("SELECT id,email FROM auth_user WHERE email='tenant@rentaltrust.example'")).rows[0];
   for(const [label,address,kind,rent,startDate,endDate,shared] of [['Vista Mutiara, A-12-03','Vista Mutiara, Kuala Lumpur','Condominium',2200,'2026-07-01','2027-06-30',true],['UNA Residence, 08-11','UNA Residence, Kuala Lumpur','Condominium',1800,'2027-02-01','2028-01-31',false],['Orion Condominium, 18-3','Orion Condominium, Kuala Lumpur','Condominium',2600,'2027-03-01','2028-02-29',false]] as any){
    const p:any=await service.createProperty(aina.id,{label,address,kind,role:'property_manager'}),t:any=await service.createTenancy(aina.id,{propertyId:p.id,startDate,endDate,rent});
    if(shared){const i:any=await service.invite(aina.id,t.id,{email:daniel.email});await service.respond({...daniel,emailVerified:true},i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'})}
   }}
 await buildings(aina.id,photo);
 const picture=async(label:string)=>Buffer.from(await photo(label.replace(/ [\d-]+$/,'').toLowerCase().replace(/ /g,'-')+'.jpg')).toString('base64');
 // One home at each stage of a tenancy, for a second landlord and tenant. Added once.
 if(!(await db.query("SELECT 1 FROM test_identity_people WHERE subject='demo-tenant'")).rows.length)
  await tellStory(db,identity,{base:BASE,progress,names:['Mei Tan','Farid Rahman','Bright Homes'],emails:['mei.tan@rentaltrust.example','farid.rahman@rentaltrust.example','hello.brighthomes@rentaltrust.example'],notes:['Tenant, with a home in Vista Mutiara','Landlord, with four homes','Property agency'],paper:'Kept with the case',photo:picture});
 // Homes to rent, for a copy saved before they were added. Skipped when they are already there.
 const person=async(subject:string)=>(await db.query('SELECT user_id FROM auth_account WHERE account_id=$1',[accountKey(identity,subject)])).rows[0]?.user_id,landlord=await person('demo-landlord'),agent=await person('demo-agency'),tenant=await person('demo-tenant');
 if(landlord&&agent)try{await addHomes(db,{landlord,agent,tenant},picture,roomPhotos)}catch(e){console.error('Homes to rent skipped',e)}
 if(landlord)try{await addJobs(db,identity,landlord,picture)}catch(e){console.error('Vendor jobs skipped',e)}
 if(fresh)await db.query('DELETE FROM mail');
 mount();setHandler(handle);
}
