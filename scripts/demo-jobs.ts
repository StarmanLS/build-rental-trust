import {randomUUID} from 'node:crypto';
import type {DatabasePort} from '../server/db';
import {malaysiaToday} from '../server/dates';
import {RentalService} from '../server/domain';
import {JobService} from '../server/jobs';
import {addDays} from '../server/money-rules';
import {accountKey,type IdentityConfig} from '../server/identity-config';
export const vendorNames={clean:{name:'Seri Bersih',email:'demo-vendor@example.invalid',note:'Vendor, cleaning and move-out'},cool:{name:'Ravi Aircon',email:'demo-vendor-2@example.invalid',note:'Vendor'},bright:{name:'Kilau Services',email:'demo-vendor-3@example.invalid',note:'Vendor'}};
/** Work posted by the landlord, with offers to compare and one finished job. Added once. */
export async function addJobs(pg:DatabasePort,config:Pick<IdentityConfig,'providerId'|'mode'>&IdentityConfig,landlord:string,photo:(label:string)=>Promise<string>){
 if((await pg.query("SELECT 1 FROM test_identity_people WHERE subject='demo-vendor'")).rows.length)return;
 const real=malaysiaToday();let now=real;const service=new RentalService(pg,'http://localhost:5199'),jobs=new JobService(pg,()=>now),v:Record<string,string>={};
 for(const [key,x,kinds,about,licence] of [['clean',vendorNames.clean,['cleaning','moving'],'Two people, with our own equipment.',''],['cool',vendorNames.cool,['aircon','electrical'],'Wall and ceiling units.','ST registration on request'],['bright',vendorNames.bright,['cleaning','moving','garden'],'Move-out cleaning and disposal.','']] as [string,{name:string,email:string,note:string},string[],string,string][]){
  const id=v[key]=randomUUID();await pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[id,x.name,x.email]);
  await service.selectRole(id,{role:'vendor'});await service.completeSetup(id,{role:'vendor',displayName:x.name,language:'en'});await jobs.saveProfile(id,{business:x.name,kinds,about,licenceNo:licence,papers:key==='clean'?[{kind:'insurance',number:'SB-2027-01',expires:addDays(real,24)}]:[]});
  if(key==='clean'){await pg.query("INSERT INTO test_identity_people(subject,name,note) VALUES('demo-vendor',$1,$2)",[x.name,x.note]);await pg.query('INSERT INTO auth_account(id,account_id,provider_id,user_id,created_at,updated_at) VALUES($1,$2,$3,$4,now(),now())',[randomUUID(),accountKey(config,'demo-vendor'),config.providerId,id])}
 }
 const home=async(label:string)=>(await pg.query('SELECT p.id FROM properties p JOIN claims c ON c.property_id=p.id WHERE c.user_id=$1 AND p.label=$2',[landlord,label])).rows[0]?.id as string|undefined,vista=await home('Vista Mutiara 8-2'),orion=await home('Orion Condominium 21-3');if(!vista||!orion)return;
 const post=async(propertyId:string,label:string,kind:string,title:string,description:string,days:number,repeatMonths=0)=>(await jobs.post(landlord,{repeatMonths,propertyId,kind,title,description,wantedBy:addDays(now,days),photos:[await photo(label)]})).id,offer=(who:string,id:string,price:number,days:number,note:string)=>jobs.offer(v[who],id,{price,startOn:addDays(now,days),note});
 now=addDays(real,-120);const done=await post(vista,'Vista Mutiara 8-2','aircon','Service three air conditioners','Clean the filters and check the gas in three wall units.',10,4);await offer('cool',done,270,4,'Chemical wash included.');
 await jobs.act(landlord,done,{do:'accept',offerId:(await jobs.posted(landlord)).jobs[0].offers[0].id,sure:true});now=addDays(real,-115);await jobs.act(v.cool,done,{do:'done',note:'All three units are cold again.',photos:[await photo('Vista Mutiara 8-2')]});await jobs.act(landlord,done,{do:'approve',again:true});await jobs.act(landlord,done,{do:'paid',on:now});await jobs.act(v.cool,done,{do:'got_paid'});
 now=real;const open=await post(orion,'Orion Condominium 21-3','cleaning','Deep clean before move-in','One bedroom and one bathroom. Kitchen, windows and balcony too.',12);await offer('clean',open,320,5,'Windows and balcony included.');await offer('bright',open,380,3,'Includes disposal of two bulky items.');
}
