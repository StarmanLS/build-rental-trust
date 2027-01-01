// Renewals and signed changes to the agreement, through the visible screens. Needs the preview on a disposable PostgreSQL
// database with the demo account: DATABASE_URL=... npm run sample:demo, DATABASE_URL=... npm run dev, then DATABASE_URL=... WIDTH=1280 npx tsx scripts/stage-6-browser.ts
import {strict as assert} from 'node:assert';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,type Page} from 'playwright';
import {openPostgres} from '../server/db';
import {malaysiaToday} from '../server/dates';
import {RentalService} from '../server/domain';
import {addDays,addMonths} from '../server/money-rules';
import {AgreementService} from '../server/agreements';
import {defaults} from '../server/agreement-text';
import {DepositService} from '../server/deposits';
import {JudgeService} from '../server/judge';
import {launchOptions,openLandlord,testSignIn} from './browser-sign-in';
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL to the disposable database the preview is using.');
const origin='http://localhost:5199',out=resolve(process.env.EVIDENCE_DIR||'docs/evidence/stage-6');await mkdir(out,{recursive:true});
const width=Number(process.env.WIDTH||1280),tail=String(Date.now()).slice(-5),today=malaysiaToday(),names=[`Residensi Far East ${width} ${tail}`,`Vista Mutiara ${width} ${tail}`];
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
try{
 for(const [i,label] of names.entries()){const start=addMonths(today,-11),p=await svc.createProperty(aina.id,{label,address:`${width}${i} Jalan Ampang, Kuala Lumpur`,kind:'Apartment',role:'owner'}),t=await svc.createTenancy(aina.id,{propertyId:p.id,startDate:start,endDate:addDays(addMonths(start,12),-1),rent:1400}),v=await svc.invite(aina.id,t.id,{email:daniel.email});await svc.respond(daniel,v.id,{token:new URL(v.link).hash.slice(1),decision:'accept'});
  const agr=new AgreementService(db.pg),judge=new JudgeService(db.pg),dep=new DepositService(db.pg,judge);await agr.write(aina.id,t.id,defaults);for(const who of [aina,daniel]){const a=(await agr.view(who.id,t.id)).agreement!;await agr.sign(who.id,a.id,{fullName:'Contoh '+(who===aina?'Aina':'Daniel'),sha256:a.sha256,agree:true})}
  await dep.propose(aina.id,t.id,{plan:'1+1'});await dep.respond(daniel.id,t.id,{accept:true,plan:'1+1'});await dep.payIn(daniel.id,t.id)}
 const [L,T]=await Promise.all([open('Aina',true),open('Daniel',false)]);
 // A change to the signed agreement: offered by the tenant, signed by the landlord.
 await go(T,names[0]);await click(T,'Offer a change');await T.getByLabel(/^Pets/).selectOption('yes');await T.getByLabel('Anything else (optional)').fill('The cat stays indoors.');await T.getByLabel('Your full name, as on your IC').fill('Daniel Lim');await T.getByLabel('I have read this change and agree to it.').check();await shot(T,'tenant-offers-change');await click(T,'Sign and send');await T.getByText('It counts when the other person signs.').waitFor();
 await go(L,names[0]);await L.getByText('Pets: ask first becomes allowed.').waitFor();await L.getByLabel('Your full name, as on your IC').fill('Aina Rahman');await L.getByLabel('I have read this change and agree to it.').check();await click(L,'Sign change');await L.getByText('Both people have signed this change.').waitFor();
 const [file]=await Promise.all([L.waitForEvent('download'),L.getByRole('link',{name:'Download change'}).click()]);assert.equal(file.suggestedFilename(),'agreement-change-1.pdf');await file.saveAs(join(process.env.FAILURE_DIR||out,`change-${width}.pdf`));
 // A renewal: offered by the landlord, accepted by the tenant, with the deposit moving across.
 await click(L,'Offer a renewal');await L.getByLabel('Monthly rent (MYR)').fill('1450');await L.getByLabel('Note (optional)').fill('Happy to have you stay.');await shot(L,'landlord-offers-renewal');await click(L,'Send offer');await L.getByText('Offer sent.').waitFor();
 await go(T,names[0]);await T.getByText('Your answer is needed').waitFor();await shot(T,'tenant-answers-renewal');/* A slow list must not send the tenant to another home. */await T.route('**/api/v1/dashboard',async r=>{await new Promise(d=>setTimeout(d,2500));await r.continue().catch(()=>{})});await click(T,'Accept renewal');await T.getByText('Renewed. Write and sign the new agreement next.').waitFor();await click(T,'Open the new period');await T.getByText('This continues the period from').waitFor();await T.unroute('**/api/v1/dashboard');
 const nav=(page:Page,name:string)=>page.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name,exact:true}).click();await nav(T,'Deposit');await T.getByText('Nothing to pay in.').waitFor();await shot(T,'deposit-moves-across');await nav(T,'Overview');await T.locator('.journey li').filter({hasText:'Moves across from the last period'}).waitFor();
 // Declining leaves everything as it was.
 await go(L,names[1]);await click(L,'Offer a renewal');await click(L,'Send offer');await L.getByText('Offer sent.').waitFor();await go(T,names[1]);await T.getByText('Your answer is needed').waitFor();await T.locator('.tenancy-card').filter({hasText:'Your answer is needed'}).getByRole('button',{name:'Decline',exact:true}).click();await T.getByText('Declined. The tenancy continues as it was.').waitFor();
 // The demo account has a renewal offer to answer.
 const mei=await open('Mei',false);await mei.getByRole('button',{name:/Answer the renewal offer/}).click();await mei.getByText('Happy for you to stay another year.').waitFor();await shot(mei,'demo-renewal');
 assert.deepEqual(problems,[]);console.log(`Stage 6 screens passed at ${width}px with ${n} screenshots.`);
}catch(e){for(const [name,page] of Object.entries(people))await page.screenshot({path:join(process.env.FAILURE_DIR||out,`failure-${width}-${name}.png`),fullPage:true}).catch(()=>{});await writeFile(join(process.env.FAILURE_DIR||out,`failure-${width}.txt`),String(e)+'\n'+problems.join('\n'));console.error(problems);throw e}
finally{await browser.close();await db.pg.close()}
