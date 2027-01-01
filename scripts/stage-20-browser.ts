// A shop tenancy through the visible screens: the two people's lists before the first day, the key dates, and the Services page that is not open yet.
// Needs the preview on a disposable PostgreSQL database with sample:demo, then DATABASE_URL=... WIDTH=1280 npx tsx scripts/stage-20-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import {launchOptions,testSignIn} from './browser-sign-in';
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-20'),width=Number(process.env.WIDTH||1280);await mkdir(out,{recursive:true});
const browser=await chromium.launch(launchOptions),problems:string[]=[];let n=0;
const shot=async(page:Page,name:string)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: wider than the screen`);await page.screenshot({path:join(out,`${width}-${++n}-${name}.png`),fullPage:true})};
async function open(name:string,role:RegExp){
 const page=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>problems.push(e.message));page.on('response',r=>{if(r.status()>=500)problems.push(`${r.status()} ${r.url()}`)});await testSignIn(page,origin,name);
 const nav=page.getByRole('navigation',{name:'Workspace navigation'}),pick=page.getByRole('button',{name:role}).first(),setup=page.getByRole('button',{name:/Continue to/});await pick.or(nav).first().waitFor();if(await pick.isVisible())await pick.click();await setup.or(nav).first().waitFor();if(await setup.isVisible())await setup.click();await nav.waitFor();return {page,nav};
}
const shop=async(page:Page)=>{const s=page.locator('.tenancy-pick select').first();await s.waitFor();await s.selectOption({label:'Jalan Yau Tet Shin 18'})};
// Each width uses its own step, so both can run at the same time.
const step=width===390?/Put the water/:/Put the electricity/;
try{
 const [L,T]=await Promise.all([open('Farid',/I’m a landlord/),open('Mei',/I’m a tenant/)]);
 await T.nav.getByRole('button',{name:'Handover',exact:true}).click();await shop(T.page);await T.page.getByText('Get the business and signboard licence').waitFor();
 assert.ok(await T.page.getByLabel(/Share the building papers/).isDisabled(),'the tenant cannot tick the landlord’s step');
 await T.page.getByLabel(step).click();await T.page.getByText('Marked as done.').waitFor();await shot(T.page,'tenant-list');
 await L.nav.getByRole('button',{name:'Handover',exact:true}).click();await shop(L.page);const row=L.page.locator('.move-list li').filter({hasText:step});await row.getByText(/Tenant · done/).waitFor();assert.ok(await row.getByRole('checkbox').isDisabled());await shot(L.page,'landlord-list');
 await L.nav.getByRole('button',{name:'Agreements',exact:true}).click();const dates=L.page.locator('.date-list');for(const t of ['Tenancy starts','The tenant can end early from here, with notice','Last day, premises put back as they were'])await dates.getByText(t).waitFor();assert.equal(await dates.getByText('Fit-out can start, no rent yet').count(),0);await L.page.getByRole('button',{name:/Show 1 past date/}).click();await dates.getByText('Fit-out can start, no rent yet').waitFor();await shot(L.page,'key-dates');
 await L.nav.getByRole('button',{name:/Services/}).click();await L.page.getByRole('heading',{name:'Find someone for the job'}).waitFor();assert.equal(await L.page.locator('main').getByText('Upcoming',{exact:true}).count(),1);assert.equal(await L.page.locator('main button').count(),0,'nothing on the Services page can be pressed');await shot(L.page,'services');
 assert.equal(await T.nav.getByRole('button',{name:/Services/}).count(),0);assert.deepEqual(problems,[]);console.log(`Stage 20 screens passed at ${width}px with ${n} screenshots.`);
}catch(e){console.error(e,problems);process.exitCode=1}finally{await browser.close()}
