import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Browser,newPerson,startTestApp,type TestApp} from './helpers/mock-sign-in';
import {openDatabase} from '../server/db';
import {createAuth,minimalProfile} from '../server/auth';
import {accountKey,loadIdentityConfig} from '../server/identity-config';
import {endSessionsFromOtherProviders,linkTestPeople} from '../server/identity-accounts';
import {mountMockIdentity} from '../server/mock-identity';
import {RentalService} from '../server/domain';
import express from 'express';
let app:TestApp;const logs:string[]=[];
const original={log:console.log,warn:console.warn,error:console.error};
before(async()=>{for(const level of ['log','warn','error'] as const)console[level]=(...parts:unknown[])=>{logs.push(parts.map(p=>p instanceof Error?p.stack:typeof p==='string'?p:JSON.stringify(p)).join(' '))};app=await startTestApp();await linkTestPeople(app.db.pg,app.config)});
after(async()=>{Object.assign(console,original);await app?.close()});
beforeEach(()=>{app.fault.current=null});
const person=(subject:string)=>({action:'person',subject});
const count=async(table:string)=>Number((await app.db.pg.query(`SELECT count(*) n FROM ${table}`)).rows[0].n);
async function refused(run:(b:Browser)=>Promise<Response>,error:RegExp){
 const b=new Browser(app),sessions=await count('auth_session'),users=await count('auth_user'),r=await run(b);
 assert.equal(r.status,302);const to=new URL(r.headers.get('location')!,app.base);assert.equal(to.origin,app.base);assert.match(to.searchParams.get('error')||'',error);
 assert.equal(await count('auth_session'),sessions);assert.equal(await count('auth_user'),users);
 assert.equal((await b.json('/api/v1/me')).signedIn,false);
}

