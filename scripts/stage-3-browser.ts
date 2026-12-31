// Stage 3 journeys through the visible screens. Needs the preview on a disposable PostgreSQL database that already has the
// sample reviews: DATABASE_URL=... npm run sample:reviews, DATABASE_URL=... npm run dev, then DATABASE_URL=... npx tsx scripts/stage-3-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import {openPostgres} from '../server/db';
import {RentalService} from '../server/domain';
import {launchOptions,openLandlord,testSignIn} from './browser-sign-in';
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL to the disposable database the preview is using.');
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-3');await mkdir(out,{recursive:true});
const width=Number(process.env.WIDTH||1280),home=`Taman Miharja ${width} ${String(Date.now()).slice(-5)}`,words=`Quick replies, ${String(Date.now()).slice(-6).replace(/\d/g,d=>'abcdefghij'[+d])}.`;
const db=await openPostgres(process.env.DATABASE_URL),svc=new RentalService(db.pg,origin),who=async(email:string)=>(await db.pg.query('SELECT id,email FROM auth_user WHERE email=$1',[email])).rows[0];
const aina=await who('manager@example.invalid'),daniel={...await who('tenant@example.invalid'),emailVerified:true};
const browser=await chromium.launch(launchOptions),page=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(12000);
const problems:string[]=[];page.on('pageerror',e=>problems.push(e.message));page.on('response',r=>{if(r.status()>=500||r.status()===429)problems.push(`${r.status()} ${r.url()}`)});
let n=0;const shot=async(name:string,full=false)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: page is wider than the screen`);await page.screenshot({path:join(out,`${width}-${String(++n).padStart(2,'0')}-${name}.png`),fullPage:full})};
const button=(name:string,scope:Page|ReturnType<Page['locator']>=page)=>scope.getByRole('button',{name,exact:true});
const signOut=async()=>{await button('Sign out').click();await page.getByRole('heading',{name:'Welcome to Rental Trust'}).waitFor()};
const landlord=async(tab='Reviews',name='Aina')=>{await testSignIn(page,origin,name);await openLandlord(page);await button(tab).click()};
async function tenant(){await testSignIn(page,origin,'Daniel');const choice=page.getByRole('button',{name:/I’m a tenant/}),inside=page.getByRole('navigation',{name:'Workspace navigation'}),setup=page.getByRole('heading',{name:'What should we call you?'});await choice.click();await setup.or(inside).first().waitFor();if(await setup.isVisible())await page.getByRole('button',{name:/Continue to/}).click();await inside.waitFor()}
const card=(text:string=home)=>page.locator('.reviews .tenancy-card').filter({hasText:text});
const answer=async(scope:ReturnType<Page['locator']>)=>{for(const s of await scope.locator('.review-topics select').all())await s.selectOption('4');await scope.getByLabel('Would you rent with them again?').selectOption('yes')};
try{
 const p=await svc.createProperty(aina.id,{label:home,address:`${width} Jalan Ulasan, Kuala Lumpur`,kind:'Apartment',role:'owner'}),t=await svc.createTenancy(aina.id,{propertyId:p.id,startDate:'2025-01-01',endDate:'2025-12-31',rent:1900}),i=await svc.invite(aina.id,t.id,{email:daniel.email});
 await svc.respond(daniel,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});await db.pg.query("UPDATE tenancies SET status='completed',closed_at=now() WHERE id=$1",[t.id]);
 // The tenant is reminded, is told to remove a phone number, then saves.
 await tenant();await button('Overview').click();await page.locator('.next-step-row').filter({hasText:home}).filter({hasText:'Write your review'}).click();await card().getByRole('button',{name:'Write review'}).click();await answer(card());
 await card().getByLabel(/Comment/).first().fill('Call me on 012-345 6789');await card().scrollIntoViewIfNeeded();await shot('write-review');await button('Save review',card()).click();await page.getByText('Remove the phone number.').waitFor();await card().getByLabel(/Comment/).first().fill(words);await button('Save review',card()).click();
 await page.getByText('Review saved. It stays private until publication.').waitFor();await button('Change review',card()).waitFor();await signOut();
 // The landlord sees nothing of it, writes, and both appear.
 await landlord();await card().getByRole('button',{name:'Write review'}).waitFor();assert.ok(!(await page.content()).includes(words));await card().getByRole('button',{name:'Write review'}).click();await answer(card());await button('Save review',card()).click();
 const about=card(home).filter({hasText:'About the landlord side'});await about.getByText(words).waitFor();await about.scrollIntoViewIfNeeded();await shot('published');
 await about.getByRole('button',{name:'Reply once'}).click();await about.getByLabel('Reply').fill('Thank you for telling me.');await button('Publish reply',about).click();await about.getByText('Thank you for telling me.').waitFor();
 await button('Report',about).click();await about.getByLabel('Rule it breaks').selectOption('not_this_tenancy');await about.getByLabel('What breaks the rule?').fill(`This is about a different home ${width}.`);await about.scrollIntoViewIfNeeded();await shot('report');await button('Send report',about).click();await about.getByText('Being checked',{exact:true}).waitFor();await about.getByText(words).waitFor();
 await page.locator('.reviews').scrollIntoViewIfNeeded();await page.evaluate(()=>scrollTo(0,0));await shot('landlord-reviews',true);await signOut();
 // One moderator removes it, the author appeals, and only a different moderator can bring it back.
 const mod=()=>page.locator('.location-review').filter({hasText:words});await landlord('Reviewer','Review Officer');await mod().waitFor();await mod().getByLabel('Decision').selectOption('refuse');await mod().getByLabel('Reason').fill('It appears to describe another tenancy.');await mod().scrollIntoViewIfNeeded();await shot('moderate');await button('Save review decision',mod()).click();await mod().waitFor({state:'detached'});await signOut();
 await tenant();await button('Reviews').click();const mine=card().filter({hasText:'About the landlord side'});await button('Appeal once',mine).click();await mine.getByLabel('Why is this decision wrong?').fill('It is about this home, as the dates show.');await mine.scrollIntoViewIfNeeded();await shot('appeal');await button('Send appeal',mine).click();await mine.getByText('Your appeal is with a different moderator.').waitFor();await signOut();
 await landlord('Reviewer','Review Officer');await page.getByRole('heading',{name:/Rental reviews to check/}).waitFor();await page.getByText('Loading reviews to check…').waitFor({state:'detached'});assert.equal(await mod().count(),0);await signOut();
 await landlord('Reviewer','Second Reviewer');await mod().getByLabel('Reason').fill('The dates match this tenancy.');await button('Save review decision',mod()).click();await mod().waitFor({state:'detached'});await signOut();
 await tenant();await button('Reviews').click();await mine.getByText(words).waitFor();await page.evaluate(()=>scrollTo(0,0));await shot('tenant-reviews',true);await button('Overview').click();await page.getByText('Reviews about you').waitFor();await page.locator('.next-steps').scrollIntoViewIfNeeded();await shot('overview');await signOut();
 // An invited tenant can read the landlord's reviews before deciding, and never the reviews of other tenants.
 const next=await svc.createProperty(aina.id,{label:`Next ${home}`,address:'2 Jalan Seterusnya, Kuala Lumpur',kind:'Apartment',role:'owner'}),d=await svc.createTenancy(aina.id,{propertyId:next.id,startDate:'2028-01-01',endDate:'2028-12-31',rent:1900}),v=await svc.invite(aina.id,d.id,{email:'outsider@example.invalid'});
 await page.goto(v.link);await testSignIn(page,origin,'Unrelated User');const choice=page.getByRole('button',{name:/I’m a tenant/}),setup=page.getByRole('heading',{name:'What should we call you?'}),read=page.getByRole('button',{name:/^Read \d+ review/});await choice.or(read).or(setup).first().waitFor();if(await choice.isVisible())await choice.click();await setup.or(read).first().waitFor();if(await setup.isVisible())await page.getByRole('button',{name:/Continue to/}).click();
 await read.click();await page.locator('.inviter-reviews').getByText(words).waitFor();assert.ok(!(await page.locator('.inviter-reviews').innerText()).includes('About the tenant'));await shot('invited-tenant');
 assert.deepEqual(problems,[]);console.log(`Stage 3 journeys passed at ${width}px.`);
}catch(e){await page.screenshot({path:join(process.env.FAILURE_DIR||'/tmp',`stage3-fail-${width}.png`)});console.error(`Failed at ${width}px: ${(e as Error).stack?.slice(0,900)}\n${problems.slice(0,3).join('\n')}`);process.exitCode=1}
finally{await browser.close();await db.pg.close()}
