// The tenancy agreement, both signatures and both ways of stamping, through the visible screens. Needs the preview on a disposable PostgreSQL
// database with the demo account: DATABASE_URL=... npm run sample:demo, DATABASE_URL=... npm run dev, then DATABASE_URL=... WIDTH=1280 npx tsx scripts/stage-5-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import sharp from 'sharp';
import {openPostgres} from '../server/db';
import {malaysiaToday} from '../server/dates';
import {RentalService} from '../server/domain';
import {addDays,addMonths} from '../server/money-rules';
import {practiceCertificate} from '../server/stamping';
import {launchOptions,openLandlord,testSignIn} from './browser-sign-in';
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL to the disposable database the preview is using.');
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-5');await mkdir(out,{recursive:true});
const width=Number(process.env.WIDTH||1280),tail=String(Date.now()).slice(-5),today=malaysiaToday(),names=[`Rumah Setem ${width} ${tail}`,`Rumah Ejen ${width} ${tail}`];
const db=await openPostgres(process.env.DATABASE_URL),svc=new RentalService(db.pg,origin),who=async(email:string)=>(await db.pg.query('SELECT id,email FROM auth_user WHERE email=$1',[email])).rows[0];
const aina=await who('manager@example.invalid'),daniel={...await who('tenant@example.invalid'),emailVerified:true};
const browser=await chromium.launch(launchOptions),people:Record<string,Page>={},problems:string[]=[];
let n=0;const shot=async(page:Page,name:string)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: page is wider than the screen`);await page.screenshot({path:join(out,`${width}-${String(++n).padStart(2,'0')}-${name}.png`),fullPage:true})};
async function open(name:string,landlord:boolean){
 const page=people[name]=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>problems.push(e.message));page.on('response',r=>{if(r.status()>=500||r.status()===429)problems.push(`${r.status()} ${r.url()}`)});
 await testSignIn(page,origin,name);if(landlord)await openLandlord(page);else{const setup=page.getByRole('heading',{name:'What should we call you?'}),inside=page.getByRole('navigation',{name:'Workspace navigation'});await page.getByRole('button',{name:/I’m a tenant/}).first().click();await setup.or(inside).first().waitFor();if(await setup.isVisible())await page.getByRole('button',{name:/Continue to/}).click();await inside.waitFor()}return page;
}
const go=async(page:Page,label:string)=>{const nav=page.getByRole('navigation',{name:'Workspace navigation'});await nav.getByRole('button',{name:/Overview/}).click();await nav.getByRole('button',{name:'Agreements',exact:true}).click();await page.locator('.tenancy-pick select').selectOption({label})};
const click=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
const send=async(page:Page)=>{await page.locator('.writer-steps button').last().click();await click(page,'Send to both of us')};
const sign=async(page:Page,name:string)=>{await page.getByLabel('Your full name, as on your IC').fill(name);await page.getByLabel('I have read this version and agree to it.').check();await click(page,'Sign agreement')};
try{
 for(const [i,label] of names.entries()){const p=await svc.createProperty(aina.id,{label,address:`${width}${i} Jalan Contoh, Kuala Lumpur`,kind:'Apartment',role:'owner'}),start=addDays(today,7),t=await svc.createTenancy(aina.id,{propertyId:p.id,startDate:start,endDate:addDays(addMonths(start,24),-1),rent:1400}),v=await svc.invite(aina.id,t.id,{email:daniel.email});await svc.respond(daniel,v.id,{token:new URL(v.link).hash.slice(1),decision:'accept'})}
 const [L,T]=await Promise.all([open('Aina',true),open('Daniel',false)]);
 // Written by the landlord, changed once at the tenant's request, then signed by both.
 await go(L,names[0]);await click(L,'Write the agreement');await L.locator('.writer-steps button').nth(4).click();for(const _ of [1,2])await click(L,'Fewer: Most people living there');await L.locator('.writer-preview').getByText('Up to 2 people may live here.').waitFor();await shot(L,'landlord-writes');await send(L);await L.getByText('Version 1 sent.').waitFor();
 await go(T,names[0]);await T.getByText('RM 1,400.00 each month').waitFor();await click(T,'Ask for a change');await T.getByLabel('What should change?').fill('Please allow my cat to live here.');await T.locator('form').getByRole('button',{name:'Send',exact:true}).click();await T.getByText('Sent. The landlord can now write a new version.').waitFor();
 await go(L,names[0]);await L.getByText('Please allow my cat to live here.').waitFor();await click(L,/Change it|Write a new version/);await L.locator('.writer-steps button').nth(4).click();await L.locator('.pick').filter({hasText:'Pets'}).getByText('Allowed',{exact:true}).click();await send(L);await L.getByText('Version 2 sent.').waitFor();await sign(L,'Aina Binti Contoh');await L.getByText('Waiting for the other person.').waitFor();
 await go(T,names[0]);await T.getByText('Pets: allowed').waitFor();await T.getByLabel('Your full name, as on your IC').waitFor();await shot(T,'tenant-reads-and-signs');await sign(T,'Daniel Contoh');await T.getByText('Both people have signed.').waitFor();
 const [file]=await Promise.all([T.waitForEvent('download'),T.getByRole('link',{name:'Download PDF'}).first().click()]);assert.equal(file.suggestedFilename(),'tenancy-agreement-v2.pdf');await file.saveAs(join(process.env.FAILURE_DIR||out,`agreement-${width}.pdf`));
 // Way 1: MyTax by hand, then the certificate is compared.
 await T.locator('.stamping .dashboard-tile').filter({hasText:'204.00'}).waitFor();await click(T,/Do it myself in MyTax/);await T.getByText('Bayaran Sewa Tetap').waitFor();await shot(T,'stamping-in-mytax');
 const reference='L01D'+tail+width,picture=await sharp(Buffer.from(practiceCertificate({reference,signedOn:today,duty:20400}))).png().toBuffer();await T.getByLabel('Adjudication number').fill(reference);await T.getByLabel('Date stamped').fill(today);await T.getByLabel('Picture of the certificate').setInputFiles({name:'c.png',mimeType:'image/png',buffer:picture});await click(T,'Save certificate');await T.locator('.stamping .badge',{hasText:'Details match'}).waitFor({timeout:40000});await shot(T,'certificate-saved');
 // Way 2: the practice agent.
 await go(L,names[1]);await click(L,'Write the agreement');await send(L);await L.getByText('Version 1 sent.').waitFor();await sign(L,'Aina Binti Contoh');await L.getByText('Waiting for the other person.').waitFor();await go(T,names[1]);await sign(T,'Daniel Contoh');await T.getByText('Both people have signed.').waitFor();
 await click(T,/Send it to a stamping agent/);await click(T,'Show the price');await T.locator('.price-list').filter({hasText:'264.00'}).waitFor();await shot(T,'agent-price');await click(T,'Send to practice agent');await click(T,'Practice payment');await T.getByText('Practice payment done.').waitFor();await click(T,'Check progress');await T.getByText('The certificate is ready.').waitFor();await T.locator('.stamping .slip-thumb img').waitFor();await shot(T,'agent-done');
 // The demo account: a new home waiting for Mei's signature, and the ten steps.
 const mei=await open('Mei',false);await mei.locator('.journey li').nth(9).waitFor();await mei.getByRole('button',{name:/Read and sign the agreement/}).click();await mei.getByRole('heading',{name:'Sign this version'}).waitFor();await shot(mei,'demo-agreement');
 await mei.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:/Overview/}).click();await mei.locator('.journey li').nth(9).waitFor();await shot(mei,'demo-overview');
 assert.deepEqual(problems,[]);console.log(`Stage 5 screens passed at ${width}px with ${n} screenshots.`);
}catch(e){for(const [name,page] of Object.entries(people))await page.screenshot({path:join(process.env.FAILURE_DIR||out,`failure-${width}-${name}.png`),fullPage:true}).catch(()=>{});await writeFile(join(process.env.FAILURE_DIR||out,`failure-${width}.txt`),String(e)+'\n'+problems.join('\n'));console.error(problems);throw e}
finally{await browser.close();await db.pg.close()}