test('sign-in opens the linked sample account with its records, and sign-out ends the session',async()=>{
 const b=new Browser(app);const to=await b.signIn(person('test-aina'));assert.equal(to.searchParams.get('error'),null);
 const me=await b.json('/api/v1/me');assert.deepEqual([me.signedIn,me.name,me.contactEmail.email,me.identity.label],[true,'Aina','manager@example.invalid','Test sign-in']);
 const old=b.cookieHeader;assert.equal((await b.request('/api/auth/sign-out',{body:{}})).status,200);
 assert.equal((await new Browser(app).json('/api/v1/me',{headers:{cookie:old}})).signedIn,false);
});
test('the authorization request uses state, nonce and PKCE',async()=>{const url=new URL(await new Browser(app).start());for(const name of ['state','nonce','code_challenge'])assert.ok(url.searchParams.get(name)!.length>=32,name);assert.equal(url.searchParams.get('code_challenge_method'),'S256');assert.equal(url.searchParams.get('response_type'),'code')});
test('cancel, failure and expiry return to the app without signing in',async()=>{
 await refused(async b=>b.request(await b.callbackFor({action:'cancel'})),/^access_denied$/);
 await refused(async b=>b.request(await b.callbackFor({action:'fail'})),/^server_error$/);
 await refused(async b=>b.request(await b.callbackFor({action:'expire'})),/^invalid_code$/);
});
test('wrong, missing or another browser’s state is refused',async()=>{
 await refused(async b=>{const url=new URL(await b.callbackFor(person('test-aina')));url.searchParams.set('state','x'.repeat(32));return b.request(url.href)},/^state_mismatch$/);
 await refused(async b=>{const url=new URL(await b.callbackFor(person('test-aina')));url.searchParams.delete('state');return b.request(url.href)},/^state_not_found$/);
 await refused(async b=>b.request(await new Browser(app).callbackFor(person('test-aina'))),/^state_mismatch$/);
});
test('wrong or missing nonce is refused',async()=>{
 app.fault.current={claims:c=>({...c,nonce:'not-the-nonce'})};await refused(async b=>b.request(await b.callbackFor(person('test-aina'))),/^unable_to_get_user_info$/);
 app.fault.current={claims:({nonce:_,...c})=>c};await refused(async b=>b.request(await b.callbackFor(person('test-aina'))),/^unable_to_get_user_info$/);
});
test('bad signature, expired token, wrong issuer and wrong audience are refused',async()=>{
 for(const fault of [{wrongKey:true},{claims:(c:any)=>({...c,iat:c.iat-7200,exp:c.exp-7200})},{claims:(c:any)=>({...c,iss:'https://someone-else.invalid'})},{claims:(c:any)=>({...c,aud:'another-app'})}]){app.fault.current=fault;await refused(async b=>b.request(await b.callbackFor(person('test-aina'))),/^unable_to_get_user_info$/)}
});
test('a used callback, and a used code in a fresh request, are refused',async()=>{
 const b=new Browser(app),callback=await b.callbackFor(person('test-daniel'));assert.equal((await b.request(callback)).status,302);assert.equal((await b.json('/api/v1/me')).signedIn,true);
 const sessions=await count('auth_session');const again=await b.request(callback);assert.match(again.headers.get('location')!,/error=state_mismatch/);
 const fresh=new URL(await b.callbackFor(person('test-daniel')));fresh.searchParams.set('code',new URL(callback).searchParams.get('code')!);assert.match((await b.request(fresh.href)).headers.get('location')!,/error=invalid_code/);
 assert.equal(await count('auth_session'),sessions);
});
test('the test provider enforces client secret, PKCE, redirect address and one answer per request',async()=>{
 const b=new Browser(app),url=new URL(await b.start());
 const bad=new URL(url);bad.searchParams.set('redirect_uri','https://attacker.invalid/');assert.equal((await b.request(bad.href)).status,400);
 const id=await b.openTestPage(url.href),callback=new URL(await b.answer(id,person('test-aina')));
 assert.equal((await b.request(`/test-identity/requests/${id}`,{body:person('test-aina')})).status,410);
 const token=(body:Record<string,string>)=>fetch(app.network+'/test-identity/token',{method:'POST',headers:{host:new URL(app.base).host},body:new URLSearchParams({grant_type:'authorization_code',code:callback.searchParams.get('code')!,redirect_uri:app.config.redirectURI,client_id:app.config.clientId,...body})});
 assert.equal((await token({client_secret:'wrong',code_verifier:'x'})).status,401);
 assert.equal((await token({client_secret:app.config.clientSecret,code_verifier:'x'.repeat(64)})).status,400);
 assert.equal((await b.request(callback.href)).headers.get('location')!.includes('invalid_code'),true);
 assert.equal((await b.request(`/test-identity/requests/${await b.openTestPage(await b.start())}`,{body:{action:'cancel'},headers:{origin:'https://foreign.invalid'}})).status,403);
});
test('password, sign-up, reset and profile endpoints are disabled, and a posted token cannot skip the flow',async()=>{
 const b=new Browser(app);await b.signIn(person('test-aina'));const email='manager@example.invalid',password='LocalRental!2026';
 for(const [path,body] of [['/sign-up/email',{name:'X Y',email:'new@example.invalid',password}],['/sign-in/email',{email,password}],['/request-password-reset',{email}],['/reset-password',{token:'x',newPassword:password}],['/change-password',{currentPassword:password,newPassword:password}],['/verify-password',{password}],['/change-email',{newEmail:'x@example.invalid'}],['/update-user',{name:'Changed'}],['/send-verification-email',{email}],['/link-social',{provider:app.config.providerId}],['/delete-user',{}],['/get-access-token',{providerId:app.config.providerId}]] as const)assert.equal((await b.request('/api/auth'+path,{body})).status,404,path);
 for(const path of ['/verify-email?token=x','/reset-password/x','/list-accounts','/list-sessions'])assert.equal((await b.request('/api/auth'+path)).status,404,path);
 for(const extra of [{idToken:{token:'x.y.z'}},{additionalParams:{prompt:'none'}},{scopes:['email']}])assert.equal((await b.request('/api/auth/sign-in/social',{body:{provider:app.config.providerId,callbackURL:'/',...extra}})).status,400);
 assert.equal((await b.request('/api/auth/sign-in/social',{body:{provider:app.config.providerId,callbackURL:'https://attacker.invalid/'}})).status,403);
});
test('one identity means one account; the same name or email never joins two people',async()=>{
 const users=await count('auth_user');for(let i=0;i<2;i++)await new Browser(app).signIn(person('test-aina'));assert.equal(await count('auth_user'),users);
 // Same name as Aina, and a provider that claims Aina's email: still a separate person.
 app.fault.current={claims:c=>({...c,email:'manager@example.invalid',email_verified:true})};
 const other=await newPerson(app,'Aina');assert.equal(await count('auth_user'),users+1);
 const me=await other.json('/api/v1/me');assert.equal(me.contactEmail.confirmed,false);assert.equal((await other.request('/api/v1/dashboard')).status,403);
 const row=(await app.db.pg.query('SELECT subject FROM test_identity_people ORDER BY created_at DESC LIMIT 1')).rows[0];
 await Promise.all([0,1].map(()=>new Browser(app).signIn(person(row.subject))));assert.equal(await count('auth_user'),users+1);
 assert.equal((await app.db.pg.query('SELECT 1 FROM auth_account WHERE account_id=$1',[accountKey(app.config,row.subject)])).rows.length,1);
});
test('no IC number or provider token is stored or logged',async()=>{
 const ic='FAKE-999999-99-9999';app.fault.current={claims:c=>({...c,nric:ic,nama:`Fictional Person ${ic}`,ic_copy:ic})};
 const b=await newPerson(app,'Privacy Check');assert.equal((await b.json('/api/v1/me')).name,'Rental Trust member');
 app.fault.current={claims:c=>({...c,nric:ic,sub:ic})};await refused(async x=>x.request(await x.callbackFor(person('test-aina'))),/^unable_to_get_user_info$/);
 let dump='';for(const {tablename} of (await app.db.pg.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rows)dump+=JSON.stringify((await app.db.pg.query(`SELECT * FROM "${tablename}"`)).rows);
 assert.ok(dump.includes('Privacy Check'));assert.doesNotMatch(dump+logs.join('\n'),/999999|000000-00-0000/);
 assert.equal((await app.db.pg.query('SELECT 1 FROM auth_account WHERE id_token IS NOT NULL OR access_token IS NOT NULL OR refresh_token IS NOT NULL')).rows.length,0);
});
test('claims are reduced to subject and name, and an IC number is never the account key',()=>{
 const c={issuer:'https://id.invalid',nameClaim:'nama',icClaim:'nric'},iss=c.issuer;
 assert.deepEqual(minimalProfile({iss,sub:'abc',nama:' Fictional  Name ',nric:'000000-00-0000',email:'a@b.invalid'},c),{id:'abc',sub:'abc',emailVerified:false,name:'Fictional Name'});
 for(const bad of [{iss,sub:'000000000000',nric:'000000-00-0000'},{iss,sub:'000000-00-0000'},{iss,sub:''},{iss:'https://other.invalid',sub:'abc'}])assert.equal(minimalProfile(bad,c),null);
});
test('a random account ID that happens to contain many digits is accepted',()=>{
 const c={issuer:'https://id.invalid',nameClaim:'nama',icClaim:'nric'};
 for(const sub of ['35232007-5484-44dc-99c7-715895dcbba8','cf9b25f1-18dd-472d-9d23-214138003030','test-person-35232007-5484-44dc-99c7-715895dcbba8',...Array.from({length:3000},()=>randomUUID())])assert.equal(minimalProfile({iss:c.issuer,sub,nric:'000000-00-0000'},c)?.sub,sub);
 for(const sub of ['mykad:000000000000','mykad:000000-00-0000'])assert.equal(minimalProfile({iss:c.issuer,sub},c),null);
 assert.equal(minimalProfile({iss:c.issuer,sub:'user-000000000000-x',nric:'000000-00-0000'},c),null);
});
test('contact email is confirmed once, by the same person, and cannot take over an address',async()=>{
 const b=await newPerson(app,'Contact Person'),post=(who:Browser,path:string,body:unknown)=>who.request('/api/v1/me/contact-email'+path,{body});
 assert.equal((await post(b,'',{email:'person@example.com'})).status,422);
 assert.equal((await post(b,'',{email:'first@example.invalid'})).status,200);assert.equal((await b.json('/api/v1/me')).contactEmail.pendingEmail,'first@example.invalid');
 const link=async(email:string)=>{const u=new URL((await app.db.pg.query('SELECT link FROM mail WHERE recipient=$1 ORDER BY created_at DESC LIMIT 1',[email])).rows[0].link);return {id:u.searchParams.get('confirm-email'),token:u.hash.slice(1)}};
 const first=await link('first@example.invalid');assert.equal((await post(b,'',{email:'second@example.invalid'})).status,200);
 assert.equal((await post(b,'/confirm',first)).status,409);const second=await link('second@example.invalid');
 assert.equal((await post(await newPerson(app,'Someone Else'),'/confirm',second)).status,404);
 assert.equal((await post(b,'/confirm',{...second,token:'0'.repeat(64)})).status,404);
 await app.db.pg.query("UPDATE contact_email_confirmations SET expires_at=now()-interval '1 minute' WHERE id=$1",[second.id]);assert.equal((await post(b,'/confirm',second)).status,409);
 // An address in use gets the same answer on screen, and a notice without a confirmation link.
 const taken=await post(b,'',{email:'Manager@Example.invalid'});assert.equal(taken.status,200);assert.equal((await link('manager@example.invalid')).id,null);
 await b.confirmEmail('contact@example.invalid');assert.equal((await b.json('/api/v1/me')).contactEmail.email,'contact@example.invalid');
 assert.equal((await post(b,'',{email:'third@example.invalid'})).status,409);assert.equal((await b.request('/api/v1/dashboard')).status,200);
});
test('two people cannot both confirm one address',async()=>{
 const people=[await newPerson(app,'First Claim'),await newPerson(app,'Second Claim')],email='shared@example.invalid',links=[];
 for(const b of people){assert.equal((await b.request('/api/v1/me/contact-email',{body:{email}})).status,200);const u=new URL((await app.db.pg.query('SELECT link FROM mail WHERE recipient=$1 ORDER BY created_at DESC LIMIT 1',[email])).rows[0].link);links.push({id:u.searchParams.get('confirm-email'),token:u.hash.slice(1)})}
 const results=[];for(const [i,b] of people.entries())results.push((await b.request('/api/v1/me/contact-email/confirm',{body:links[i]})).status);assert.deepEqual(results,[200,409]);
});
test('an invitation reaches only the person whose confirmed contact email matches',async()=>{
 const aina=new Browser(app);await aina.signIn(person('test-aina'));
 const property=await aina.json('/api/v1/properties',{body:{label:'Invite test unit',address:'Fictional Road, Kuala Lumpur',kind:'Apartment',role:'owner'}});
 const tenancy=await aina.json('/api/v1/tenancies',{body:{propertyId:property.id,startDate:'2027-01-01',endDate:'2027-12-31',rent:1500}});
 const link=new URL((await aina.json(`/api/v1/tenancies/${tenancy.id}/invite`,{body:{email:'invited@example.invalid'}})).link),id=link.searchParams.get('invite'),answer={token:link.hash.slice(1),decision:'accept'};
 const b=await newPerson(app,'Invited Person');assert.equal((await b.request(`/api/v1/invitations/${id}/respond`,{body:answer})).status,403);
 const wrong=await newPerson(app,'Wrong Person','wrong@example.invalid');assert.equal((await wrong.request(`/api/v1/invitations/${id}/respond`,{body:answer})).status,404);
 await b.confirmEmail('invited@example.invalid');assert.equal((await b.json('/api/v1/dashboard')).invitations[0].id,id);
 assert.equal((await b.request(`/api/v1/invitations/${id}/respond`,{body:answer})).status,200);
});
test('test sign-in never counts as verified identity',async()=>{
 const b=await newPerson(app,'Plain Owner','plain-owner@example.invalid'),p=await b.json('/api/v1/properties',{body:{label:'Identity test unit',address:'Fictional Street, Kuala Lumpur',kind:'Apartment',role:'owner'}});
 const row=(await app.db.pg.query('SELECT v.identity_status,c.status FROM property_verifications v JOIN claims c USING(property_id) WHERE v.property_id=$1',[p.id])).rows[0];assert.deepEqual(row,{identity_status:'not_started',status:'unverified'});
 assert.equal((await app.db.pg.query("SELECT 1 FROM property_verifications WHERE identity_status<>'not_started'")).rows.length,0);
 assert.doesNotMatch(JSON.stringify(await b.json('/api/v1/me')),/verified/i);
});
test('production and non-local addresses lock the test provider out',async()=>{
 const local='http://localhost:5199';
 assert.throws(()=>loadIdentityConfig({IDENTITY_PROVIDER:'mock',NODE_ENV:'production'},local,'s'),/cannot run in production/);
 for(const base of ['https://rental.invalid','http://192.168.1.20:5199','http://localhost.attacker.invalid'])assert.throws(()=>loadIdentityConfig({IDENTITY_PROVIDER:'mock'},base,'s'),/localhost only/);
 const before=process.env.NODE_ENV,config=loadIdentityConfig({IDENTITY_PROVIDER:'mock'},local,'s');
 try{Object.assign(process.env,{NODE_ENV:'production'});await assert.rejects(mountMockIdentity(express(),app.db.pg,config,local),/cannot run in production/);assert.throws(()=>createAuth(app.db,'x'.repeat(40),local,config),/cannot run in production/)}finally{if(before===undefined)delete (process.env as any).NODE_ENV;else Object.assign(process.env,{NODE_ENV:before})}
});
test('missing or incomplete real settings refuse to start and never fall back',async()=>{
 const base='http://localhost:5199',full={IDENTITY_PROVIDER:'mydigitalid',MYDIGITALID_ISSUER:'https://id.invalid/realms/test',MYDIGITALID_CLIENT_ID:'client',MYDIGITALID_CLIENT_SECRET:'fake',MYDIGITALID_REDIRECT_URI:base+'/api/auth/callback/mydigitalid',MYDIGITALID_NAME_CLAIM:'nama',MYDIGITALID_IC_CLAIM:'nric'};
 for(const env of [{},{IDENTITY_PROVIDER:'other'}])assert.throws(()=>loadIdentityConfig(env,base,'s'),/Set IDENTITY_PROVIDER/);
 for(const name of Object.keys(full).slice(1))for(const value of [undefined,' '])assert.throws(()=>loadIdentityConfig({...full,[name]:value},base,'s'),new RegExp(name));
 assert.throws(()=>loadIdentityConfig({...full,MYDIGITALID_ISSUER:'http://id.invalid'},base,'s'),/https/);
 assert.throws(()=>loadIdentityConfig({...full,MYDIGITALID_REDIRECT_URI:'https://elsewhere.invalid/x'},base,'s'),/REDIRECT_URI must be/);
 const config=loadIdentityConfig(full,base,'s');assert.equal(config.mode,'mydigitalid');
 await assert.rejects(mountMockIdentity(express(),app.db.pg,config,base),/not enabled/);await assert.rejects(linkTestPeople(app.db.pg,config),/test sign-in only/);
});
test('earlier password accounts keep their records, and changing provider ends old sessions',async()=>{
 const db=await openDatabase();try{
  const config=app.config,id=randomUUID(),now='now()';
  await db.pg.query(`INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES('old-aina','Aina','manager@example.invalid',true,${now},${now}),($1,'Earlier Person','earlier@example.invalid',true,${now},${now})`,[id]);
  for(const user of ['old-aina',id])await db.pg.query(`INSERT INTO auth_account(id,account_id,provider_id,user_id,password,created_at,updated_at) VALUES($1,$2,'credential',$2,'hash',${now},${now})`,[randomUUID(),user]);
  const property=await new RentalService(db.pg,app.base).createProperty('old-aina',{label:'Earlier unit',address:'Fictional address KL',kind:'Apartment',role:'owner'});
  const session=()=>db.pg.query(`INSERT INTO auth_session(id,expires_at,token,created_at,updated_at,user_id) VALUES($1,now()+interval '1 hour',$1,${now},${now},$2)`,[randomUUID(),id]),sessions=async()=>(await db.pg.query('SELECT 1 FROM auth_session')).rows.length;
  await session();await endSessionsFromOtherProviders(db.pg,config);assert.equal(await sessions(),0);
  await session();await endSessionsFromOtherProviders(db.pg,config);assert.equal(await sessions(),1);
  await endSessionsFromOtherProviders(db.pg,{...config,mode:'mydigitalid',issuer:'https://id.invalid'});assert.equal(await sessions(),0);
  for(let i=0;i<2;i++)await linkTestPeople(db.pg,config);
  const owner=async(subject:string)=>(await db.pg.query('SELECT user_id FROM auth_account WHERE account_id=$1',[accountKey(config,subject)])).rows.map(r=>r.user_id);
  assert.deepEqual(await owner('test-aina'),['old-aina']);assert.deepEqual(await owner('test-earlier-'+id),[id]);
  assert.equal((await db.pg.query("SELECT 1 FROM claims WHERE property_id=$1 AND user_id='old-aina'",[property.id])).rows.length,1);
 }finally{await db.pg.close()}
});
