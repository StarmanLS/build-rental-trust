import { betterAuth } from 'better-auth';
import { createAuthMiddleware, APIError } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { genericOAuth } from 'better-auth/plugins/generic-oauth';
import { decodeJwt } from 'jose';
import { createHash } from 'node:crypto';
import type { openDatabase,openPostgres } from './db';
import {accountKey,assertMockAllowed,type IdentityConfig} from './identity-config';
import * as schema from './schema';
// Only the routes this app uses are reachable. Everything else, including every password route, is refused.
const allowed=(path:string)=>['/sign-in/social','/get-session','/sign-out','/error','/ok'].includes(path)||path.startsWith('/callback/');
const icPattern=/\d{6}[-\s]?\d{2}[-\s]?\d{4}/;
// Provider subjects are often random IDs, which can contain long digit runs. Only a free-standing IC number counts here.
const icSubject=/(?<![\w-])\d{6}-?\d{2}-?\d{4}(?![\w-])/;
export const PENDING_EMAIL_DOMAIN='@contact-pending.invalid';
/** Keeps the subject and a display name. Every other claim, including any IC number, is dropped here. */
export function minimalProfile(claims:Record<string,unknown>,config:Pick<IdentityConfig,'issuer'|'nameClaim'|'icClaim'>){
 const sub=typeof claims.sub==='string'?claims.sub.trim():'';
 const ic=String(claims[config.icClaim]??'').trim(),icDigits=ic.replace(/\D/g,'');
 // An IC number must never become the account key, because the account key is stored.
 if(!sub||claims.iss!==config.issuer||icSubject.test(sub)||(ic!==''&&sub.includes(ic))||(icDigits.length>=6&&sub.includes(icDigits)))return null;
 const raw=claims[config.nameClaim],name=typeof raw==='string'?raw.replace(/\s+/g,' ').trim().slice(0,80):'';
 const unsafe=!name||icPattern.test(name)||(ic!==''&&name.includes(ic));
 return {id:sub,sub,emailVerified:false,name:unsafe?'Rental Trust member':name};
}
export function createAuth(db:Awaited<ReturnType<typeof openDatabase>>|Awaited<ReturnType<typeof openPostgres>>,secret:string,baseURL:string,identity:IdentityConfig){
 if(identity.mode==='mock')assertMockAllowed(baseURL,process.env.NODE_ENV);
 const withoutTokens=<T extends object>(account:T)=>({data:{...account,accessToken:null,refreshToken:null,idToken:null,accessTokenExpiresAt:null,refreshTokenExpiresAt:null}});
 let started=false;
 return betterAuth({appName:'Rental Trust Local',baseURL,secret,trustedOrigins:[baseURL],database:drizzleAdapter(db.orm,{provider:'pg',schema}),
 hooks:{before:createAuthMiddleware(async ctx=>{
  started=true;
  if(!allowed(ctx.path))throw new APIError('NOT_FOUND',{message:'Not available'});
  if(ctx.path==='/sign-in/social'){
   // A token posted by the browser would skip the state, nonce and PKCE checks.
   const extra=Object.keys(ctx.body||{}).filter(key=>!['provider','callbackURL','errorCallbackURL','disableRedirect'].includes(key));
   if(extra.length||ctx.body?.provider!==identity.providerId)throw new APIError('BAD_REQUEST',{message:'Start sign-in from the sign-in page.'});
  }
 })},
 emailAndPassword:{enabled:false},
 // Never match a person by email: only a stored issuer plus subject opens an existing account.
 account:{updateAccountOnSignIn:false,accountLinking:{enabled:false}},
 databaseHooks:{account:{create:{before:async account=>withoutTokens(account)},update:{before:async account=>withoutTokens(account)}}},
 plugins:[genericOAuth({config:[{
  providerId:identity.providerId,name:identity.label,
  discoveryUrl:`${identity.issuer.replace(/\/$/,'')}/.well-known/openid-configuration`,
  requireIdTokenVerification:true,pkce:true,disableProviderLogout:true,
  clientId:identity.clientId,clientSecret:identity.clientSecret,redirectURI:identity.redirectURI,scopes:['openid','profile'],
  // Ask for a fresh sign-in every time, so the next person on a shared device is not let in.
  prompt:'login',
  // Better Auth verifies signature, issuer, audience, expiry and nonce before calling this.
  getUserInfo:async tokens=>tokens.idToken?minimalProfile(decodeJwt(tokens.idToken),identity):null,
  accountSubject:({profile})=>accountKey(identity,String(profile.sub)),
  // The provider is not assumed to supply an email. This placeholder cannot receive mail or match an invitation.
  mapProfileToUser:profile=>({email:createHash('sha256').update(accountKey(identity,String(profile.sub))).digest('hex').slice(0,40)+PENDING_EMAIL_DOMAIN,emailVerified:false,name:String(profile.name)})
 }]})],
 onAPIError:{errorURL:baseURL+'/'},
 // Messages only. Extra details can carry sign-in values, which do not belong in a log.
 logger:{log:(level,message)=>{
  // The test provider is served by this same process, so the first lookup happens before it listens. Better Auth retries at sign-in.
  if(identity.mode==='mock'&&!started&&/^(Discovery fetch failed|Provider ".*discovery)/.test(message))return;
  (level==='error'?console.error:level==='warn'?console.warn:console.log)(`[sign-in] ${message}`);
 }},
 session:{expiresIn:60*60*8,cookieCache:{enabled:false}},
 rateLimit:{enabled:true,window:60,max:60,customRules:{'/sign-in/social':{window:10,max:30}}},
 advanced:{useSecureCookies:baseURL.startsWith('https:')}
 });
}
