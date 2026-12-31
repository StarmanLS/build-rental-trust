// The Rental Passport from request and preview to a stopped share, through the visible screens. Needs the preview on a disposable PostgreSQL
// database with the demo account: DATABASE_URL=... npm run sample:demo, DATABASE_URL=... npm run dev, then DATABASE_URL=... WIDTH=1280 npx tsx scripts/stage-10-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import {openPostgres} from '../server/db';
import {malaysiaToday} from '../server/dates';
import {RentalService} from '../server/domain';
import {addMonths} from '../server/money-rules';
import {launchOptions,openLandlord,testSignIn} from './browser-sign-in';
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL to the disposable database the preview is using.');
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-10');await mkdir(out,{recursive:true});
const width=Number(process.env.WIDTH||1280),tail=String(Date.now()).slice(-5),today=malaysiaToday(),label=`Residensi Far East ${width} ${tail}`;
const db=await openPostgres(process.env.DATABASE_URL),svc=new RentalService(db.pg,origin),who=async(email:string)=>(await db.pg.query('SELECT id,email FROM auth_user WHERE email=$1',[email])).rows[0];
const aina=await who('manager@example.invalid'),daniel={...await who('tenant@example.invalid'),emailVerified:true};
const browser=await chromium.launch(launchOptions),people:Record<string,Page>={},problems:string[]=[];
let n=0,seed=Number(tail);const shot=async(page:Page,name:string)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: page is wider than the screen`);await page.waitForTimeout(500);await page.waitForFunction(()=>[...document.images].filter(i=>i.offsetParent).every(i=>{i.loading='eager';return i.complete&&i.naturalWidth>0}));await page.screenshot({path:join(out,`${width}-${String(++n).padStart(2,'0')}-${name}.png`),fullPage:true})};
async function open(name:string,landlord:boolean){
 const page=people[name]=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(15000);page.on('dialog',d=>d.accept());page.on('pageerror',e=>problems.push(e.message));page.on('response',r=>{if(r.status()>=500||r.status()===429)problems.push(`${r.status()} ${r.url()}`)});
 await testSignIn(page,origin,name);if(landlord)await openLandlord(page);else{const setup=page.getByRole('heading',{name:'What should we call you?'}),inside=page.getByRole('navigation',{name:'Workspace navigation'});await page.getByRole('button',{name:/I’m a tenant/}).first().click();await setup.or(inside).first().waitFor();if(await setup.isVisible())await page.getByRole('button',{name:/Continue to/}).click();await inside.waitFor()}return page;
}
const click=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
const tab=async(page:Page,name:string)=>page.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name,exact:true}).click();
try{
 const start=addMonths(today,1),p=await svc.createProperty(aina.id,{label,address:`${width} Jalan Ampang, Kuala Lumpur`,kind:'Apartment',role:'owner'}),t=await svc.createTenancy(aina.id,{propertyId:p.id,startDate:start,endDate:addMonths(start,12),rent:900});await svc.invite(aina.id,t.id,{email:daniel.email});
 const [L,T]=await Promise.all([open('Aina',true),open('Daniel',false)]);
 // The landlord asks. The tenant chooses what to show, and the preview follows each choice.
 await tab(L,'Tenancies');const row=L.locator('.received-passports article').filter({hasText:label});await row.getByRole('button',{name:'Ask for Passport'}).click();await row.getByText(/Not shared\. Asked on/).waitFor();await shot(L,'landlord-asks');
 await tab(T,'Overview');await T.reload();await T.getByRole('button',{name:/Answer a Passport request/}).first().click();await T.getByText('My record').waitFor();const ask=T.locator('.record-next').filter({hasText:label});await shot(T,'my-record');await ask.getByRole('button',{name:'Choose what to show'}).click();
 const preview=T.locator('.passport-share .passport');await preview.getByText('Daniel').first().waitFor();await T.getByLabel(/^Reviews/).uncheck();await preview.getByText('Not shared').waitFor();await shot(T,'choose-and-preview');const expected=(await preview.innerText()).replace(/opened .*/,'');
 await click(T,'Share');await T.getByText('Shared.',{exact:true}).waitFor();await click(T,'Done');
 // The landlord accepts the condition first, and then sees exactly the preview.
 await tab(L,'Overview');await tab(L,'Tenancies');await L.locator('.received-passports article').filter({hasText:label}).getByRole('button',{name:'Open Passport'}).click();const enter=L.getByRole('button',{name:'Open the Passport'});await enter.waitFor();assert.ok(await enter.isDisabled());assert.equal(await L.locator('.passport').count(),0);await shot(L,'before-opening');await L.getByLabel('I will use this only for this rental decision.').check();await enter.click();await L.locator('.passport').waitFor();
 assert.equal((await L.locator('.passport').innerText()).replace(/opened .*/,''),expected);await shot(L,'landlord-reads');
 // The tenant sees who opened it, and stops it while the landlord is still reading.
 await tab(T,'Overview');await tab(T,'Passport');const card=T.locator('.tenancy-card').filter({hasText:label});await card.getByText('Opened 1 time').waitFor();await card.getByText('Aina').first().waitFor();await shot(T,'who-can-read-it');await card.getByRole('button',{name:'Stop sharing'}).click();await T.getByText('Stopped. They cannot open it any more.').waitFor();
 await L.getByText('This Passport is no longer shared.').waitFor({timeout:20000});await click(L,'Go to my workspace');
 // A private link: opened signed out, it survives sign-in. A second account cannot use it.
 await click(T,/Share my Passport/);await T.getByLabel('Who is it for?').fill('Unrelated User');await T.getByLabel('Why are you sharing it?').fill('Choosing a tenant');await T.locator('.passport-share .passport').waitFor();await click(T,'Share');await T.getByText('Your private link is ready.').waitFor();const link=await T.getByRole('textbox',{name:'Private link'}).inputValue();const code=await T.locator('.passport-qr').boundingBox();assert.ok(code&&code.width>=200&&code.height>=200,'the QR code is large enough to scan');await T.getByRole('textbox',{name:'Private link'}).evaluate((e:HTMLInputElement)=>{e.value='http://localhost:5199/passport?share=…'});await shot(T,'private-link-and-code');
 const guest=people.Guest=await (await browser.newContext({viewport:{width,height:900}})).newPage();guest.setDefaultTimeout(15000);const asked:string[]=[];guest.on('request',r=>asked.push(r.url()+' '+JSON.stringify(r.headers())));await guest.goto(link);await guest.getByText('Sign in to open the Rental Passport that was shared with you.').waitFor();assert.equal(new URL(guest.url()).pathname+new URL(guest.url()).hash,'/');assert.ok(!asked.join().includes(new URL(link).hash.slice(1)));
 await testSignIn(guest,origin,'Unrelated User');await guest.getByLabel('I will use this only for this rental decision.').check();await guest.getByRole('button',{name:'Open the Passport'}).click();await guest.locator('.passport').waitFor();await shot(guest,'opened-from-link');
 await L.goto(link);await L.getByText('This Passport cannot be opened.').waitFor();
 // A full copy of the tenant's own data.
 await tab(T,'Overview');await tab(T,'Passport');const [file]=await Promise.all([T.waitForEvent('download'),T.getByRole('link',{name:'Download my data'}).click()]);assert.equal(file.suggestedFilename(),'my-rental-trust-data.html');const path=join(process.env.FAILURE_DIR||out,`data-${width}.html`);await file.saveAs(path);assert.match(await readFile(path,'utf8'),/My Rental Trust data/);
 // The demo account: one share, already opened by the agency.
 const mei=await open('Mei',false);await tab(mei,'Passport');await mei.getByText('Bright Homes').first().waitFor();await shot(mei,'demo-passport');
 assert.deepEqual(problems,[]);console.log(`Stage 10 screens passed at ${width}px with ${n} screenshots.`);
}catch(e){for(const [name,page] of Object.entries(people))await page.screenshot({path:join(process.env.FAILURE_DIR||out,`failure-${width}-${name}.png`),fullPage:true}).catch(()=>{});await writeFile(join(process.env.FAILURE_DIR||out,`failure-${width}.txt`),String(e)+'\n'+problems.join('\n'));console.error(problems);throw e}
finally{await browser.close();await db.pg.close()}
