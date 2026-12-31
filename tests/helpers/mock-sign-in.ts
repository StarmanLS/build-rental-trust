// Shared by tests: a real local server, the real sign-in flow and the test identity provider.
import assert from 'node:assert/strict';
import {createServer,type Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {randomBytes} from 'node:crypto';
import express from 'express';
import {openDatabase} from '../../server/db';
import {createAuth} from '../../server/auth';
import {mountApi} from '../../server/api';
import {loadIdentityConfig} from '../../server/identity-config';
import {mountMockIdentity} from '../../server/mock-identity';
export class Browser{
 cookies=new Map<string,string>();
 constructor(private app:TestApp,private ip=`127.0.1.${++Browser.count%250+1}`){}
 static count=0;
 get cookieHeader(){return [...this.cookies].map(([k,v])=>`${k}=${v}`).join('; ')}
 /** Requests go to the loopback address while the Host header stays "localhost", as in a browser. */
 async request(target:string,init:{method?:string,body?:unknown,headers?:Record<string,string>}={}){
  const url=new URL(target,this.app.base);
  const response=await fetch(this.app.network+url.pathname+url.search,{method:init.method||(init.body===undefined?'GET':'POST'),redirect:'manual',signal:AbortSignal.timeout(10000),
   headers:{host:url.host,origin:this.app.base,'x-forwarded-for':this.ip,...(this.cookies.size?{cookie:this.cookieHeader}:{}),...(init.body===undefined?{}:{'content-type':'application/json'}),...init.headers},body:init.body===undefined?undefined:JSON.stringify(init.body)});
  for(const line of response.headers.getSetCookie()){const [pair,...attributes]=line.split(';');const at=pair.indexOf('=');const name=pair.slice(0,at),value=pair.slice(at+1);if(!value||attributes.some(a=>/max-age=0/i.test(a)))this.cookies.delete(name);else this.cookies.set(name,value)}
  return response;
 }
 async json(target:string,init?:Parameters<Browser['request']>[1]){return (await this.request(target,init)).json() as Promise<any>}
 /** Presses "Continue with MyDigital ID" and returns the provider address. */
 async start(callbackURL='/'){const r=await this.request('/api/auth/sign-in/social',{body:{provider:this.app.config.providerId,callbackURL,errorCallbackURL:'/'}});assert.equal(r.status,200);return (await r.json()).url as string}
 async openTestPage(authorizeUrl:string){const r=await this.request(authorizeUrl);assert.equal(r.status,302);return new URL(r.headers.get('location')!).searchParams.get('request')!}
 /** Answers the test page and returns the callback address, without opening it. */
 async answer(id:string,body:unknown){const r=await this.request(`/test-identity/requests/${id}`,{body});assert.equal(r.status,200);return (await r.json()).redirect as string}
 async callbackFor(body:unknown){return this.answer(await this.openTestPage(await this.start()),body)}
 /** Completes the whole flow and returns where the app sends the person. */
 async signIn(body:unknown){const r=await this.request(await this.callbackFor(body));assert.equal(r.status,302);return new URL(r.headers.get('location')!,this.app.base)}
 async confirmEmail(email:string){
  assert.equal((await this.request('/api/v1/me/contact-email',{body:{email}})).status,200);
  const link=new URL((await this.app.db.pg.query("SELECT link FROM mail WHERE recipient=$1 AND link LIKE '%confirm-email=%' ORDER BY created_at DESC LIMIT 1",[email])).rows[0].link);
  assert.equal((await this.request('/api/v1/me/contact-email/confirm',{body:{id:link.searchParams.get('confirm-email'),token:link.hash.slice(1)}})).status,200);
 }
}
export type TestApp={db:Awaited<ReturnType<typeof openDatabase>>,server:Server,base:string,network:string,config:ReturnType<typeof loadIdentityConfig>,fault:Awaited<ReturnType<typeof mountMockIdentity>>['fault'],close:()=>Promise<void>};
export async function startTestApp():Promise<TestApp>{
 const db=await openDatabase(),app=express(),server=createServer(app);
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>resolve())});
 const port=(server.address() as AddressInfo).port,base=`http://localhost:${port}`,config=loadIdentityConfig({IDENTITY_PROVIDER:'mock'},base,randomBytes(32).toString('hex'));
 const auth=createAuth(db,randomBytes(48).toString('hex'),base,config);
 mountApi(app,db.pg,auth,base,config);
 const {fault}=await mountMockIdentity(app,db.pg,config,base);
 return {db,server,base,network:`http://127.0.0.1:${port}`,config,fault,close:async()=>{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));await db.pg.close()}};
}
/** Signs in a new fictional person and confirms their contact email. */
export async function newPerson(app:TestApp,name:string,email?:string){
 const browser=new Browser(app);await browser.signIn({action:'new',name});
 assert.equal((await browser.json('/api/v1/me')).signedIn,true);
 if(email)await browser.confirmEmail(email);
 return browser;
}
