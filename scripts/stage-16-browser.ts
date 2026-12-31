// Visits before renting, through the visible screens: open times, ask, confirm, cancel, decline and say what happened.
// Needs the preview on a disposable PostgreSQL database with sample:reviews and sample:demo, then DATABASE_URL=... WIDTH=1280 npx tsx scripts/stage-16-browser.ts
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
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-16');await mkdir(out,{recursive:true});
const width=Number(process.env.WIDTH||1280),tail=String(Date.now()).slice(-5),building=`Orion Condominium ${width===390?'North':'South'} ${tail}`,label=`${building}, A-7-02`,address=`${tail} Jalan Percubaan, Kuala Lumpur`;
const db=await openPostgres(process.env.DATABASE_URL),svc=new RentalService(db.pg,origin,async id=>({id,formattedAddress:address,latitude:3.15,longitude:101.7})),review=new PropertyVerificationService(db.pg),who=async(email:string)=>(await db.pg.query('SELECT id FROM auth_user WHERE email=$1',[email])).rows[0].id;
const aina=await who('manager@example.invalid'),officer=await who('reviewer@example.invalid'),browser=await chromium.launch(launchOptions),people:Record<string,Page>={},problems:string[]=[];
let n=0;const shot=async(page:Page,name:string)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.modal')].every(m=>m.scrollWidth<=m.clientWidth+1)),`${name}: wider than the screen`);await page.waitForFunction(()=>[...document.images].filter(i=>i.loading!=='lazy').every(i=>i.complete&&i.naturalWidth>0));await page.screenshot({path:join(out,`${width}-${String(++n).padStart(2,'0')}-${name}.png`),fullPage:!await page.locator('.modal').count()})};
async function open(name:string,role:'tenant'|'landlord'){
 const page=people[name]=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>problems.push(e.message));page.on('dialog',d=>d.accept());page.on('response',r=>{if(r.status()>=500||r.status()===429)problems.push(`${r.status()} ${r.url()}`)});
 await testSignIn(page,origin,name);if(role==='landlord')await openLandlord(page);else{const setup=page.getByRole('heading',{name:'What should we call you?'}),inside=page.getByRole('navigation',{name:'Workspace navigation'});await page.getByRole('button',{name:/I’m a tenant/}).first().click();await setup.or(inside).first().waitFor();if(await setup.isVisible())await page.getByRole('button',{name:/Continue to/}).click();await inside.waitFor()}return page;
}
const go=async(page:Page,view:string)=>{const nav=page.getByRole('navigation',{name:'Workspace navigation'});await nav.getByRole('button',{name:'Overview',exact:true}).click();await nav.getByRole('button',{name:view,exact:true}).click()};
const click=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
try{
 // A home that is already online.
 const p=await svc.createProperty(aina,{label,address,kind:'Condominium',role:'owner'}),today=malaysiaToday(),soon=addDays(today,1);
 await svc.saveListing(aina,p.id,{label,address,kind:'Condominium',unitDetails:'A-7-02',buildingDetails:'',rent:1900,securityDeposit:3800,otherCharges:0,bedrooms:2,bathrooms:1,floorAreaSqm:70,furnishing:'partly_furnished',parking:1,occupancyCapacity:4,minimumMonths:12,availableOn:addDays(today,20),amenities:'Fridge, Sofa',facilities:'Pool',description:'Quiet two-bedroom home with a balcony, five minutes on foot from the train. Bright rooms, a small kitchen and a guarded entrance.'});
 await review.uploadEvidence(aina,p.id,{category:'land_title',filename:'title.txt',contentBase64:Buffer.from('Title '+tail+width).toString('base64'),syntheticOnly:true});await review.submit(aina,p.id);for(const checkType of ['ownership','rental_authority'])await review.decide(officer,p.id,{checkType,decision:'document_reviewed',reason:'Read for this journey'});
 await svc.confirmLocation(aina,p.id,{placeId:'place-'+tail+width,latitude:3.15,longitude:101.7,confirmed:true});await review.uploadPhoto(aina,p.id,{filename:'photo.jpg',roomArea:'Outside',contentBase64:(await sharp(await roomPhoto('Living room',Number(tail)+width,false,'png')).jpeg().toBuffer()).toString('base64'),syntheticOnly:true});await svc.changeListingStatus(aina,p.id,{status:'published'});
 const [L,T]=await Promise.all([open('Aina','landlord'),open('Daniel','tenant')]);
 // The landlord opens three times.
 await go(L,'Viewings');await L.locator('.visit-editor select').selectOption({label});await L.getByLabel('Day',{exact:true}).fill(soon);for(const t of ['10:00 am','3:00 pm','5:30 pm'])await click(L,t);await click(L,'Open 3 times');await L.getByText(/3 times are open on/).waitFor();assert.equal(await L.locator('.visit-open li').count(),3);await shot(L,'open-times');
 // The tenant picks one. The street address stays hidden until it is confirmed.
 const page=async()=>{await go(T,'Homes');await T.getByLabel('Where or what').fill(tail);await T.getByRole('button',{name:building,exact:true}).click();await T.getByRole('heading',{name:'Visit this home'}).or(T.getByRole('heading',{name:/You asked to visit|Your visit is confirmed/})).waitFor()},mineT=()=>T.locator('.visit-card').filter({hasText:building}).first(),mineL=()=>L.locator('.visit-card').filter({hasText:building}).first();
 await page();assert.ok(await T.getByRole('button',{name:'Ask to visit'}).isDisabled());await T.locator('.visit-times label').filter({hasText:'3:00 pm'}).click();await T.getByLabel('Message (optional)').fill('Two of us, moving in February');await shot(T,'pick-a-time');await click(T,'Ask to visit');await T.getByRole('heading',{name:'You asked to visit'}).waitFor();
 await go(T,'My viewings');await mineT().getByText('Waiting for an answer').waitFor();assert.ok(!(await mineT().innerText()).includes('Percubaan'));
 // The landlord sees it on the first page and confirms.
 await L.reload();await click(L,'Overview');await click(L,/Answer a request to visit/);await mineL().getByText('Two of us, moving in February').waitFor();await mineL().getByRole('button',{name:'Confirm',exact:true}).click();await L.getByLabel(/Where should they meet you/).fill('At the lobby');await click(L,'Confirm visit');await L.getByText(/Visit confirmed/).waitFor();await shot(L,'confirmed');
 await T.reload();await click(T,/Visit tomorrow at 3:00 pm/);await mineT().getByText('Percubaan').waitFor();await mineT().getByText('At the lobby').waitFor();await mineT().getByText('What to check while you are there').click();await shot(T,'address-shown');
 // Plans change: the tenant cancels, then suggests their own time, and the landlord declines it.
 await mineT().getByRole('button',{name:'Cancel visit'}).click();await T.getByLabel('Reason').fill('I have to work that day.');await click(T,'Cancel this visit');await T.getByText('Visit cancelled.',{exact:true}).waitFor();await L.reload();await go(L,'Viewings');await L.getByText(/Earlier visits/).click();await mineL().getByText('I have to work that day.').waitFor();
 await page();await click(T,'None of these suit me');await T.getByLabel('Day',{exact:true}).fill(addDays(today,3));await T.locator('.visit-own select').selectOption('09:30');await click(T,'Ask to visit');await T.getByRole('heading',{name:'You asked to visit'}).waitFor();
 await L.reload();await go(L,'Viewings');await mineL().getByRole('button',{name:'Decline',exact:true}).click();await L.getByLabel('Why does this time not work?').fill('I am away until Friday.');await click(L,'Send');await L.getByText(/Declined\. They can choose/).waitFor();await go(T,'My viewings');await T.getByText(/Earlier visits/).click();await T.locator('.visit-card').filter({hasText:building}).filter({hasText:'I am away until Friday.'}).waitFor();
 // A visit that has already taken place: each side says what happened.
 await db.pg.query("UPDATE visits SET status='confirmed',on_date=$2::date,closed_by=NULL,close_reason='' WHERE id=(SELECT id FROM visits WHERE property_id=$1 ORDER BY created_at LIMIT 1)",[p.id,addDays(today,-1)]);
 await T.reload();await click(T,/Say if the visit happened/);await mineT().getByRole('button',{name:'Say what happened'}).click();await T.getByLabel('Did the home match its listing?').selectOption('partly');await shot(T,'what-happened');await click(T,'Save');await T.getByText('Saved. Thank you.').waitFor();
 await L.reload();await go(L,'Viewings');await mineL().getByRole('button',{name:'Say what happened'}).click();await click(L,'Save');await L.getByText('Saved. Thank you.').waitFor();await L.getByText(/Earlier visits/).click();await L.locator('.visit-card').filter({hasText:building}).getByText(/partly matched its listing/).waitFor();await shot(L,'finished');
 assert.deepEqual(problems,[]);console.log(`Stage 16 screens passed at ${width}px with ${n} screenshots.`);
}catch(e){for(const [name,page] of Object.entries(people))await page.screenshot({path:join(process.env.FAILURE_DIR||out,`fail16-${width}-${name.split(' ')[0]}.png`)}).catch(()=>{});console.error(e,problems);process.exitCode=1}finally{await browser.close();await db.pg.close()}
