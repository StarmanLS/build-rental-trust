// Stands in for the address bar, the page history and the network inside this one page.
import {Buffer} from 'buffer';
export const BASE='http://localhost:5199';
const st={url:new URL(BASE+'/')},subs=new Set();
export const onNavigate=f=>{subs.add(f);return()=>subs.delete(f)};
export const go=to=>{st.url=new URL(to,BASE);subs.forEach(f=>f(st.url.pathname))};
export const location={get search(){return st.url.search},get hash(){return st.url.hash},get pathname(){return st.url.pathname},get href(){return st.url.href},get origin(){return BASE},assign:go};
export const history={replaceState(_a,_b,u){st.url=new URL(u,BASE)}};
let handler;export const setHandler=h=>{handler=h};
export async function fetch(path,init={}){const r=await handler(init.method||'GET',path,init.body);return {ok:r.status<400,status:r.status,headers:r.headers,bytes:r.bytes,blob:async()=>new Blob([r.bytes],{type:r.headers['content-type']||''}),json:async()=>JSON.parse(r.text())}}
let ask;export const setAsk=f=>{ask=f};export const confirmAsync=m=>ask(m);
export {Buffer};
