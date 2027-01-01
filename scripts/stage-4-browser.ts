// Rent, slips, WhatsApp, chat, the judge and the deposit through the visible screens. Needs the preview on a disposable PostgreSQL database
// with the demo account: DATABASE_URL=... npm run sample:demo, DATABASE_URL=... npm run dev, then DATABASE_URL=... WIDTH=1280 npx tsx scripts/stage-4-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import sharp from 'sharp';
import {openPostgres} from '../server/db';
import {malaysiaToday} from '../server/dates';
import {RentalService} from '../server/domain';
import {HandoverService} from '../server/handover';
import {addDays} from '../server/money-rules';
import {launchOptions,openLandlord,testSignIn} from './browser-sign-in';
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL to the disposable database the preview is using.');
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-4');await mkdir(out,{recursive:true});
const width=Number(process.env.WIDTH||1280),home=`Vista Mutiara ${width} ${String(Date.now()).slice(-5)}`,today=malaysiaToday();
const db=await openPostgres(process.env.DATABASE_URL),svc=new RentalService(db.pg,origin),hand=new HandoverService(db.pg),who=async(email:string)=>(await db.pg.query('SELECT id,email FROM auth_user WHERE email=$1',[email])).rows[0];
const aina=await who('manager@example.invalid'),daniel={...await who('tenant@example.invalid'),emailVerified:true};
const browser=await chromium.launch(launchOptions),people:Record<string,Page>={},problems:string[]=[];
let n=0;const shot=async(page:Page,name:string)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: page is wider than the screen`);await page.screenshot({path:join(out,`${width}-${String(++n).padStart(2,'0')}-${name}.png`),fullPage:true})};
async function open(name:string,role:'tenant'|'landlord'|'agent'){
 const page=people[name]=await (await browser.newContext({viewport:{width,height:900}})).newPage();page.setDefaultTimeout(15000);page.on('dialog',d=>d.accept());page.on('pageerror',e=>problems.push(e.message));page.on('response',r=>{if(r.status()>=500||r.status()===429)problems.push(`${r.status()} ${r.url()}`)});
 await testSignIn(page,origin,name);
 if(role==='landlord')await openLandlord(page);
 else{const setup=page.getByRole('heading',{name:'What should we call you?'}),inside=page.getByRole('navigation',{name:'Workspace navigation'});await page.getByRole('button',{name:role==='tenant'?/I’m a tenant/:/agent/i}).first().click();await setup.or(inside).first().waitFor();if(await setup.isVisible())await page.getByRole('button',{name:/Continue to/}).click();await inside.waitFor()}
 return page;
}
const tab=(page:Page,name:string)=>page.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:name==='Overview'?/Overview/:name,exact:true}).click();
const pick=async(page:Page,label:string)=>{await page.locator('.tenancy-pick select, .records-section .section-heading p.muted, .journey p.muted').first().waitFor();const box=page.locator('.tenancy-pick select');if(await box.count())await box.selectOption({label})};
const go=async(page:Page,name:string,label=home)=>{await tab(page,name);await pick(page,label)};
const click=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
try{
 const p=await svc.createProperty(aina.id,{label:home,address:`${width} Jalan Ampang, Kuala Lumpur`,kind:'Apartment',role:'owner'}),t=await svc.createTenancy(aina.id,{propertyId:p.id,startDate:addDays(today,-3),endDate:addDays(today,361),rent:1500}),i=await svc.invite(aina.id,t.id,{email:daniel.email});
 await svc.respond(daniel,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});
 const [L,T]=await Promise.all([open('Aina','landlord'),open('Daniel','tenant')]);
 // The landlord sets the account and proposes a deposit; the tenant agrees and pays in.
 await go(L,'Payments');await L.getByLabel('Account holder’s name').fill('Aina Holdings');await L.getByLabel('Last 4 digits (optional)').fill('4321');await click(L,'Save account');await L.getByText('New slips are checked against this account.').waitFor();
 await go(L,'Deposit');await L.getByRole('radio').first().check();await L.getByLabel('Agency name (optional)').fill('Bright Homes');await L.getByLabel('Agency’s account email (optional)').fill('demo-agency@example.invalid');await shot(L,'landlord-proposes-deposit');await click(L,'Send to tenant');await L.getByText('Proposal sent.').waitFor();
 await go(T,'Deposit');await shot(T,'tenant-reads-deposit');await click(T,'Agree');await T.getByText('You can now pay it in.').waitFor();await click(T,/^Pay in/);await T.getByText('Held safely').waitFor();
 // A slip is read from the picture on this computer, then the same picture is refused.
 await go(T,'Payments');await T.getByRole('heading',{name:'Months'}).waitFor();const slip=Buffer.from(await T.evaluate(async id=>{const b=new Uint8Array(await (await fetch(`/api/v1/tenancies/${id}/example-slip`)).arrayBuffer());return btoa(String.fromCharCode(...b))},t.id),'base64'),file={name:'slip.png',mimeType:'image/png',buffer:slip},chooser=T.locator('.slip-drop input[type=file]');
 await chooser.setInputFiles(file);await T.getByText(/Slip added: RM.1,500\.00 paid on/).waitFor({timeout:40000});const circle=T.locator('.month-list .state-dot.paid').first();await circle.waitFor();const word=circle.locator(':scope > span');assert.equal(await word.isVisible(),false);await circle.click();assert.equal(await word.isVisible(),true);const said=await circle.getAttribute('aria-label')||'',shown=(await word.innerText()).replace(/\s+/g,' ').trim();if(said==='Paid')assert.equal(shown,'Paid');else{const x=said.match(/^Delayed (\d+ days?)\. Due (.+), paid (.+)$/);assert.ok(x,said);assert.equal(shown,`Delayed ${x[1]} Due ${x[2]} Paid ${x[3]}`)}await circle.blur();await T.mouse.move(0,0);
 await chooser.setInputFiles(file);await T.getByText('You have already sent this slip').waitFor();await chooser.setInputFiles({name:'x.png',mimeType:'image/png',buffer:Buffer.from('not a picture')});await T.getByText('This file could not be opened.').waitFor();
 // The practice WhatsApp chat: link once, then send a slip.
 await click(T,'Get my code');await click(T,'Send my code');await T.getByText(`This phone is now linked to ${home}`).waitFor();await click(T,'Send an example slip');await T.locator('.phone-body').getByText(/Slip recorded: RM 1,500\.00/).waitFor({timeout:40000});await T.locator('.tenancy-card').filter({hasText:'From WhatsApp'}).waitFor();await shot(T,'tenant-payments');
 await tab(L,'Overview');await go(L,'Payments');await L.getByRole('button',{name:'Check against my bank'}).first().click();await click(L,'Received');await L.getByText('Marked as received.').waitFor();await shot(L,'landlord-payments');
 // Chat: abuse is stopped, the last-month trick gets a neutral answer.
 await go(T,'Chat');const say=async(page:Page,words:string)=>{await page.getByLabel('Message',{exact:true}).fill(words);await click(page,'Send')};await say(T,'you idiot');await T.getByText('This was not sent').waitFor();await say(T,'Can you use my deposit for the last two months rent?');await T.getByText('A deposit is not rent.').waitFor();await shot(T,'tenant-chat');
 // Move-out with damage, then a claim judged from both people's records.
 const rooms=(condition:string)=>[{kind:'condition',label:'Kitchen',condition,note:''}],agree=async(id:string,by:string)=>hand.respond(by,id,{itemId:(await db.pg.query('SELECT items FROM handovers WHERE id=$1',[id])).rows[0].items[0].id,response:'acknowledged',note:''});
 const before=await hand.create(aina.id,t.id,{phase:'move_in',observedOn:addDays(today,-3),items:rooms('good'),syntheticOnly:true});await agree(before.id,daniel.id);const after=await hand.create(aina.id,t.id,{phase:'move_out',observedOn:today,baselineId:before.id,items:rooms('damaged'),syntheticOnly:true});await agree(after.id,daniel.id);
 await db.pg.query("UPDATE tenancies SET status='completed',closed_at=now() WHERE id=$1",[t.id]);const done=`${home} (completed)`;await L.reload();await L.getByRole('navigation',{name:'Workspace navigation'}).waitFor();await T.reload();await T.getByRole('navigation',{name:'Workspace navigation'}).waitFor();
 await go(L,'Chat',done);await click(L,'Open a case');await L.getByLabel('What is it about?').selectOption('damage');await L.getByLabel(/^Item/).fill('Kitchen');await L.getByLabel(/^Amount in RM/).fill('800');await L.getByLabel('What happened?').fill('The kitchen cabinet door is broken.');await L.locator('form.boxed').getByRole('button',{name:'Open case'}).click();await L.getByText('Case opened.').waitFor();
 const quote=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400" font-family="Arial,DejaVu Sans,sans-serif"><rect width="800" height="400" fill="#fff"/><text x="40" y="100" font-size="32">Example quotation, not real</text><text x="40" y="220" font-size="34">Total RM 650.00</text></svg>')).png().toBuffer();
 await L.getByLabel('Add a receipt, quotation or photo').setInputFiles({name:'quote.png',mimeType:'image/png',buffer:quote});await L.getByText(/Price read: RM.650\.00\./).waitFor({timeout:40000});
 await go(T,'Chat',done);await click(T,'I disagree');await T.getByLabel('What do you see differently?').fill('The hinge was already loose.');await click(T,'Send answer');await T.getByText('Both people’s records support this.').waitFor();await T.locator('.finding-amount').filter({hasText:'650.00'}).waitFor();await shot(T,'suggested-outcome');
 await click(T,'Accept');await T.getByText('You accepted. Waiting').waitFor();await tab(L,'Overview');await go(L,'Chat',done);await click(L,'Accept');await L.getByText('Both people agreed.').waitFor();
 await go(L,'Deposit',done);await click(L,'No more claims');await L.getByText('Paid out',{exact:true}).waitFor();await L.getByText('Interest to Rental Trust').waitFor();await shot(L,'deposit-paid-out');
 // The tenant reviews the landlord, 15 things about the home, and the area.
 await tab(T,'Reviews');const card=T.locator('.reviews .tenancy-card').filter({hasText:home});await card.getByRole('button',{name:'Write review'}).click();assert.equal(await card.locator('select[name^="property."]').count(),15);for(const s of await card.locator('.review-topics select').all())await s.selectOption('4');await card.getByLabel('Would you rent with them again?').selectOption('yes');await shot(T,'review-home-and-area');await card.getByRole('button',{name:'Save review'}).click();await T.getByText('Review saved.').waitFor();
 // The demo account, for each side.
 const [mei,farid,agency]=await Promise.all([open('Mei','tenant'),open('Farid','landlord'),open('Bright Homes','agent')]);
 await mei.getByRole('heading',{name:'Your tenancy'}).waitFor();await mei.locator('.journey li').nth(7).waitFor();await shot(mei,'demo-tenant-overview');await go(mei,'Deposit','UNA Residence 12-7 (completed)');await mei.getByText('Returned to the tenant').waitFor();await shot(mei,'demo-tenant-deposit');await go(mei,'Chat','Residensi Far East 3-5 (completed)');await mei.getByText('I agree to the full amount').waitFor();await shot(mei,'demo-tenant-chat');
 await go(farid,'Payments','Vista Mutiara 8-2');await farid.getByText('Why it needs a check').waitFor();await shot(farid,'demo-landlord-payments');await tab(agency,'Deposit');await agency.getByText('Deposits through your agency').waitFor();assert.equal(await agency.getByText('Mei').count(),0);await shot(agency,'demo-agency-deposits');
 assert.deepEqual(problems,[]);console.log(`Stage 4 screens passed at ${width}px with ${n} screenshots.`);
}catch(e){for(const [name,page] of Object.entries(people))await page.screenshot({path:join(process.env.FAILURE_DIR||out,`failure-${width}-${name.replace(' ','-')}.png`),fullPage:true}).catch(()=>{});await writeFile(join(process.env.FAILURE_DIR||out,`failure-${width}.txt`),String(e)+'\n'+problems.join('\n'));console.error(problems);throw e}
finally{await browser.close();await db.pg.close()}
