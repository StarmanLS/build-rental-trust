// The home photographed area by area, through the visible screens. Needs the preview on a disposable PostgreSQL
// database with the demo account: DATABASE_URL=... npm run sample:demo, DATABASE_URL=... npm run dev, then DATABASE_URL=... WIDTH=1280 npx tsx scripts/stage-7-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import {openPostgres} from '../server/db';
import {malaysiaToday} from '../server/dates';
import {RentalService} from '../server/domain';
import {addDays,addMonths} from '../server/money-rules';
import {roomPhoto} from './example-room';
import {launchOptions,openLandlord,testSignIn} from './browser-sign-in';
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL to the disposable database the preview is using.');
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-7');await mkdir(out,{recursive:true});
const width=Number(process.env.WIDTH||1280),tail=String(Date.now()).slice(-5),today=malaysiaToday(),label=`UNA Residence ${width} ${tail}`;
const db=await openPostgres(process.env.DATABASE_URL),svc=new RentalService(db.pg,origin),who=async(email:string)=>(await db.pg.query('SELECT id,email FROM auth_user WHERE email=$1',[email])).rows[0];
const aina=await who('manager@example.invalid'),daniel={...await who('tenant@example.invalid'),emailVerified:true};
const browser=await chromium.launch(launchOptions),people:Record<string,Page>={},problems:string[]=[];
let n=0,seed=Number(tail);const shot=async(page:Page,name:string)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: page is wider than the screen`);await page.waitForTimeout(500);await page.waitForFunction(()=>[...document.images].filter(i=>i.offsetParent).every(i=>{i.loading='eager';return i.complete&&i.naturalWidth>0}));await page.screenshot({path:join(out,`${width}-${String(++n).padStart(2,'0')}-${name}.png`),fullPage:true})};
async function open(name:string,landlord:boolean){
 const page=people[name]=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(15000);page.on('dialog',d=>d.accept());page.on('pageerror',e=>problems.push(e.message));page.on('response',r=>{if(r.status()>=500||r.status()===429)problems.push(`${r.status()} ${r.url()}`)});
 await testSignIn(page,origin,name);if(landlord)await openLandlord(page);else{const setup=page.getByRole('heading',{name:'What should we call you?'}),inside=page.getByRole('navigation',{name:'Workspace navigation'});await page.getByRole('button',{name:/I’m a tenant/}).first().click();await setup.or(inside).first().waitFor();if(await setup.isVisible())await page.getByRole('button',{name:/Continue to/}).click();await inside.waitFor()}return page;
}
const go=async(page:Page,home=label)=>{const nav=page.getByRole('navigation',{name:'Workspace navigation'});await nav.getByRole('button',{name:/Overview/}).click();await nav.getByRole('button',{name:'Handover',exact:true}).click();await page.locator('.tenancy-pick select').selectOption({label:home})};
const click=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
const openAll=async(page:Page,within:string)=>{await page.locator(within+' details.record-area').first().waitFor();await page.evaluate(s=>document.querySelectorAll<HTMLDetailsElement>(s+' details.record-area').forEach(d=>{d.open=true}),within)};
/** Takes one photo and gives one condition for every place, as a person would. */
async function fill(page:Page,damaged?:string){
 await openAll(page,'.record-draft');for(const spot of await page.locator('.record-spot').all()){
  const name=(await spot.getByRole('button',{name:/^Remove /}).first().getAttribute('aria-label'))!.slice(7),photo=spot.getByLabel(`Take photo of ${name}`),bad=name===damaged;
  if(await spot.getByRole('group').count()){await photo.setInputFiles({name:'photo.png',mimeType:'image/png',buffer:await roomPhoto(name,++seed,bad,'png')});await spot.locator('figure').first().waitFor();await spot.getByRole('button',{name:bad?'Damaged':'Good',exact:true}).click()}
  else{const reading=spot.getByLabel(`${name} reading`);if(await reading.count()){await photo.setInputFiles({name:'photo.png',mimeType:'image/png',buffer:await roomPhoto(name,++seed,false,'png')});await spot.locator('figure').first().waitFor();await reading.fill('10432')}else await spot.getByLabel(`How many ${name}`).fill('2');await spot.getByLabel(`Note for ${name}`).focus()}
  await spot.getByText('Done',{exact:true}).waitFor();
 }
}
try{
 const start=addDays(addMonths(today,-12),1),p=await svc.createProperty(aina.id,{label,address:`${width} Jalan Ampang, Kuala Lumpur`,kind:'Apartment',role:'owner'}),t=await svc.createTenancy(aina.id,{propertyId:p.id,startDate:start,endDate:today,rent:900}),v=await svc.invite(aina.id,t.id,{email:daniel.email});await svc.respond(daniel,v.id,{token:new URL(v.link).hash.slice(1),decision:'accept'});
 const [L,T]=await Promise.all([open('Aina',true),open('Daniel',false)]);
 // Move-in: the landlord answers a few questions, photographs each place and sends it.
 await go(L);await L.getByText('Start before the keys are handed over.').waitFor();await shot(L,'start');await click(L,'Make the list');await L.getByLabel('Type').selectOption('room');await L.getByLabel('Bathrooms').selectOption('1');await shot(L,'about-the-home');await click(L,'Make the list');await L.getByText('0 of 11 done').waitFor();
 assert.ok(await L.getByRole('button',{name:'Send for acceptance'}).isDisabled());await fill(L);await L.getByLabel('Note for Room: walls and floor').fill('Painted last month');await L.getByLabel('Note for Room: walls and floor').blur();await shot(L,'photograph-each-place');
 await go(T);await T.getByText('The other person is preparing the move-in record.').waitFor();
 await L.getByLabel('These photos show the home as it is today.').check();await click(L,'Send for acceptance');await L.getByText('Sent. The other person can now check every photo.').waitFor();
 // The tenant disagrees on one place with a photo. The landlord corrects it, and then both accept.
 await go(T);await openAll(T,'.record-card');const wall=T.locator('.record-item').filter({hasText:'Walls and floor'}).first();await wall.getByRole('button',{name:'I see it differently'}).click();await wall.getByLabel('What do you see?').fill('There is a crack near the window.');await wall.getByLabel('Your photo (optional)').setInputFiles({name:'crack.png',mimeType:'image/png',buffer:await roomPhoto('wall',++seed,true,'png')});await shot(T,'tenant-disagrees');await wall.getByRole('button',{name:'Save',exact:true}).click();await T.getByText('Saved. They can correct the record').waitFor();
 await click(T,'Accept the rest');await T.getByText('The items you disagreed with stay open.').waitFor();
 await go(L);await L.getByText('1 not agreed').waitFor();await click(L,'Correct and send again');await L.getByText('There is a crack near the window.').waitFor();await openAll(L,'.record-draft');await L.locator('.record-spot').filter({hasText:'There is a crack near the window.'}).getByRole('button',{name:'Worn',exact:true}).click();await L.getByLabel('These photos show the home as it is today.').check();await click(L,'Send for acceptance');await L.getByText('Sent. The other person can now check every photo.').waitFor();
 await go(T);await click(T,'Accept everything');await T.getByText('Both of you accepted. The record is locked.').waitFor();assert.equal(await T.getByRole('button',{name:'I see it differently'}).count(),0);await openAll(T,'.record-card');await shot(T,'locked');
 // Move-out: the same list, next to the move-in photos.
 await click(T,'Start move-out record');await T.getByText('0 of 11 done').waitFor();await fill(T,'Bathroom: sink and shower');await shot(T,'same-places-again');await T.getByLabel('These photos show the home as it is today.').check();await click(T,'Send for acceptance');await T.getByText('Sent. The other person can now check every photo.').waitFor();
 await go(L);await L.getByText('changed since move-in').waitFor();await click(L,'Accept everything');await L.getByText('Both of you accepted. The record is locked.').waitFor();await shot(L,'before-and-after');
 const [file]=await Promise.all([L.waitForEvent('download'),L.locator('.record-card').first().getByRole('link',{name:'Download PDF'}).click()]);assert.equal(file.suggestedFilename(),'move-out-record-v1.pdf');await file.saveAs(join(process.env.FAILURE_DIR||out,`record-${width}.pdf`));
 // The demo account: photos to check for the new home, and a damage case with both pictures.
 const mei=await open('Mei',false);await mei.getByRole('button',{name:/Check the move-in record/}).first().click();await mei.getByRole('button',{name:'Accept everything'}).waitFor();await openAll(mei,'.record-card');await shot(mei,'demo-new-home');
 const nav=mei.getByRole('navigation',{name:'Workspace navigation'});await nav.getByRole('button',{name:'Chat',exact:true}).click();await mei.locator('.tenancy-pick select').selectOption({label:'Residensi Far East 3-5 (completed)'});await mei.locator('.photo-pair').first().waitFor();await mei.locator('.case-files img').first().waitFor();await shot(mei,'demo-case-photos');
 assert.deepEqual(problems,[]);console.log(`Stage 7 screens passed at ${width}px with ${n} screenshots.`);
}catch(e){for(const [name,page] of Object.entries(people))await page.screenshot({path:join(process.env.FAILURE_DIR||out,`failure-${width}-${name}.png`),fullPage:true}).catch(()=>{});await writeFile(join(process.env.FAILURE_DIR||out,`failure-${width}.txt`),String(e)+'\n'+problems.join('\n'));console.error(problems);throw e}
finally{await browser.close();await db.pg.close()}
