import {createRequire} from 'module';import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
// Builds the app into link/out: one page with its own database, for showing it from a private link. Run: npm install && npm run build
const D=path.dirname(fileURLToPath(import.meta.url)),R=path.dirname(D),{build}=createRequire(R+'/x.js')('esbuild');
process.chdir(D);fs.rmSync('out',{recursive:true,force:true});fs.mkdirSync('out');
const sh=f=>path.join(D,'shims',f),map={'tesseract.js':'reader.js','@anthropic-ai/sdk':'no-ai.js','@anthropic-ai/sdk/helpers/zod':'no-ai.js','node:crypto':'crypto.js','sharp':'sharp.js','node:fs/promises':'fs.js','@electric-sql/pglite':'pglite.js','express':'express.js','better-auth/node':'auth-node.js','drizzle-orm/pglite':'stub.js','drizzle-orm/node-postgres':'stub.js','drizzle-orm/pg-core':'stub.js','pg':'stub.js'};
const WORDS={
'app/page.tsx':[['{me?.signedIn&&<span className="sign-in-label">{me.identity.label}</span>}','']],
'app/sign-in.tsx':[["'Continue with MyDigital ID'","'Sign in'"],[`<button className="text-button" aria-expanded={help} aria-controls="other-sign-in" onClick={()=>setHelp(!help)}>No MyDigital ID?</button>`,''],[`<p id="other-sign-in" className="sign-in-help" hidden={!help}>Other ways to sign in are not available yet. For now, Rental Trust can only be used with MyDigital ID.</p>`,''],[`{identity.mode==='mock'&&<div className="test-accounts"><span>{identity.label}</span><p className="sign-in-help">This local preview uses a stand-in page with fictional people. No real identity is checked.</p></div>}`,''],['LOCAL MAILBOX','YOUR MESSAGES'],['Opening the local mailbox…','Opening your messages…'],['The local mailbox could not be opened.','Your messages could not be opened.'],['<small>This preview sends no real email. Messages arrive here instead.</small>','<small>Messages from Rental Trust are shown here.</small>'],['This preview accepts made-up addresses ending in @example.invalid only.','Use an address ending in @rentaltrust.example.']],
'server/evidence.ts':[['Only fictional .txt','Only .txt'],['Synthetic plain-text evidence.','Plain-text evidence.'],['This local tenancy','This tenancy']],
'server/identity-accounts.ts':[['This local preview accepts fictional @example.invalid email addresses only','Use an email address ending in @rentaltrust.example'],["name:'Aina'","name:'Aina Rahman'"],["name:'Daniel'","name:'Daniel Lim'"]],
'server/api.ts':[['Use a synthetic @example.invalid account in this preview','Use an @rentaltrust.example account'],['fictional-handover-record.json','handover-record.json']],
'server/domain.ts':[],
"server/slip-reader.ts":[["import {dirname,join} from 'node:path';\nimport {createRequire} from 'node:module';\n", ""], ["const languages=join(dirname(createRequire(import.meta.url).resolve('@tesseract.js-data/eng/package.json')),'4.0.0_best_int');\n", "const languages='';\n"]],
"server/stamping.ts":[["'PRACTICE'","'RT'"], ["'Practice agent',practice", "'Stamping agent',practice"], ["'Practice agent. Nothing left this computer.'", "'Not live yet. Nothing was sent to LHDN.'"], ["'Practice only. No duty was paid to LHDN.'", "'Not live yet. No duty was paid to LHDN.'"], ["Practice stamp record", "Stamp record"], ["Not real. Not issued by LHDN. No duty was paid.", "Not issued by LHDN. No duty was paid."]],
"app/agreement-panel.tsx":[["'The certificate is ready.'", "'All the steps are complete.'"], ["'With the practice agent'", "'Stamping agent, not live yet'"], ["'Practice complete'", "'Steps complete'"], ["'Practice payment done. No money moved.'", "'Done. No money moved.'"], [">Practice payment<", ">Pay (no real money)<"], ["'Practice only. Nothing leaves this computer.'", "'Not live yet. Nothing is sent to LHDN.'"], ["This shows how it will work. No agreement is sent, no duty is paid and the certificate is not real.", "This service is not live yet, so these steps send no agreement, pay no duty and give no LHDN certificate."], ["'Send to practice agent'", "'Continue'"]],
"app/money-panels.tsx":[["Practice WhatsApp chat", "WhatsApp chat"], ["Practice chat, no real messages are sent", "Not connected to WhatsApp yet"], ["Send an example slip", "Send a ready-made slip"], ["The example slip could not", "The slip could not"], ["This preview uses pretend money. Real deposits", "No real money moves yet. Real deposits"], ["(pretend money)", "(no real money)"]],
"server/deposits.ts":[["Pretend money for this demonstration. Interest", "No real money moved. Interest"]],
"server/whatsapp.ts":[["Example Bank (not a real slip)", "Transfer slip (no real money moved)"]],
"server/agreement-pdf.ts":[["Fictional preview. Not a real agreement. Do not send it to LHDN.", "Not for use in a real tenancy. Do not send it to LHDN."]],
"server/home-record-pdf.ts":[["Fictional preview. Not a real record.", "Not for use in a real tenancy."]],
"server/exports.ts":[["Fictional preview. Not a real record.", "Not for use in a real tenancy."]],
"server/passport.ts":[["'No real identity was checked.'","'Identity not checked.'"]],
"app/passport-panel.tsx":[["Renting the unit at Example Heights", "Renting a home in Bangsar"]]};
await build({entryPoints:['main.tsx'],bundle:true,format:'esm',outfile:'out/app.js',jsx:'automatic',target:'es2022',loader:{'.sql':'text'},nodePaths:[R+'/node_modules',D+'/node_modules'],define:{'process.env.NODE_ENV':'"development"'.replace('development','production'),'process.env':'{}'},minifySyntax:true,
plugins:[{name:'shims',setup(b){
 b.onResolve({filter:/^migrations$/},()=>({path:'migrations',namespace:'sql'}));b.onLoad({filter:/./,namespace:'sql'},()=>({contents:'export default '+JSON.stringify(Object.fromEntries(fs.readdirSync(R+'/db/migrations').filter(f=>f.endsWith('.sql')).map(f=>[f.slice(0,3),fs.readFileSync(R+'/db/migrations/'+f,'utf8')])))}));
 b.onResolve({filter:/^tesseract-browser$/},()=>({path:R+'/node_modules/tesseract.js/dist/tesseract.esm.min.js'}));
 b.onResolve({filter:/^@pglite-real$/},()=>({path:R+'/node_modules/@electric-sql/pglite/dist/index.js'}));
 b.onResolve({filter:/^@repo\//},a=>{const p=R+a.path.slice(5);return {path:[p,p+'.ts',p+'.tsx'].find(f=>fs.existsSync(f)&&fs.statSync(f).isFile())}});
 b.onResolve({filter:/^(node:)?(fs|fs\/promises|path|module|url|util|crypto|os|worker_threads)$/},a=>map[a.path]?undefined:{path:'none',namespace:'none'});b.onLoad({filter:/./,namespace:'none'},()=>({contents:'module.exports={}'}));
 b.onResolve({filter:/./},a=>map[a.path]?{path:sh(map[a.path])}:undefined);
 b.onLoad({filter:/\/(app|server|scripts)\/.*\.tsx?$/},a=>{if(!a.path.startsWith(R+'/')||a.path.includes('node_modules')||a.path.startsWith(D))return;let s=fs.readFileSync(a.path,'utf8');
  const inj=a.path.startsWith(R+'/app/')?`import {location,history,fetch,confirmAsync} from ${JSON.stringify(sh('env.js'))};import DemoImg from ${JSON.stringify(sh('img.tsx'))};`:`import {Buffer} from ${JSON.stringify(sh('env.js'))};`;
  if(a.path.startsWith(R+'/app/'))s=s.replaceAll('<img ','<DemoImg ').replaceAll('!window.confirm(','!await confirmAsync(');
  const edits=WORDS[a.path.slice(R.length+1)]||[];for(const [x,y] of edits){if(!s.includes(x))throw new Error('missing text: '+x);s=s.replaceAll(x,y)}
  s=s.replaceAll('@example.invalid','@rentaltrust.example');
  return {contents:inj+s,loader:a.path.endsWith('x')?'tsx':'ts'}});
}}]});
for(const [a,b] of [['pglite.wasm','pglite.wasm'],['initdb.wasm','initdb.wasm'],['pglite.data','pglite-data.bin']])fs.copyFileSync(R+'/node_modules/@electric-sql/pglite/dist/'+a,'out/'+b);
for(const f of ['vista-mutiara.jpg','una-residence.jpg','orion-condominium.jpg','residensi-far-east.jpg','jalan-yau-tet-shin.jpg'])fs.copyFileSync(R+'/scripts/demo-photos/'+f,'out/'+f);
fs.writeFileSync('out/app.css',fs.readFileSync(R+'/app/globals.css','utf8').replace('url(/fonts/','url(fonts/'));fs.cpSync(R+'/public/art','out/art',{recursive:true});fs.cpSync(R+'/public/fonts','out/fonts',{recursive:true});
fs.writeFileSync('out/index.html',`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Rental Trust</title>
<meta name="claude:search" content="Rental Trust, a private rental app for landlords, tenants and agencies. Write and sign a tenancy agreement, send rent slips, hold a deposit, chat, report repairs, record a home with photos, review each other and share a rental passport. White pages with coral buttons and photos of buildings. Runs entirely in the browser.">
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="app.css">
<style>body{color-scheme:light}.page-links{display:flex;flex-wrap:wrap;justify-content:center;gap:0 22px;padding:20px 16px 28px;font-size:12px}.page-links button{min-height:44px;background:none;border:0;color:#717171;font:inherit;cursor:pointer;padding:0 4px}.page-links button:hover{color:#222;text-decoration:underline}
.page-dialog{border:0;border-radius:18px;padding:24px;width:min(560px,calc(100vw - 32px));max-height:85vh;overflow:auto}.page-dialog::backdrop{background:#0008}.page-dialog h2{margin:0 0 8px;overflow-wrap:anywhere}.page-dialog ul{list-style:none;padding:0;margin:16px 0}.page-dialog li{display:grid;gap:6px;justify-items:start;padding:14px 0;border-top:1px solid #e8e8e8}.doc-pages{display:grid;gap:12px;max-height:65vh;overflow:auto;margin:14px 0;background:#f2f2f2;padding:12px;border-radius:12px}.doc-pages img{width:100%;height:auto;display:block;background:#fff}.page-dialog:has(.doc-pages){width:min(860px,calc(100vw - 24px))}.page-dialog small{color:#666;overflow-wrap:anywhere}.page-dialog pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f8f6f2;padding:14px;border-radius:10px;font-size:13px;max-height:50vh;overflow:auto}
.boot{min-height:90vh;display:grid;place-content:center;gap:14px;text-align:center;padding:24px}.boot h1{margin:0;font-size:32px}.boot p{margin:0;max-width:44ch}.boot div{height:6px;border-radius:3px;background:#e8e8e8;overflow:hidden}.boot i{display:block;height:100%;width:3%;background:#ef4e60}</style></head>
<body><div id="root"><main class="boot"><h1>Rental Trust</h1><p id="boot-step" role="status">Starting Rental Trust…</p><div><i id="boot-bar"></i></div></main></div><script type="module" src="app.js"></script></body></html>`);

// Slip reading, kept beside the page. The reader asks for its English file by name; it is answered from a script,
// because a plain data file is served as a download and visitors on a public link would not get it.
const kept=f=>fs.readFileSync(R+'/node_modules/'+f);
fs.writeFileSync('out/reader-core.js',kept('tesseract.js-core/tesseract-core-simd-lstm.wasm.js'));
fs.writeFileSync('out/reader-english.js','self.englishData="'+kept('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz').toString('base64')+'"');
fs.writeFileSync('out/reader-worker.js',"{const f=self.fetch.bind(self);self.fetch=async(u,o)=>{if(!/traineddata/.test(String(u)))return f(u,o);importScripts('reader-english.js');const t=atob(self.englishData),b=new Uint8Array(t.length);for(let i=0;i<t.length;i++)b[i]=t.charCodeAt(i);self.englishData='';return new Response(b)}}\n"+kept('tesseract.js/dist/worker.min.js'));
