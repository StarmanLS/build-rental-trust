// Local OpenID Connect provider for testing. It checks no real identity and holds fictional people only.
import express from 'express';
import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {SignJWT,exportJWK,generateKeyPair,type JWTPayload} from 'jose';
import {z} from 'zod';
import type {QueryPort} from './db';
import {assertMockAllowed,MOCK_PATH,type IdentityConfig} from './identity-config';
type SignInRequest={state:string,nonce:string,challenge:string,until:number};
type Code={subject:string,nonce:string,challenge:string,until:number};
/** Lets tests produce the bad tokens a real client must refuse. Not reachable over HTTP. */
export type TokenFault={claims?:(claims:JWTPayload)=>JWTPayload,wrongKey?:boolean};
const REQUEST_MS=5*60_000,CODE_MS=60_000,MAX_OPEN=500;
const same=(a:string,b:string)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)};
const loopback=(address?:string)=>!!address&&(address==='::1'||address.replace(/^::ffff:/,'').startsWith('127.'));
const choice=z.discriminatedUnion('action',[
 z.object({action:z.literal('person'),subject:z.string().min(1).max(100)}).strict(),
 z.object({action:z.literal('new'),name:z.string().trim().min(2,'Enter a fictional name').max(60).regex(/^[^\d<>@]+$/,'Use a fictional name without numbers')}).strict(),
 z.object({action:z.literal('cancel')}).strict(),
 z.object({action:z.literal('fail')}).strict(),
 z.object({action:z.literal('expire')}).strict()
]);
export async function mountMockIdentity(server:express.Express,db:QueryPort,config:IdentityConfig,baseURL:string){
 if(config.mode!=='mock')throw new Error('Test sign-in is not enabled');
 assertMockAllowed(baseURL,process.env.NODE_ENV);
 const keys=await generateKeyPair('RS256'),wrong=await generateKeyPair('RS256'),kid=randomUUID();
 const jwk={...await exportJWK(keys.publicKey),kid,alg:'RS256',use:'sig'};
 const requests=new Map<string,SignInRequest>(),codes=new Map<string,Code>();
 const fault:{current:TokenFault|null}={current:null};
 const prune=()=>{const now=Date.now();for(const map of [requests,codes])for(const [key,value] of map)if(value.until<now-REQUEST_MS||map.size>MAX_OPEN)map.delete(key)};
 const back=(params:Record<string,string>)=>{const url=new URL(config.redirectURI);for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);return url.toString()};
 const issueCode=(request:SignInRequest,subject:string,until:number)=>{const code=randomBytes(32).toString('hex');codes.set(code,{subject,nonce:request.nonce,challenge:request.challenge,until});return back({code,state:request.state})};
 const router=express.Router();
 router.use((req,res,next)=>{
  if(!loopback(req.socket.remoteAddress))return void res.status(403).json({message:'Test sign-in runs on this computer only'});
  res.setHeader('Cache-Control','no-store');next();
 });
 router.get('/.well-known/openid-configuration',(_req,res)=>{res.json({issuer:config.issuer,authorization_endpoint:config.issuer+'/authorize',token_endpoint:config.issuer+'/token',jwks_uri:config.issuer+'/jwks',response_types_supported:['code'],subject_types_supported:['public'],id_token_signing_alg_values_supported:['RS256'],code_challenge_methods_supported:['S256'],token_endpoint_auth_methods_supported:['client_secret_post']})});
 router.get('/jwks',(_req,res)=>{res.json({keys:[jwk]})});
 router.get('/authorize',(req,res)=>{
  const q=(name:string)=>typeof req.query[name]==='string'?req.query[name] as string:'';
  // Never redirect to an address that was not registered.
  if(q('client_id')!==config.clientId||q('redirect_uri')!==config.redirectURI)return void res.status(400).json({message:'Unknown application'});
  if(q('response_type')!=='code'||!q('scope').split(' ').includes('openid')||!q('state')||!q('nonce')||q('code_challenge_method')!=='S256'||!q('code_challenge'))return void res.redirect(302,back({error:'invalid_request',state:q('state')}));
  prune();const id=randomBytes(24).toString('hex');
  requests.set(id,{state:q('state'),nonce:q('nonce'),challenge:q('code_challenge'),until:Date.now()+REQUEST_MS});
  res.redirect(302,`${baseURL}/test-sign-in?request=${id}`);
 });
 router.get('/requests/:id',async(req,res)=>{
  const request=requests.get(req.params.id);
  if(!request||request.until<Date.now())return void res.status(410).json({message:'This test sign-in has expired. Go back and start again.'});
  res.json({people:(await db.query('SELECT subject,name,note FROM test_identity_people ORDER BY created_at,subject LIMIT 50')).rows});
 });
 router.post('/requests/:id',express.json({limit:'5kb'}),async(req,res)=>{
  if(req.headers.origin!==baseURL)return void res.status(403).json({message:'Request origin is not allowed'});
  const parsed=choice.safeParse(req.body);if(!parsed.success)return void res.status(422).json({message:parsed.error.issues.map(i=>i.message).join('. ')});
  const x=parsed.data,id=String(req.params.id),request=requests.get(id);
  if(!request||request.until<Date.now())return void res.status(410).json({message:'This test sign-in has expired. Go back and start again.'});
  if(x.action==='person'&&!(await db.query('SELECT 1 FROM test_identity_people WHERE subject=$1',[x.subject])).rows.length)return void res.status(404).json({message:'Choose a person from the list'});
  // One answer per request, even if the button is pressed twice.
  if(!requests.delete(id))return void res.status(410).json({message:'This test sign-in was already used. Go back and start again.'});
  if(x.action==='cancel')return void res.json({redirect:back({error:'access_denied',state:request.state})});
  if(x.action==='fail')return void res.json({redirect:back({error:'server_error',state:request.state})});
  // A code that is already out of date, so the app's own expiry handling is what gets tested.
  if(x.action==='expire')return void res.json({redirect:issueCode(request,'expired',Date.now()-1)});
  let subject:string;
  if(x.action==='new'){subject='test-person-'+randomUUID();await db.query('INSERT INTO test_identity_people(subject,name,note) VALUES($1,$2,$3)',[subject,x.name,'Added on this computer'])}
  else subject=x.subject;
  res.json({redirect:issueCode(request,subject,Date.now()+CODE_MS)});
 });
 router.post('/token',express.urlencoded({extended:false,limit:'10kb'}),async(req,res)=>{
  const body=req.body||{},text=(name:string)=>typeof body[name]==='string'?body[name] as string:'';
  if(text('client_id')!==config.clientId||!same(text('client_secret'),config.clientSecret))return void res.status(401).json({error:'invalid_client'});
  const code=codes.get(text('code'));codes.delete(text('code'));
  const verifier=createHash('sha256').update(text('code_verifier')).digest('base64url');
  if(text('grant_type')!=='authorization_code'||!code||code.until<Date.now()||text('redirect_uri')!==config.redirectURI||!same(verifier,code.challenge))return void res.status(400).json({error:'invalid_grant'});
  const person=(await db.query('SELECT name FROM test_identity_people WHERE subject=$1',[code.subject])).rows[0];
  if(!person)return void res.status(400).json({error:'invalid_grant'});
  const now=Math.floor(Date.now()/1000);
  // The IC claim is an obviously fake value. It exists to prove that the app throws it away.
  let claims:JWTPayload={iss:config.issuer,aud:config.clientId,sub:code.subject,iat:now,exp:now+300,nonce:code.nonce,[config.nameClaim]:person.name,[config.icClaim]:'000000-00-0000'};
  if(fault.current?.claims)claims=fault.current.claims(claims);
  const id_token=await new SignJWT(claims).setProtectedHeader({alg:'RS256',kid}).sign(fault.current?.wrongKey?wrong.privateKey:keys.privateKey);
  res.json({access_token:randomBytes(24).toString('hex'),token_type:'Bearer',expires_in:300,id_token});
 });
 router.use((_req,res)=>{res.status(404).json({message:'Not available'})});
 router.use((_error:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{res.status(400).json({message:'Unable to continue the test sign-in'})});
 server.use(MOCK_PATH,router);
 return {fault};
}
