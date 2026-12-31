// A shop's tenancy agreement, written with the questions and sliders, sent, signed by both and downloaded, through the visible screens. Needs the preview on a disposable PostgreSQL
// database with the demo account: DATABASE_URL=... npm run sample:demo, DATABASE_URL=... npm run dev, then DATABASE_URL=... WIDTH=1280 npx tsx scripts/stage-13-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import {openPostgres} from '../server/db';
import {malaysiaToday} from '../server/dates';
import {RentalService} from '../server/domain';
import {PropertyVerificationService} from '../server/property-verification';
import {outsidePhoto} from './demo-buildings';
import {addDays,addMonths} from '../server/money-rules';
import {launchOptions,openLandlord,testSignIn} from './browser-sign-in';
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL to the disposable database the preview is using.');
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-13');await mkdir(out,{recursive:true});
const width=Number(process.env.WIDTH||1280),tail=String(Date.now()).slice(-5),today=malaysiaToday(),label=`Jalan Yau Tet Shin ${width} ${tail}`;
const db=await openPostgres(process.env.DATABASE_URL),svc=new RentalService(db.pg,origin),who=async(email:string)=>(await db.pg.query('SELECT id,email FROM auth_user WHERE email=$1',[email])).rows[0];
const aina=await who('manager@example.invalid'),daniel={...await who('tenant@example.invalid'),emailVerified:true};
const browser=await chromium.launch(launchOptions),people:Record<string,Page>={},problems:string[]=[];
let n=0;const shot=async(page:Page,name:string)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: page is wider than the screen`);await page.screenshot({path:join(out,`${width}-${String(++n).padStart(2,'0')}-${name}.png`),fullPage:true,style:'.writer-foot,.writer-preview{position:static!important;max-height:none!important}'})};
async function open(name:string,landlord:boolean){
 const page=people[name]=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>problems.push(e.message));page.on('response',r=>{if(r.status()>=500||r.status()===429)problems.push(`${r.status()} ${r.url()}`)});
 await testSignIn(page,origin,name);if(landlord)await openLandlord(page);else{const setup=page.getByRole('heading',{name:'What should we call you?'}),inside=page.getByRole('navigation',{name:'Workspace navigation'});await page.getByRole('button',{name:/I’m a tenant/}).first().click();await setup.or(inside).first().waitFor();if(await setup.isVisible())await page.getByRole('button',{name:/Continue to/}).click();await inside.waitFor()}return page;
}
const go=async(page:Page,label:string)=>{const nav=page.getByRole('navigation',{name:'Workspace navigation'});await nav.getByRole('button',{name:/Overview/}).click();await nav.getByRole('button',{name:'Agreements',exact:true}).click();await page.locator('.tenancy-pick select').selectOption({label})};
const click=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
const send=async(page:Page)=>{await page.locator('.writer-steps button').last().click();await click(page,'Send to both of us')};
const sign=async(page:Page,name:string)=>{await page.getByLabel('Your full name, as on your IC').fill(name);await page.getByLabel('I have read this version and agree to it.').check();await click(page,'Sign agreement')};
try{
 const p=await svc.createProperty(aina.id,{label,address:`${width} Jalan Yau Tet Shin, Ipoh`,kind:'Shop lot',role:'owner'});await new PropertyVerificationService(db.pg).uploadPhoto(aina.id,p.id,{filename:'outside.jpg',roomArea:'Outside',syntheticOnly:true,contentBase64:await outsidePhoto(label)});const start=addDays(today,45),t=await svc.createTenancy(aina.id,{propertyId:p.id,startDate:start,endDate:addDays(addMonths(start,24),-1),rent:3500}),v=await svc.invite(aina.id,t.id,{email:daniel.email});await svc.respond(daniel,v.id,{token:new URL(v.link).hash.slice(1),decision:'accept'});
 const [L,T]=await Promise.all([open('Aina',true),open('Daniel',false)]),preview=L.locator('.writer-preview'),slider=(name:string)=>L.getByRole('slider',{name,exact:true}),step=(n:number)=>L.locator('.writer-steps button').nth(n).click(),choose=(q:string,a:string)=>L.locator('.pick').filter({hasText:q}).getByText(a,{exact:true}).click();
 await go(L,label);await click(L,'Write the agreement');await L.getByRole('heading',{name:'How should your business agreement feel?'}).waitFor();
 // One slider sets a starting point, worked with the keyboard.
 const feel=slider('Slide to choose');await feel.focus();await feel.press('End');assert.equal(await feel.getAttribute('aria-valuetext'),'Careful');await shot(L,'start');await click(L,'Next');await click(L,'Counter');await click(L,'More: Parking bays included');await preview.getByText('It comes with: counter.').waitFor();await preview.getByText('1 parking bay is included').waitFor();await L.getByLabel('Add something else').fill('Coffee machine');await click(L,'Add item');await preview.getByText('It comes with: counter, Coffee machine.').waitFor();
 await L.getByLabel('What business will the tenant run?').fill('A bookshop with a small café');await slider('Time to renovate before rent starts').fill('4');await preview.getByText('A bookshop with a small café.').waitFor();await preview.getByText('No rent is due for that time.').waitFor();await shot(L,'the-place');
 await click(L,'Next');await slider('Interest on late rent').fill('6');await preview.getByText('simple interest of 6% a year').waitFor();await preview.getByText('service tax').first().waitFor();await shot(L,'money');
 await click(L,'Next');await slider('Other repairs start within').fill('10');await preview.getByText('other repairs within 10 days').waitFor();await shot(L,'care');await click(L,'Next');await slider('Notice before the landlord visits').waitFor();assert.equal(await L.locator('.pick').filter({hasText:'Pets'}).count(),0);await choose('Renovations when the tenant leaves','Approved work can stay');await preview.getByText('can stay when the tenant leaves').waitFor();
 // Their own rule: an unlawful one is stopped, the lawful wording is one tap away, and a good rule can be kept as a favourite.
 const own=L.getByLabel('Write your own rule');await own.fill('If rent is late, the landlord can change the locks.');await L.getByText('This is not allowed').waitFor();assert.ok(await L.getByRole('button',{name:'Add rule'}).isDisabled());await L.locator('.own').last().scrollIntoViewIfNeeded();await shot(L,'legal-check');await click(L,'Use this wording');await L.getByText('No common legal problem found.').waitFor();await click(L,'Add rule');await L.locator('.own-list.rules').getByText('the landlord applies to the court').waitFor();
 const good=`Deliveries before 9 am use the side door ${tail}${width}.`;await own.fill(good);await click(L,'Add rule');await click(L,`Save to favourites: ${good}`);await L.locator('.saved').getByRole('button',{name:`Added: ${good}`}).waitFor();

 await click(L,'Next');await slider('Notice before the landlord visits').waitFor({state:'detached'});await choose('Can the tenancy end early?','The tenant can, with notice');await slider('Shortest stay first').fill('12');await preview.getByText('After the first 12 months, the tenant can end').waitFor();await preview.getByText('Only a court can order a tenant to leave.').waitFor();await shot(L,'leaving');
 // A missing answer stops the agreement in plain words.
 await step(1);await L.getByLabel('What business will the tenant run?').fill('');await step(6);await L.getByText('Say what business the tenant will run there.').waitFor();assert.ok(await L.getByRole('button',{name:'Send to both of us'}).isDisabled());await step(1);await L.getByLabel('What business will the tenant run?').fill('A bookshop with a small café');await step(6);await shot(L,'review');
 await click(L,'Send to both of us');await L.getByText('Version 1 sent.').waitFor();await sign(L,'Aina Rahman');await L.getByText('Waiting for the other person.').waitFor();
 await T.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:'Overview',exact:true}).click();await T.getByRole('img',{name:label}).waitFor();assert.ok(await T.getByRole('img',{name:label}).evaluate((x:any)=>x.decode().then(()=>x.naturalWidth>0)),'The tenant sees the photo');await go(T,label);await T.getByText(good).waitFor();await T.getByText('A bookshop with a small café').first().waitFor();await shot(T,'tenant-reads');await sign(T,'Daniel Lim');await T.getByText('Both people have signed.').waitFor();
 const [file]=await Promise.all([T.waitForEvent('download'),T.getByRole('link',{name:'Download PDF'}).first().click()]);await file.saveAs(join(process.env.FAILURE_DIR||out,`shop-agreement-${width}.pdf`));
 assert.deepEqual(problems,[]);console.log(`Stage 13 screens passed at ${width}px with ${n} screenshots.`);
}catch(e){for(const [name,page] of Object.entries(people))await page.screenshot({path:join(process.env.FAILURE_DIR||out,`failure-${width}-${name}.png`),fullPage:true}).catch(()=>{});await writeFile(join(process.env.FAILURE_DIR||out,`failure-${width}.txt`),String(e)+'\n'+problems.join('\n'));console.error(problems);throw e}
finally{await browser.close();await db.pg.close()}
