// Browser check of MyDigital ID test sign-in at 1280px and 390px. Local fictional records only.
import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import {launchOptions,openLandlord,openTestSignIn,testSignIn} from './browser-sign-in';
const origin=process.env.PREVIEW_ORIGIN||'http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-1');
await mkdir(out,{recursive:true});
const browser=await chromium.launch(launchOptions);
const problems:string[]=[],stamp=Date.now().toString(36).replace(/\d/g,d=>'abcdefghij'[Number(d)]);
async function fits(page:Page,where:string){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),`${where} is wider than the screen`)}
async function signOut(page:Page){await page.getByRole('button',{name:'Sign out'}).click();await page.getByRole('heading',{name:'Welcome to Rental Trust'}).waitFor()}
try{
 await Promise.all(([['desktop',1280,900],['mobile',390,844]] as const).map(async([size,width,height])=>{
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:2}),page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>problems.push(e.message));page.on('response',r=>{if(r.status()>=500||r.status()===429)problems.push(`${r.status()} ${r.url()}`)});
  const shot=async(name:string)=>{await fits(page,`${name} (${size})`);await page.screenshot({path:join(out,`${name}-${size}.png`),fullPage:true})};
  // The only way in, and the explanation for people without it.
  await page.goto(origin);const start=page.getByRole('button',{name:'Continue with MyDigital ID'});await start.waitFor();
  assert.equal(await page.locator('input').count(),0);
  await page.getByRole('button',{name:'No MyDigital ID?'}).click();await page.getByText('Other ways to sign in are not available yet.').waitFor();await shot('01-sign-in');
  // Cancel, failure, expiry and a reused page.
  await openTestSignIn(page,origin);await page.getByText('This is not MyDigital ID. No real identity is checked.').waitFor();await shot('02-test-sign-in');
  const used=page.url();await page.getByRole('button',{name:'Cancel and go back'}).click();await page.getByText('You cancelled sign-in. Nothing has changed.').waitFor();
  await page.goto(used);await page.getByRole('heading',{name:'This page has ended.'}).waitFor();await shot('03-ended');await page.getByRole('link',{name:'Back to sign-in'}).click();
  await openTestSignIn(page,origin);await page.getByRole('button',{name:'Sign-in fails'}).click();await page.getByText('Sign-in did not finish. Please try again.').waitFor();
  await openTestSignIn(page,origin);await page.getByRole('button',{name:'Sign-in expires'}).click();await page.getByText('That sign-in expired or was already used. Please try again.').waitFor();await shot('04-expired');
  // Existing sample account and records, by keyboard.
  await start.focus();await page.keyboard.press('Enter');await page.getByRole('heading',{name:'Choose a fictional person'}).waitFor();
  await page.locator('.test-people button').first().focus();await page.keyboard.press('Enter');await page.waitForURL(origin+'/');
  await openLandlord(page);await page.getByRole('heading',{name:/Hi, Aina/}).waitFor();await page.getByRole('heading',{name:'Taman Melati · 18'}).waitFor();await page.locator('.sign-in-label').getByText('Test sign-in').waitFor();await shot('05-landlord');
  // Aina invites a person who has never signed in.
  const email=`${size}-${stamp}@example.invalid`;
  const post=async(path:string,data:unknown)=>{const r=await page.request.post(origin+'/api/v1'+path,{headers:{Origin:origin},data});assert.ok(r.ok(),await r.text());return r.json()};
  const property=(await (await page.request.get(origin+'/api/v1/dashboard')).json()).properties.find((p:any)=>p.label==='Taman Melati · 18');
  const tenancy=await post('/tenancies',{propertyId:property.id,startDate:'2027-02-01',endDate:'2028-01-31',rent:2600}),{link}=await post(`/tenancies/${tenancy.id}/invite`,{email});
  await signOut(page);
  // The invitation is opened signed out, by the wrong person first, then by a new person.
  await page.goto(link);await page.getByText('You have a tenancy invitation.').waitFor();assert.equal(page.url(),origin+'/');await shot('06-invited');
  await testSignIn(page,origin,'Unrelated User');if(await page.getByRole('heading',{name:'How are you renting today?'}).or(page.getByText('This invitation is no longer pending')).first().waitFor().then(()=>page.getByRole('heading',{name:'How are you renting today?'}).isVisible())){await page.getByRole('button',{name:/I’m a tenant/}).click();await page.getByRole('button',{name:/Continue to/}).click()}
  await page.getByText('This invitation is no longer pending for this account.').waitFor();await signOut(page);
  await openTestSignIn(page,origin);await page.getByLabel('Fictional name').fill(`Test ${size} ${stamp}`);await page.getByRole('button',{name:/Continue as new person/}).click();
  await page.getByRole('heading',{name:'Add your contact email.'}).waitFor();await shot('07-contact-email');
  await page.getByLabel('Contact email').fill(email);await page.getByRole('button',{name:'Send confirmation link'}).click();await page.getByRole('heading',{name:'Check your inbox.'}).waitFor();
  const mail=page.getByRole('link',{name:'Confirm your contact email'});await mail.waitFor();await shot('08-confirm-email');
  // The confirmation link also survives signing out and in again.
  const href=(await mail.getAttribute('href'))!;await signOut(page);await page.goto(href);await start.waitFor();await testSignIn(page,origin,`Test ${size} ${stamp}`);
  await page.getByText('Contact email confirmed.').waitFor();await page.getByText('You have a tenancy invitation waiting.').waitFor();await shot('09-choose-workspace');
  await page.getByRole('button',{name:/I’m a tenant/}).click();await page.getByRole('button',{name:/Continue to/}).click();
  await page.getByRole('heading',{name:'Check the details before you confirm.'}).waitFor();await shot('10-invitation-return');
  await page.getByRole('button',{name:'Confirm tenancy'}).click();await page.getByText('Mutually confirmed',{exact:true}).waitFor();
  await page.reload();await page.getByText('Mutually confirmed',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>localStorage.length),0);
  // Switching accounts shows the other person's records.
  await signOut(page);await testSignIn(page,origin,'Daniel');await page.getByRole('heading',{name:'How are you renting today?'}).waitFor();
  assert.equal((await (await page.request.get(origin+'/api/v1/me')).json()).name,'Daniel');await context.close();
  console.log(`${size}: passed`);
 }));
 assert.deepEqual(problems,[]);console.log('Sign-in, cancel, failure, expiry, switching, first-time setup and invitation return passed.');
}catch(error){console.error('Unexpected responses:',problems);throw error}finally{await browser.close()}
