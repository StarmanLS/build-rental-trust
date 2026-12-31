// Chooses the sign-in provider from the environment. Incomplete settings stop the server; nothing falls back to the mock.
export type IdentityConfig={
 mode:'mock'|'mydigitalid';
 providerId:string;
 label:string;
 issuer:string;
 clientId:string;
 clientSecret:string;
 redirectURI:string;
 nameClaim:string;
 icClaim:string;
};
export class IdentityConfigError extends Error{}
const local=new Set(['localhost','127.0.0.1','[::1]']);
const REAL_PROVIDER_ID='mydigitalid',MOCK_PROVIDER_ID='test-sign-in';
export const MOCK_PATH='/test-identity';
export function assertMockAllowed(baseURL:string,nodeEnv:string|undefined){
 if(nodeEnv==='production')throw new IdentityConfigError('Test sign-in cannot run in production. Set IDENTITY_PROVIDER=mydigitalid with its complete settings.');
 if(!local.has(new URL(baseURL).hostname))throw new IdentityConfigError('Test sign-in runs on localhost only.');
}
function url(name:string,value:string){try{return new URL(value)}catch{throw new IdentityConfigError(`${name} must be a complete web address.`)}}
export function loadIdentityConfig(env:Record<string,string|undefined>,baseURL:string,mockSecret:string):IdentityConfig{
 const choice=env.IDENTITY_PROVIDER?.trim();
 if(choice==='mock'){
  assertMockAllowed(baseURL,env.NODE_ENV);
  return {mode:'mock',providerId:MOCK_PROVIDER_ID,label:'Test sign-in',issuer:baseURL+MOCK_PATH,clientId:'rental-trust-local',clientSecret:mockSecret,redirectURI:`${baseURL}/api/auth/callback/${MOCK_PROVIDER_ID}`,nameClaim:'nama',icClaim:'nric'};
 }
 if(choice!=='mydigitalid')throw new IdentityConfigError('Set IDENTITY_PROVIDER to "mock" (local testing) or "mydigitalid".');
 const required=['MYDIGITALID_ISSUER','MYDIGITALID_CLIENT_ID','MYDIGITALID_CLIENT_SECRET','MYDIGITALID_REDIRECT_URI','MYDIGITALID_NAME_CLAIM','MYDIGITALID_IC_CLAIM'] as const;
 const missing=required.filter(name=>!env[name]?.trim());
 if(missing.length)throw new IdentityConfigError(`MyDigital ID sign-in is not fully set up. Missing: ${missing.join(', ')}. The server will not start and will not use test sign-in instead.`);
 const value=(name:typeof required[number])=>env[name]!.trim();
 if(url('MYDIGITALID_ISSUER',value('MYDIGITALID_ISSUER')).protocol!=='https:')throw new IdentityConfigError('MYDIGITALID_ISSUER must use https.');
 const redirect=url('MYDIGITALID_REDIRECT_URI',value('MYDIGITALID_REDIRECT_URI')),expected=`${baseURL}/api/auth/callback/${REAL_PROVIDER_ID}`;
 if(redirect.href!==expected)throw new IdentityConfigError(`MYDIGITALID_REDIRECT_URI must be ${expected} for this server.`);
 return {mode:'mydigitalid',providerId:REAL_PROVIDER_ID,label:'MyDigital ID sign-in',issuer:value('MYDIGITALID_ISSUER'),clientId:value('MYDIGITALID_CLIENT_ID'),clientSecret:value('MYDIGITALID_CLIENT_SECRET'),redirectURI:expected,nameClaim:value('MYDIGITALID_NAME_CLAIM'),icClaim:value('MYDIGITALID_IC_CLAIM')};
}
// The local issuer address contains the port. Keep one stable key so changing PORT never orphans local accounts.
export const issuerKey=(config:IdentityConfig)=>config.mode==='mock'?'urn:rental-trust:test-sign-in':config.issuer;
export const accountKey=(config:IdentityConfig,subject:string)=>`${issuerKey(config)}|${subject}`;
