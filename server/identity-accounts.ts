import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort} from './db';
import {DomainError} from './domain';
import {accountKey,issuerKey,type IdentityConfig} from './identity-config';
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
/** Sessions opened by another provider, or by the old passwords, must not survive a change of provider. */
export async function endSessionsFromOtherProviders(db:DatabasePort,config:IdentityConfig){
 await db.transaction(async tx=>{
  const current=(await tx.query('SELECT issuer FROM identity_issuer')).rows[0]?.issuer;
  if(current===issuerKey(config))return;
  await tx.query('DELETE FROM auth_session');
  await tx.query('INSERT INTO identity_issuer(singleton,issuer) VALUES(true,$1) ON CONFLICT(singleton) DO UPDATE SET issuer=EXCLUDED.issuer,updated_at=now()',[issuerKey(config)]);
 });
}
export const samplePeople=[
 {subject:'test-aina',name:'Aina',email:'manager@example.invalid',note:'Landlord'},
 {subject:'test-daniel',name:'Daniel',email:'tenant@example.invalid',note:'Tenant'},
 {subject:'test-unrelated',name:'Unrelated User',email:'outsider@example.invalid',note:'Not connected to anyone'},
 {subject:'test-reviewer',name:'Review Officer',email:'reviewer@example.invalid',note:'Reviews property claims'}
];
/**
 * Explicit fixture setup for the local test provider. Emails here identify our own sample rows once;
 * sign-in itself never matches by email. A confirmed fixture email is not an identity check.
 */
export async function linkTestPeople(db:DatabasePort,config:IdentityConfig){
 if(config.mode!=='mock')throw new Error('Sample people belong to test sign-in only');
 await db.transaction(async tx=>{
  const link=async(userId:string,subject:string,name:string,note:string)=>{
   await tx.query('INSERT INTO test_identity_people(subject,name,note) VALUES($1,$2,$3) ON CONFLICT(subject) DO NOTHING',[subject,name,note]);
   await tx.query('INSERT INTO auth_account(id,account_id,provider_id,user_id,created_at,updated_at) VALUES($1,$2,$3,$4,now(),now()) ON CONFLICT(provider_id,account_id) DO NOTHING',[randomUUID(),accountKey(config,subject),config.providerId,userId]);
  };
  for(const person of samplePeople){
   let user=(await tx.query('SELECT id FROM auth_user WHERE email=$1',[person.email])).rows[0];
   if(!user){user={id:randomUUID()};await tx.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[user.id,person.name,person.email])}
   await link(user.id,person.subject,person.name,person.note);
  }
  // Accounts made earlier with a password on this computer keep their records and become selectable test people.
  const earlier=(await tx.query("SELECT u.id,u.name FROM auth_user u WHERE u.email LIKE '%@example.invalid' AND EXISTS(SELECT 1 FROM auth_account a WHERE a.user_id=u.id AND a.provider_id='credential') AND NOT EXISTS(SELECT 1 FROM auth_account a WHERE a.user_id=u.id AND a.provider_id=$1)",[config.providerId])).rows;
  for(const user of earlier)await link(user.id,'test-earlier-'+user.id,user.name,'Earlier local account');
  await tx.query("INSERT INTO reviewer_grants(user_id) SELECT id FROM auth_user WHERE email='reviewer@example.invalid' ON CONFLICT DO NOTHING");
 });
}
export class ContactEmailService{
 constructor(private db:DatabasePort,private baseURL:string){}
 async status(user:{id:string,email:string,emailVerified:boolean}){
  if(user.emailVerified)return {confirmed:true,email:user.email,pendingEmail:null};
  const pending=(await this.db.query("SELECT email FROM contact_email_confirmations WHERE user_id=$1 AND status='pending' AND expires_at>now()",[user.id])).rows[0];
  return {confirmed:false,email:null,pendingEmail:pending?.email||null};
 }
 async request(user:{id:string,emailVerified:boolean},body:unknown){
  const {email}=z.object({email:z.string().trim().toLowerCase().max(200).email('Enter a valid email address').endsWith('@example.invalid','This local preview accepts fictional @example.invalid email addresses only')}).strict().parse(body);
  return this.db.transaction(async tx=>{
   const current=(await tx.query('SELECT email_verified FROM auth_user WHERE id=$1 FOR UPDATE',[user.id])).rows[0];
   if(!current||current.email_verified)throw new DomainError(409,'Your contact email is already confirmed');
   if(Number((await tx.query("SELECT count(*) n FROM contact_email_confirmations WHERE user_id=$1 AND created_at>now()-interval '15 minutes'",[user.id])).rows[0].n)>=5)throw new DomainError(429,'Too many confirmation emails. Try again in 15 minutes.');
   await tx.query("UPDATE contact_email_confirmations SET status='replaced' WHERE user_id=$1 AND status='pending'",[user.id]);
   const id=randomUUID(),token=randomBytes(32).toString('hex');
   await tx.query("INSERT INTO contact_email_confirmations(id,user_id,email,token_hash,expires_at) VALUES($1,$2,$3,$4,now()+interval '1 hour')",[id,user.id,email,hash(token)]);
   // The screen says the same thing either way, so it does not reveal who already has an account.
   const taken=(await tx.query('SELECT 1 FROM auth_user WHERE email=$1 AND id<>$2',[email,user.id])).rows.length>0;
   await tx.query('INSERT INTO mail(id,recipient,subject,link) VALUES($1,$2,$3,$4)',taken?[randomUUID(),email,'This email already belongs to a Rental Trust account',this.baseURL+'/']:[randomUUID(),email,'Confirm your contact email',`${this.baseURL}/?confirm-email=${id}#${token}`]);
   return {pendingEmail:email};
  });
 }
 async confirm(user:{id:string},body:unknown){
  const x=z.object({id:z.string().uuid(),token:z.string().length(64)}).strict().parse(body);
  return this.db.transaction(async tx=>{
   const row=(await tx.query('SELECT *,expires_at>now() live FROM contact_email_confirmations WHERE id=$1 AND user_id=$2 FOR UPDATE',[x.id,user.id])).rows[0];
   if(!row||row.token_hash!==hash(x.token))throw new DomainError(404,'This confirmation link is not for this account. Sign in as the person who asked for it.');
   if(row.status==='confirmed')return {email:row.email,replayed:true};
   if(row.status!=='pending'||!row.live)throw new DomainError(409,'This confirmation link has expired or was replaced. Ask for a new one.');
   if((await tx.query('SELECT 1 FROM auth_user WHERE email=$1 AND id<>$2',[row.email,user.id])).rows.length)throw new DomainError(409,'This email cannot be used. Choose a different one.');
   // The unique address decides when two people confirm the same one at the same moment.
   try{await tx.query('UPDATE auth_user SET email=$1,email_verified=true,updated_at=now() WHERE id=$2',[row.email,user.id])}
   catch(error){if((error as {code?:string}).code==='23505')throw new DomainError(409,'This email cannot be used. Choose a different one.');throw error}
   await tx.query("UPDATE contact_email_confirmations SET status='confirmed' WHERE id=$1",[x.id]);
   await tx.query('INSERT INTO events(id,actor_id,tenancy_id,action,detail) VALUES($1,$2,NULL,$3,$4)',[randomUUID(),user.id,'Contact email confirmed','Used for invitations and notices. This is not an identity check.']);
   return {email:row.email};
  });
 }
}
