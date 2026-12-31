// Repairs from report to confirmed fix, through the visible screens. Needs the preview on a disposable PostgreSQL
// database with the demo account: DATABASE_URL=... npm run sample:demo, DATABASE_URL=... npm run dev, then DATABASE_URL=... WIDTH=1280 npx tsx scripts/stage-9-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import {openPostgres} from '../server/db';
import {malaysiaToday} from '../server/dates';
import {RentalService} from '../server/domain';
import {addMonths} from '../server/money-rules';
import {roomPhoto} from './example-room';
import {launchOptions,openLandlord,testSignIn} from './browser-sign-in';
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL to the disposable database the preview is using.');
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-9');await mkdir(out,{recursive:true});
const width=Number(process.env.WIDTH||1280),tail=String(Date.now()).slice(-5),today=malaysiaToday(),label=`Residensi Far East ${width} ${tail}`;
const db=await openPostgres(process.env.DATABASE_URL),svc=new RentalService(db.pg,origin),who=async(email:string)=>(await db.pg.query('SELECT id,email FROM auth_user WHERE email=$1',[email])).rows[0];
const aina=await who('manager@example.invalid'),daniel={...await who('tenant@example.invalid'),emailVerified:true};
const browser=await chromium.launch(launchOptions),people:Record<string,Page>={},problems:string[]=[];
let n=0,seed=Number(tail);const shot=async(page:Page,name:string)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: page is wider than the screen`);await page.waitForTimeout(500);await page.waitForFunction(()=>[...document.images].filter(i=>i.offsetParent).every(i=>{i.loading='eager';return i.complete&&i.naturalWidth>0}));await page.screenshot({path:join(out,`${width}-${String(++n).padStart(2,'0')}-${name}.png`),fullPage:true})};
async function open(name:string,landlord:boolean){
 const page=people[name]=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(15000);page.on('dialog',d=>d.accept());page.on('pageerror',e=>problems.push(e.message));page.on('response',r=>{if(r.status()>=500||r.status()===429)problems.push(`${r.status()} ${r.url()}`)});
 await testSignIn(page,origin,name);if(landlord)await openLandlord(page);else{const setup=page.getByRole('heading',{name:'What should we call you?'}),inside=page.getByRole('navigation',{name:'Workspace navigation'});await page.getByRole('button',{name:/I’m a tenant/}).first().click();await setup.or(inside).first().waitFor();if(await setup.isVisible())await page.getByRole('button',{name:/Continue to/}).click();await inside.waitFor()}return page;
}
const go=async(page:Page,home=label)=>{const nav=page.getByRole('navigation',{name:'Workspace navigation'});await nav.getByRole('button',{name:/Overview/}).click();await nav.getByRole('button',{name:'Repairs',exact:true}).click();await page.locator('.tenancy-pick select').selectOption({label:home})};
const click=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
try{
 const start=addMonths(today,-3),p=await svc.createProperty(aina.id,{label,address:`${width} Jalan Ampang, Kuala Lumpur`,kind:'Apartment',role:'owner'}),t=await svc.createTenancy(aina.id,{propertyId:p.id,startDate:start,endDate:addMonths(start,12),rent:900}),v=await svc.invite(aina.id,t.id,{email:daniel.email});await svc.respond(daniel,v.id,{token:new URL(v.link).hash.slice(1),decision:'accept'});
 const [L,T]=await Promise.all([open('Aina',true),open('Daniel',false)]),picture=async(damage:boolean)=>({name:'photo.png',mimeType:'image/png',buffer:await roomPhoto('sink',++seed,damage,'png')});
 // The tenant reports a leak with a photo.
 await go(L);await L.getByText('Nothing is waiting to be fixed.').waitFor();assert.equal(await L.getByRole('button',{name:'Report a repair'}).count(),0);
 await go(T);await click(T,'Report a repair');await T.getByRole('button',{name:'Water or pipes'}).click();await T.getByText('Close the tap or the valve under the sink.').waitFor();await T.getByLabel('Room or area').fill('Kitchen');await T.getByLabel('What needs repair').fill('Sink pipe');await T.getByLabel('What is wrong, and since when?').fill('Water drips under the sink since Monday.');await T.getByLabel(/Needs attention soon/).check();await T.getByLabel('Photos, up to 3').setInputFiles(await picture(true));await shot(T,'report');await click(T,'Send report');await T.getByText('Sent. Your landlord can see it now.').waitFor();await T.getByText('Waiting for the landlord').waitFor();
 // The landlord plans a visit, the tenant asks for another time, then agrees.
 const plan=async(date:string)=>{await L.getByLabel('Visit date').fill(date);await L.getByLabel('Price in RM, if you know it').fill('180')};
 await L.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:/Overview/}).click();await L.reload();await L.getByRole('button',{name:/Answer a repair report/}).first().waitFor();await go(L);await click(L,'Plan the repair');await plan(today);await shot(L,'plan-the-visit');await click(L,'Send');await L.getByText('Sent. The tenant can now agree to the visit.').waitFor();
 await go(T);await T.getByText('Suggested plan').waitFor();await shot(T,'check-the-plan');await click(T,'Ask for another plan');await T.getByLabel('What would you like instead?').fill('Can it be in the evening?');await click(T,'Send');await T.getByText('Sent. The landlord can suggest another plan.').waitFor();
 await go(L);await L.getByText('Can it be in the evening?').first().waitFor();await click(L,'Plan the repair');await plan(today);await L.getByLabel('Time').selectOption('evening');await click(L,'Send');await L.getByText('Sent. The tenant can now agree to the visit.').waitFor();
 await go(T);await click(T,'Agree to this plan');await T.getByText('Agreed. The landlord can see it.').waitFor();
 // The work is finished with a photo, and only the tenant can say it works.
 await go(L);await click(L,'It is finished');await L.getByLabel('What was done? (optional)').fill('New pipe fitted.');await L.getByLabel('Photos (optional)').setInputFiles(await picture(false));await click(L,'Send');await L.getByText('Saved. The tenant now checks that it works.').waitFor();assert.equal(await L.getByRole('button',{name:'Yes, it is fixed'}).count(),0);
 await go(T);await T.getByText('Is it fixed?').waitFor();await T.getByText('All steps').click();await shot(T,'finished-and-history');await click(T,'Yes, it is fixed');await T.getByText('Good. The repair is finished.').waitFor();await T.getByRole('button',{name:'Show 1 finished repair'}).waitFor();
 // The demo account: a plan waits for the tenant.
 const mei=await open('Mei',false);await mei.getByRole('button',{name:/Check the repair plan/}).first().click();await mei.getByRole('button',{name:'Agree to this plan'}).waitFor();await shot(mei,'demo-repairs');
 assert.deepEqual(problems,[]);console.log(`Stage 9 screens passed at ${width}px with ${n} screenshots.`);
}catch(e){for(const [name,page] of Object.entries(people))await page.screenshot({path:join(process.env.FAILURE_DIR||out,`failure-${width}-${name}.png`),fullPage:true}).catch(()=>{});await writeFile(join(process.env.FAILURE_DIR||out,`failure-${width}.txt`),String(e)+'\n'+problems.join('\n'));console.error(problems);throw e}
finally{await browser.close();await db.pg.close()}
