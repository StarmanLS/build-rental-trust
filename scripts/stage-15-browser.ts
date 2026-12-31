// Homes to rent, through the visible screens: a landlord prepares a listing room by room and puts it online, a tenant finds, saves and reports it, and a reviewer decides.
// Needs the preview on a disposable PostgreSQL database with sample:reviews and sample:demo, then DATABASE_URL=... WIDTH=1280 npx tsx scripts/stage-15-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import sharp from 'sharp';
import {openPostgres} from '../server/db';
import {malaysiaToday} from '../server/dates';
import {RentalService} from '../server/domain';
import {addDays} from '../server/money-rules';
import {PropertyVerificationService} from '../server/property-verification';
import {roomPhoto} from './example-room';
import {launchOptions,openLandlord,testSignIn} from './browser-sign-in';
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL to the disposable database the preview is using.');
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-15');await mkdir(out,{recursive:true});
const width=Number(process.env.WIDTH||1280),tail=String(Date.now()).slice(-5),building=`Orion Condominium ${width===390?'North':'South'} ${tail}`,label=`${building}, A-7-02`,address=`${tail} Jalan Percubaan, Kuala Lumpur`;
const db=await openPostgres(process.env.DATABASE_URL),svc=new RentalService(db.pg,origin,async id=>({id,formattedAddress:address,latitude:3.15,longitude:101.7})),review=new PropertyVerificationService(db.pg),who=async(email:string)=>(await db.pg.query('SELECT id FROM auth_user WHERE email=$1',[email])).rows[0].id;
const aina=await who('manager@example.invalid'),officer=await who('reviewer@example.invalid'),browser=await chromium.launch(launchOptions),people:Record<string,Page>={},problems:string[]=[];
let n=0;const shot=async(page:Page,name:string)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.modal')].every(m=>m.scrollWidth<=m.clientWidth+1)),`${name}: wider than the screen`);await page.waitForFunction(()=>[...document.images].filter(i=>i.loading!=='lazy').every(i=>i.complete&&i.naturalWidth>0));await page.screenshot({path:join(out,`${width}-${String(++n).padStart(2,'0')}-${name}.png`),fullPage:!await page.locator('.modal').count()})};
async function open(name:string,role:'tenant'|'landlord'){
 const page=people[name]=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>problems.push(e.message));page.on('dialog',d=>d.accept());page.on('response',r=>{if(r.status()>=500||r.status()===429)problems.push(`${r.status()} ${r.url()}`)});
 await testSignIn(page,origin,name);if(role==='landlord')await openLandlord(page);else{const setup=page.getByRole('heading',{name:'What should we call you?'}),inside=page.getByRole('navigation',{name:'Workspace navigation'});await page.getByRole('button',{name:/I’m a tenant/}).first().click();await setup.or(inside).first().waitFor();if(await setup.isVisible())await page.getByRole('button',{name:/Continue to/}).click();await inside.waitFor()}return page;
}
const go=async(page:Page,view:string)=>{const nav=page.getByRole('navigation',{name:'Workspace navigation'});await nav.getByRole('button',{name:'Overview',exact:true}).click();await nav.getByRole('button',{name:view,exact:true}).click()};
const click=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click(),tab=(page:Page,name:string)=>page.getByRole('tab',{name}).click();
try{
 const p=await svc.createProperty(aina,{label,address,kind:'Condominium',role:'owner'}),[L,T]=await Promise.all([open('Aina','landlord'),open(width===390?'Daniel':'Mei','tenant')]);
 // The landlord fills in the details.
 await go(L,'Properties');const card=()=>L.locator('.property-card').filter({has:L.getByRole('heading',{name:label})}),openListing=()=>card().getByRole('button',{name:/Add listing details|Edit listing|Online/}).click();await openListing();
 for(const [name,value] of [['Unit details','A-7-02'],['Monthly rent (MYR)','1900'],['Security deposit (MYR)','3800'],['Bedrooms','2'],['Bathrooms','1'],['Available from',addDays(malaysiaToday(),20)],['Amenities','Fridge, Sofa'],['Facilities','Pool'],['Property description','Quiet home. Call me on 012-345 6789 to see it.']])await L.locator('.listing-form').getByLabel(name).fill(value);
 await L.getByLabel('Furnishing').selectOption('partly_furnished');
 for(const name of ['floorAreaSqm','parking','occupancyCapacity','minimumMonths']){const f=L.locator(`.listing-form [name=${name}]`);if(!await f.inputValue()||name==='floorAreaSqm')await f.fill(name==='floorAreaSqm'?'70':name==='minimumMonths'?'12':'2')}
 await click(L,'Save listing draft');await L.getByText(/Draft saved/).waitFor();await tab(L,'Get ready');await L.getByText('Remove the phone number').waitFor();assert.ok(await L.getByRole('button',{name:'Put it online'}).isDisabled());await shot(L,'steps');
 // Photos, room by room, several at once.
 await click(L,'Open: A photo of the place');const pic=async(name:string,seed:number)=>({name:`${seed}.png`,mimeType:'image/png',buffer:await sharp(await roomPhoto(name,seed+width,false,'png')).modulate({hue:seed*33,brightness:1-seed/60}).png().toBuffer()});
 await L.getByLabel('Add photos of Living room').setInputFiles([await pic('Living room',1),await pic('Living room window',2)]);await L.getByText('2 photos added to living room.').waitFor();for(const [i,r] of ['Kitchen','Bedroom 1','Bathroom'].entries()){await L.getByLabel(`Add photos of ${r}`).setInputFiles(await pic(r,i+4));await L.getByText(`Photo added to ${r.toLowerCase()}.`).waitFor()}
 await L.getByRole('textbox',{name:'Another place'}).fill('Balcony');await L.getByLabel('Add photos of another place').setInputFiles(await pic('Balcony',9));await L.getByRole('heading',{name:'Balcony'}).waitFor();await click(L,'Show this Kitchen photo first');await L.getByText('This photo now comes first.').waitFor();await shot(L,'photos');
 await tab(L,'What tenants see');await L.getByRole('heading',{name:building,exact:true}).waitFor();assert.ok(!(await L.locator('.home-page').innerText()).includes('A-7-02'));await L.getByText('Documents not reviewed yet').waitFor();await shot(L,'preview');
 await tab(L,'Details');await L.getByLabel('Property description').fill('Quiet two-bedroom home with a balcony, five minutes on foot from the train. Bright rooms, a small kitchen and a guarded entrance, with shops and food downstairs.');await click(L,'Save listing draft');await L.getByText(/Draft saved/).waitFor();
 // Documents and map position are checked outside this journey: the first has its own journey and Google Maps is not switched on.
 await review.uploadEvidence(aina,p.id,{category:'land_title',filename:'title.txt',contentBase64:Buffer.from('Title '+tail+width).toString('base64'),syntheticOnly:true});await review.submit(aina,p.id);for(const checkType of ['ownership','rental_authority'])await review.decide(officer,p.id,{checkType,decision:'document_reviewed',reason:'Read for this journey'});await svc.confirmLocation(aina,p.id,{placeId:'place-'+tail+width,latitude:3.15,longitude:101.7,confirmed:true});
 await L.reload();await go(L,'Properties');await openListing();await L.getByRole('heading',{name:'Ready to go online'}).waitFor();await click(L,'Put it online');await L.getByRole('heading',{name:'Your home is online'}).waitFor();await shot(L,'online');
 // The tenant finds it, sees the cost and saves it.
 await go(T,'Homes');await T.getByRole('button',{name:building,exact:true}).waitFor();await shot(T,'homes');const all=await T.locator('.home-card').count();assert.ok(all>=4);
 await T.getByLabel('Most rent a month').fill('1700');await T.getByRole('button',{name:building,exact:true}).waitFor({state:'detached'});await T.getByRole('button',{name:'Vista Mutiara',exact:true}).waitFor();await click(T,'Clear all');await T.getByLabel('Where or what').fill('balcony '+tail);await T.getByRole('button',{name:building,exact:true}).waitFor();assert.equal(await T.locator('.home-card').count(),1);
 await click(T,`Save ${building}`);await T.getByText(`${building} is in your saved homes.`).waitFor();await T.getByRole('button',{name:building,exact:true}).click();await T.getByText('Photo tour').waitFor();const seen=await T.locator('.home-page').innerText();for(const secret of ['A-7-02','Percubaan',tail+' Jalan'])assert.ok(!seen.includes(secret),secret);assert.match(seen,/RM\s?5,700/);
 await click(T,'Show all 6 photos');await T.getByText('Balcony',{exact:true}).waitFor();await shot(T,'home');
 await click(T,'Report this home');await T.getByLabel('What is wrong?').selectOption('wrong_photos');await T.getByLabel(/Anything to add/).fill('The kitchen is from another building.');await click(T,'Send report');await T.getByText('You reported this home.').waitFor();
 // A reviewer takes it down. The tenant's saved home says so, and the landlord reads the reason.
 const R=await open('Review Officer','landlord');await click(R,'Reviewer');const row=R.locator('article').filter({has:R.getByRole('heading',{name:label})}).filter({hasText:'The photos are not of this place'});await row.waitFor();await row.scrollIntoViewIfNeeded();await shot(R,'report');await row.getByLabel('Decision').selectOption('held');await row.getByLabel('Reason').fill('Please replace the kitchen photo.');await row.getByRole('button',{name:'Save decision on this report'}).click();await R.getByText(`Decision saved for ${label}.`).waitFor();
 await go(T,'Homes');await T.locator('.gone').getByText(building).waitFor();await shot(T,'no-longer-listed');await L.reload();await go(L,'Properties');await openListing();await L.getByText('Please replace the kitchen photo.').waitFor();assert.ok(await L.getByRole('button',{name:'Put it online'}).isDisabled());await shot(L,'held');
 await row.getByLabel('Reason').fill('The photo was replaced.');await row.getByRole('button',{name:'Save decision on this report'}).click();await row.waitFor({state:'detached'});await L.reload();await go(L,'Properties');await openListing();await click(L,'Put it online');await L.getByRole('heading',{name:'Your home is online'}).waitFor();await click(L,'Take it offline');await L.getByText('Paused. Nobody new can find it.').waitFor();
 assert.deepEqual(problems,[]);console.log(`Stage 15 screens passed at ${width}px with ${n} screenshots.`);
}catch(e){for(const [name,page] of Object.entries(people))await page.screenshot({path:join(process.env.FAILURE_DIR||out,`fail15-${width}-${name.split(' ')[0]}.png`)}).catch(()=>{});console.error(e,problems);process.exitCode=1}finally{await browser.close();await db.pg.close()}
