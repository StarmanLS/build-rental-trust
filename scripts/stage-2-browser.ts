// Stage 2 journeys through the visible screens. Needs the preview running on a disposable PostgreSQL database:
// DATABASE_URL=... npm run dev, then DATABASE_URL=... npx tsx scripts/stage-2-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import {malaysiaToday} from '../server/dates';
import {openPostgres} from '../server/db';
import {RentalService} from '../server/domain';
import {launchOptions,openLandlord,testSignIn} from './browser-sign-in';
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL to the disposable database the preview is using.');
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-2');await mkdir(out,{recursive:true});
const width=Number(process.env.WIDTH||1280),stamp=String(Date.now()).slice(-6),home=`Taman Uji ${stamp}`,address=`${stamp} Jalan Uji, Kuala Lumpur`;
const browser=await chromium.launch(launchOptions),page=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(15000);
const problems:string[]=[];page.on('pageerror',e=>problems.push(e.message));page.on('response',r=>{if(r.status()>=500||r.status()===429)problems.push(`${r.status()} ${r.url()}`)});
let n=0;const shot=async(name:string)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: page is wider than the screen`);await page.screenshot({path:join(out,`${width}-${String(++n).padStart(2,'0')}-${name}.png`)})};
const button=(name:string|RegExp,scope:Page|ReturnType<Page['locator']>=page)=>scope.getByRole('button',{name,exact:typeof name==='string'});
const signOut=async()=>{await button('Sign out').click();await page.getByRole('heading',{name:'Welcome to Rental Trust'}).waitFor()};
const landlord=async()=>{await testSignIn(page,origin,'Aina');await openLandlord(page)};
const reviewer=async()=>{await testSignIn(page,origin,'Review Officer');await openLandlord(page);await button('Reviewer').click();await page.getByRole('heading',{name:'Property claims for review'}).waitFor()};
async function tenant(){await testSignIn(page,origin,'Daniel');const choice=button(/I’m a tenant/),inside=page.getByRole('navigation',{name:'Workspace navigation'});await choice.or(inside).first().waitFor();if(await choice.isVisible())await choice.click();const setup=page.getByRole('heading',{name:'What should we call you?'});await setup.or(page.getByRole('navigation',{name:'Workspace navigation'})).first().waitFor();if(await setup.isVisible())await button(/Continue to/).click();await button('My tenancies').click()}
const card=()=>page.locator('.tenancy-card').filter({has:page.getByRole('heading',{name:home,exact:true})}).first();
const openCard=async(action:string)=>{await button('Properties').click();await page.locator('.property-card').filter({has:page.getByRole('heading',{name:home})}).getByRole('button',{name:action}).click()};
async function addEvidence(category:string){const f=page.locator('form').filter({has:button('Add evidence')});await f.locator('select').selectOption(category);await f.locator('input[type=file]').setInputFiles({name:`${category}.txt`,mimeType:'text/plain',buffer:Buffer.from(`Synthetic ${category} ${stamp}`)});await f.locator('input[type=checkbox]').check();await button('Add evidence').click();await page.getByText(new RegExp(`${category}\\.txt`)).waitFor()}
const later=(days:number)=>malaysiaToday(new Date(Date.now()+days*864e5)),db=await openPostgres(process.env.DATABASE_URL);
try{
 // An agent with a missing document.
 await landlord();await button('Properties').click();await button(/Add a property/).first().click();
 await page.getByLabel('Property name and unit').fill(home);await page.getByLabel('Property address').fill(address);await page.getByLabel('Your relationship').selectOption('registered_agent');await button(/Save and continue/).click();
 await page.getByRole('heading',{name:/^Listing ·/}).waitFor();
 for(const [label,value] of [['Unit details','B-01'],['Monthly rent (MYR)','2100'],['Security deposit (MYR)','4200'],['Bedrooms','2'],['Bathrooms','1'],['Floor area (m²)','70'],['Occupancy capacity','4'],['Available from',later(30)],['Minimum tenancy (months)','12'],['Property description','A fictional home used for the browser check.']])await page.getByLabel(label,{exact:true}).fill(value);
 await page.getByLabel('Furnishing').selectOption('unfurnished');await button('Save listing draft').click();await page.getByText(/Draft saved/).waitFor();await button('Close dialog').click();
 await openCard('Verification & photos');await addEvidence('agent_registration');await page.getByText('Still needed').waitFor();assert.ok(await button('Submit for review').isDisabled());await page.locator('.document-checklist').scrollIntoViewIfNeeded();await shot('agent-missing-document');
 await addEvidence('owner_authorization');await button('Submit for review').click();await page.getByText('Pending review').first().waitFor();await button('Close dialog').click();await signOut();
 await reviewer();await card().getByRole('button',{name:'Open review'}).click();await card().getByLabel('Check').selectOption('rental_authority');await card().getByLabel('Decision').selectOption('document_reviewed');await card().getByLabel('Reason').fill('Registration and owner letter both checked.');await button('Save decision').click();await card().getByText(/Registration and owner letter both checked/).waitFor();await signOut();
 // A flagged location. Live Maps is not used: the same injected place verifier as the tests supplies the place.
 const svc=new RentalService(db.pg,origin,async id=>({id,formattedAddress:'Somewhere else entirely, Ipoh',latitude:3.159,longitude:101.713})),aina=(await db.pg.query("SELECT id FROM auth_user WHERE email='manager@example.invalid'")).rows[0].id,pid=(await db.pg.query('SELECT id FROM properties WHERE label=$1',[home])).rows[0].id;
 await svc.confirmLocation(aina,pid,{placeId:`place-${stamp}`,latitude:3.159,longitude:101.713,confirmed:true});
 await reviewer();const flagged=page.locator('.location-review').filter({has:page.getByRole('heading',{name:home})});await flagged.getByText('Entered address differs from the selected place').waitFor();await flagged.scrollIntoViewIfNeeded();await shot('flagged-location');
 await flagged.getByLabel('Reason').fill('Matched to the building on the supplied letter.');await button('Save location decision',flagged).click();await page.getByText(`Decision saved for ${home}.`).waitFor();await flagged.waitFor({state:'detached'});await signOut();
 // Changing the address warns first, then resets the review.
 await landlord();await openCard('Edit listing');await page.getByRole('tab',{name:'Details'}).click();await page.getByLabel('Full address').fill(address.replace('Jalan Uji','Jalan Baru'));await button('Save listing draft').click();await page.getByText('This property will need to be reviewed again.').waitFor();await page.locator('.listing-confirm').scrollIntoViewIfNeeded();await shot('address-change-warning');
 await button('Keep editing').click();await button('Save listing draft').click();await button('Save and review again').click();await page.getByText(/needs to be reviewed again before/).waitFor();await button('Close dialog').click();
 await openCard('Verification & photos');await page.getByText(new RegExp(`For B-01, ${address}`)).waitFor();assert.equal(await page.locator('.verification-status').filter({hasText:'Rental authority'}).locator('strong').innerText(),'Not Started');await button('Close dialog').click();
 // Draft, edit, invite, confirm.
 await openCard('Create tenancy');await page.getByLabel('Start date').fill(later(-200));await page.getByLabel('End date').fill(later(160));await page.getByLabel('Monthly rent (MYR)').fill('2100');await button(/Save and continue/).click();await button('Tenancies').click();
 await card().getByRole('button',{name:'Edit terms'}).click();await card().getByLabel('Monthly rent (MYR)').fill('2150');await button('Save new version').click();await card().getByText(/2,150/).waitFor();
 await card().getByRole('button',{name:'Invite tenant'}).click();await page.getByLabel('Tenant’s email').fill('tenant@example.invalid');await button(/Create invitation/).click();const link=await page.getByLabel('Private invitation link').inputValue();await button('Close dialog').click();await signOut();
 await page.goto(link);await tenant();await button('Confirm tenancy').click();await card().getByText('Active',{exact:true}).waitFor();
 // Propose an end, accept it, complete.
 await card().getByRole('button',{name:'Propose earlier end'}).click();await card().getByLabel('Proposed end date').fill(later(0));await card().getByLabel('Reason').fill('Moving closer to work');await card().scrollIntoViewIfNeeded();await shot('propose-end');await button('Send proposal').click();await card().getByText('Awaiting response.').waitFor();assert.equal(await card().getByRole('button',{name:'Agree',exact:true}).count(),0);await signOut();
 await landlord();await page.getByText('Respond to a proposed end date').first().waitFor();await shot('what-needs-you');await page.locator('.next-step-row').filter({hasText:home}).filter({hasText:'proposed end date'}).click();await card().scrollIntoViewIfNeeded();await shot('respond-to-end');await card().getByRole('button',{name:'Agree',exact:true}).click();await card().getByText('Ending',{exact:true}).waitFor();
 await card().getByRole('button',{name:'Record a disagreement'}).click();await card().getByLabel('What do you disagree about?').fill('One access card was not returned.');await card().locator('form').getByRole('button',{name:'Record disagreement'}).click();await card().getByText(/Open disagreement/).waitFor();await card().getByText('Ending',{exact:true}).waitFor();
 await card().getByRole('button',{name:'Ask to complete'}).click();await button('Ask to confirm').click();await card().getByText('Awaiting response.').waitFor();await signOut();
 await tenant();await card().getByRole('button',{name:'Confirm it is complete'}).click();await card().getByText('Completed',{exact:true}).waitFor();await card().scrollIntoViewIfNeeded();await shot('completed');
 await button('Handover').click();await page.locator('.tenancy-pick select').selectOption({label:`${home} (completed)`});await page.getByRole('heading',{name:'No home record.'}).waitFor();await button('Agreements').click();await page.locator('.tenancy-pick select').selectOption({label:`${home} (completed)`});await page.getByText('Closed. Files can be read, not added.').waitFor();
 await button('Overview').click();await page.getByText('Open repairs',{exact:true}).waitFor();await shot('tenant-overview');await signOut();await landlord();await page.getByText('Scheduled rent').waitFor();await page.locator('.dashboard-tile-grid').scrollIntoViewIfNeeded();await shot('landlord-tiles');
 assert.deepEqual(problems,[]);console.log(`Stage 2 journeys passed at ${width}px.`);
}catch(e){await page.screenshot({path:join(process.env.FAILURE_DIR||'/tmp',`stage2-fail-${width}.png`)});console.error(problems.slice(0,3));console.error(`Failed at ${width}px: ${(e as Error).message.slice(0,600)}`);process.exitCode=1}
finally{await browser.close();await db.pg.close()}
