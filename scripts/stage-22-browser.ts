// One job from the landlord's post to the vendor's "the payment arrived": a new vendor, private offers, the address after acceptance, photos after the work.
// Needs the preview on a disposable PostgreSQL database with sample:demo, then DATABASE_URL=... WIDTH=1280 npx tsx scripts/stage-22-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import {launchOptions,testSignIn} from './browser-sign-in';
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-22'),width=Number(process.env.WIDTH||1280);await mkdir(out,{recursive:true});
const browser=await chromium.launch(launchOptions),problems:string[]=[];let n=0;const title=`Clean after the tenant leaves ${width}`,photo=resolve('scripts/demo-photos/vista-mutiara.jpg');
const shot=async(page:Page,name:string)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: wider than the screen`);await page.screenshot({path:join(out,`${width}-${++n}-${name}.png`),fullPage:true})};
async function open(name:string,role:RegExp){
 const page=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>problems.push(e.message));page.on('response',r=>{if(r.status()>=500)problems.push(`${r.status()} ${r.url()}`)});await testSignIn(page,origin,name);
 const nav=page.getByRole('navigation',{name:'Workspace navigation'}),pick=page.getByRole('button',{name:role}).first(),setup=page.getByRole('button',{name:/Continue to/});await pick.or(nav).first().waitFor();if(await pick.isVisible())await pick.click();await setup.or(nav).first().waitFor();if(await setup.isVisible())await setup.click();await nav.waitFor();return {page,tab:(t:string)=>nav.getByRole('button',{name:t,exact:true}).click(),card:page.getByRole('article',{name:title}),nav};
}
try{
 const [L,V]=await Promise.all([open('Farid',/I’m a landlord/),open('Seri Bersih',/I’m a vendor/)]);
 await L.tab('Services');await L.page.getByText('Kilau Services').waitFor();await shot(L.page,'compare-offers');await L.page.getByRole('button',{name:'Post a job'}).click();await L.page.getByRole('button',{name:'Move-out'}).click();
 await L.page.getByLabel('Property').selectOption({label:'Vista Mutiara 8-2'});await L.page.getByLabel('Needed by').fill(new Date(Date.now()+20*864e5).toISOString().slice(0,10));await L.page.getByLabel('Short name').fill(title);await L.page.getByLabel('What is the work?').fill('Three bedrooms, two bathrooms and the kitchen.');await L.page.getByLabel(/^Photos, up to 3/).setInputFiles(photo);await shot(L.page,'post-job');
 await L.page.getByRole('button',{name:'Post the job'}).click();await L.card.getByText('No offers yet.').waitFor();
 await V.tab('My work');await V.tab('Find work');await V.card.waitFor();assert.ok(!/8-2/.test(await V.card.innerText()),'no unit number before an offer is accepted');await shot(V.page,'find-work');
 await V.card.getByRole('button',{name:'Send an offer'}).click();await V.card.getByLabel('Your price (RM)').fill('450');await V.card.getByLabel('You can start on').fill(new Date(Date.now()+5*864e5).toISOString().slice(0,10));await V.card.getByRole('button',{name:'Send',exact:true}).click();await V.card.waitFor({state:'detached'});
 await L.tab('Overview');await L.tab('Services');await L.card.getByRole('button',{name:'Accept'}).click();await L.card.getByText('Work agreed').waitFor();
 await V.tab('My work');await V.card.getByText(/Vista Mutiara 8-2/).waitFor();await shot(V.page,'got-the-job');await V.card.getByRole('button',{name:'The work is finished'}).click();await V.card.getByLabel(/Photos of the finished work/).setInputFiles(photo);await V.card.getByRole('button',{name:'Send',exact:true}).click();await V.card.getByText('Owner is checking').waitFor();
 await L.tab('Overview');await L.tab('Services');await L.card.getByText('After the work').waitFor();await shot(L.page,'check-work');await L.card.getByRole('button',{name:'Good, I’d use them again'}).click();await L.card.getByRole('button',{name:'I have paid'}).click();await L.card.getByRole('button',{name:'Save'}).click();await L.card.getByText('Paid, not confirmed').waitFor();
 await V.tab('Find work');await V.tab('My work');await V.card.getByRole('button',{name:'The payment arrived'}).click();await V.card.getByText('Finished',{exact:true}).waitFor();await V.tab('My business');await V.page.getByLabel('Business name').waitFor();await shot(V.page,'my-business');
 await L.tab('Repairs');const ask=L.page.getByRole('button',{name:'Ask vendors for a price'}).first();await ask.click();assert.ok((await L.page.getByLabel('Short name').inputValue()).length>3,'the repair fills in the job');
 assert.deepEqual(problems,[]);console.log(`Stage 22 screens passed at ${width}px with ${n} screenshots.`);
}catch(e){console.error(e,problems);await Promise.all(browser.contexts().map((c,i)=>c.pages()[0]?.screenshot({path:join(process.env.FAILURE_DIR||out,`fail-${width}-${i}.png`)}).catch(()=>{})));process.exitCode=1}finally{await browser.close()}
