// A letter of offer from the landlord's draft to the tenant's signature, the earnest deposit from both sides, and the rent page with yearly rents and a service charge.
// Needs the preview on a disposable PostgreSQL database with sample:demo, then DATABASE_URL=... WIDTH=1280 npx tsx scripts/stage-21-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import {launchOptions,testSignIn} from './browser-sign-in';
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-21'),width=Number(process.env.WIDTH||1280);await mkdir(out,{recursive:true});
const browser=await chromium.launch(launchOptions),problems:string[]=[];let n=0;const label=`Jalan Dato Tahwil Azar ${width}`;
const shot=async(page:Page,name:string)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: wider than the screen`);await page.screenshot({path:join(out,`${width}-${++n}-${name}.png`),fullPage:true})};
async function open(name:string,role:RegExp){
 const page=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>problems.push(e.message));page.on('response',r=>{if(r.status()>=500)problems.push(`${r.status()} ${r.url()}`)});await testSignIn(page,origin,name);return {page,nav:await enter(page,role)};
}
async function enter(page:Page,role:RegExp){const nav=page.getByRole('navigation',{name:'Workspace navigation'}),pick=page.getByRole('button',{name:role}).first(),setup=page.getByRole('button',{name:/Continue to/});await pick.or(nav).first().waitFor();if(await pick.isVisible())await pick.click();await setup.or(nav).first().waitFor();if(await setup.isVisible())await setup.click();await nav.waitFor();return nav}
const choose=async(page:Page,name:string)=>{const s=page.locator('.tenancy-pick select').first();await s.waitFor();await s.selectOption({label:name})};
const api=(page:Page,path:string,body:unknown)=>page.evaluate(async([path,body])=>{const r=await fetch('/api/v1'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error(await r.text());return r.json()},[path,body] as const);
try{
 const [L,T]=await Promise.all([open('Farid',/I’m a landlord/),open('Mei',/I’m a tenant/)]);
 const home=await api(L.page,'/properties',{label,address:'2 Jalan Dato Tahwil Azar, Ipoh',kind:'Shop lot',role:'owner'}),t=await api(L.page,'/tenancies',{propertyId:home.id,startDate:'2028-03-01',endDate:'2030-02-28',rent:2800});await L.page.reload();
 const nav=await enter(L.page,/I’m a landlord/);await nav.getByRole('button',{name:'Tenancies',exact:true}).click();const card=L.page.locator('.tenancy-card').filter({hasText:label});await card.getByRole('button',{name:'Write a letter of offer'}).click();
 await card.getByLabel('What business will the tenant run?').fill('Bakery with takeaway');await card.getByText('A new rent each year').click();await card.getByLabel('Year 2 (RM)').fill('3000');await card.getByLabel('Your full name').fill('Farid Rahman');await shot(L.page,'write-letter');
 await card.getByRole('button',{name:'Save letter'}).click();await card.getByText('Goes with the invitation').waitFor();await card.getByText(/RM 3,000\.00 each month from 1 March 2029/).waitFor();
 const i=await api(L.page,`/tenancies/${t.id}/invite`,{email:'demo-tenant@example.invalid'});await T.page.goto(i.link);await T.page.reload();await enter(T.page,/I’m a tenant/);const box=T.page.locator('.invite-banner');await box.getByRole('heading',{name:'Letter of offer'}).waitFor();await shot(T.page,'read-letter');
 await box.getByLabel('Your full name').fill('Mei Tan');await box.getByRole('button',{name:'Accept the offer'}).click();await box.waitFor({state:'detached'});
 const tnav=T.nav;await tnav.getByRole('button',{name:'Deposit',exact:true}).click();await choose(T.page,label);const earnest=(p:Page)=>p.locator('.direct-deposits .tenancy-card').filter({hasText:'Earnest deposit'});await earnest(T.page).getByRole('button',{name:'I have paid it'}).click();await earnest(T.page).getByRole('button',{name:'Save'}).click();await earnest(T.page).getByText('Paid, not confirmed').waitFor();
 await nav.getByRole('button',{name:'Deposit',exact:true}).click();await L.page.reload();await enter(L.page,/I’m a landlord/);await nav.getByRole('button',{name:'Deposit',exact:true}).click();await choose(L.page,label);await earnest(L.page).getByRole('button',{name:'It arrived'}).click();await earnest(L.page).getByText('With the landlord').waitFor();await shot(L.page,'earnest');
 await choose(L.page,'Jalan Yau Tet Shin 18');await L.page.getByText('Renovation deposit').waitFor();await shot(L.page,'renovation');
 await nav.getByRole('button',{name:'Agreements',exact:true}).click();await choose(L.page,label);await L.page.getByRole('button',{name:'Write the agreement'}).click();await L.page.getByRole('navigation',{name:'Agreement steps'}).getByRole('button',{name:'Money'}).click();await L.page.getByLabel('Year 2 (RM)').waitFor();assert.equal(await L.page.getByLabel('Year 2 (RM)').inputValue(),'3000','the agreement starts from the letter');
 await L.page.locator('.pick').filter({hasText:'The building’s monthly service charge'}).getByText('Tenant pays').click();await L.page.getByLabel(/Service charge collected with the rent/).fill('250');await shot(L.page,'money-step');
 await tnav.getByRole('button',{name:'Payments',exact:true}).click();await choose(T.page,'Jalan Yau Tet Shin 18');await T.page.getByText('Includes the earnest deposit of').waitFor();await T.page.getByRole('button',{name:/Show all 12 payments/}).click();await T.page.locator('.month-list').getByText('Service charge RM 750.00').first().waitFor();await shot(T.page,'payments');
 assert.deepEqual(problems,[]);console.log(`Stage 21 screens passed at ${width}px with ${n} screenshots.`);
}catch(e){console.error(e,problems);await Promise.all(browser.contexts().map((c,i)=>c.pages()[0]?.screenshot({path:join(process.env.FAILURE_DIR||out,`fail-${width}-${i}.png`)}).catch(()=>{})));process.exitCode=1}finally{await browser.close()}
