import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {openDatabase} from '../server/db';
import {RentalService} from '../server/domain';
import {AgreementService} from '../server/agreements';
import {defaults} from '../server/agreement-text';
import {JudgeService} from '../server/judge';
import {RepairService} from '../server/repairs';
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,rep:RepairService,judge:JudgeService,today='',n=0;
const clock=()=>today,people=['landlord','tenant','outsider'].map(id=>({id,email:`${id}@example.invalid`,emailVerified:true}));
before(async()=>{db=await openDatabase();svc=new RentalService(db.pg,'http://localhost:5199',undefined,clock);rep=new RepairService(db.pg,clock);judge=new JudgeService(db.pg,clock,async()=>({amount:12000,paidOn:null,reference:null,text:'',confidence:90,failed:false,by:'test'}));
 for(const u of people)await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[u.id,'Name '+u.id,u.email])});
beforeEach(()=>{today='2026-06-20'});after(()=>db.pg.close());
async function home(startDate='2026-06-01'){const p=await svc.createProperty('landlord',{label:'Unit '+(++n),address:'9 Jalan Contoh, Kuala Lumpur',kind:'Apartment',role:'owner'}),t=await svc.createTenancy('landlord',{propertyId:p.id,startDate,endDate:'2027-05-31',rent:1500}),i=await svc.invite('landlord',t.id,{email:people[1].email});await svc.respond(people[1] as any,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});return t.id as string}
const snap=async()=>(await sharp({create:{width:60,height:40,channels:3,background:{r:n++%256,g:90,b:30}}}).png().toBuffer()).toString('base64');
const no=(f:()=>Promise<unknown>,status:number,words?:RegExp)=>assert.rejects(f,(e:any)=>(e.status===status||status===422&&e.name==='ZodError')&&(!words||words.test(e.message)));
const leak=async(over={})=>({kind:'water',area:'Kitchen',item:'Sink pipe',urgency:'soon',description:'Water drips under the sink since Monday.',photos:[await snap()],...over});
const plan=(over={})=>({do:'offer',visitOn:'2026-06-22',visitTime:'morning',payer:'landlord',cost:180,note:'',...over});
const one=async(who:string,tid:string,id:string)=>(await rep.view(who,tid)).repairs.find(r=>r.id===id)!;
test('a repair goes from report to plan, visit, finish and check, and each step is done by the right person',async()=>{
 const tid=await home(),{id}=await rep.report('tenant',tid,await leak());assert.deepEqual((await one('landlord',tid,id)).can,['offer','decline']);assert.equal((await one('landlord',tid,id)).answerBy,'2026-06-23');
 await no(()=>rep.act('tenant',id,plan()),403);await no(()=>rep.act('landlord',id,{do:'agree'}),403);await no(()=>rep.act('landlord',id,{do:'done',note:'',photos:[]}),409);
 await rep.act('landlord',id,plan());await rep.act('tenant',id,{do:'change',note:'I work that morning. Can it be Saturday?'});assert.equal((await one('tenant',tid,id)).status,'reported');await rep.act('landlord',id,plan({visitOn:'2026-06-27'}));await rep.act('tenant',id,{do:'agree'});
 await rep.act('landlord',id,{do:'done',note:'New pipe fitted',photos:[await snap()]});await no(()=>rep.act('landlord',id,{do:'confirm'}),403);
 await rep.act('tenant',id,{do:'not_fixed',note:'It still drips at night',photos:[]});assert.equal((await one('landlord',tid,id)).status,'reported');await rep.act('landlord',id,plan({visitOn:'2026-06-28'}));await rep.act('tenant',id,{do:'agree'});await rep.act('landlord',id,{do:'done',note:'',photos:[]});await rep.act('tenant',id,{do:'confirm'});
 const r=await one('tenant',tid,id);assert.equal(r.status,'closed');assert.deepEqual(r.steps.map(s=>s.action),['report','offer','change','offer','agree','done','not_fixed','offer','agree','done','confirm']);assert.equal(r.steps[1].plan.cost,18000);assert.deepEqual(r.can,[]);
});
test('outsiders see nothing, and only the tenant reports during the tenancy',async()=>{
 const tid=await home(),{id}=await rep.report('tenant',tid,await leak()),photo=(await one('tenant',tid,id)).steps[0].photos[0];assert.ok((await rep.photo('landlord',photo.id)).length);await no(()=>rep.photo('outsider',photo.id),404);await no(()=>rep.view('outsider',tid),404);await no(()=>rep.act('outsider',id,{do:'withdraw'}),404);
 await no(async()=>rep.report('landlord',tid,await leak()),403);await no(async()=>rep.report('tenant',tid,await leak({area:'kitchen',item:'sink PIPE'})),409,/already open/);await no(async()=>rep.report('tenant',tid,await leak({item:'Tap',photos:[]})),422);await no(async()=>rep.report('tenant',tid,await leak({item:'Tap',description:'My IC number is 900101-14-5678, please call'})),422);
 const later=await home('2026-07-01');await no(async()=>rep.report('tenant',later,await leak()),409,/starts/);assert.equal((await rep.view('tenant',later)).canReport,false);
});
test('silence never closes a repair, and saved steps and photos cannot be changed',async()=>{
 const tid=await home(),{id}=await rep.report('tenant',tid,await leak({urgency:'danger'}));today='2026-06-22';assert.equal((await one('tenant',tid,id)).late,true);await rep.act('landlord',id,plan());await rep.act('tenant',id,{do:'agree'});await rep.act('landlord',id,{do:'done',note:'',photos:[]});today='2026-09-30';assert.equal((await one('tenant',tid,id)).status,'done');
 await assert.rejects(()=>db.pg.query("UPDATE repair_steps SET note='x' WHERE repair_id=$1",[id]),/cannot change/);await assert.rejects(()=>db.pg.query('DELETE FROM repair_photos WHERE repair_id=$1',[id]),/cannot change/);
});
test('asking the tenant to pay needs a reason and the tenant’s agreement; the signed limit is shown',async()=>{
 const tid=await home(),{id}=await rep.report('tenant',tid,await leak());assert.equal((await rep.view('tenant',tid)).limit,null);await no(()=>rep.act('landlord',id,plan({payer:'tenant'})),422,/why/);await no(()=>rep.act('landlord',id,plan({visitOn:'2026-06-19'})),422);
 await rep.act('landlord',id,plan({payer:'tenant',cost:80,note:'Under the small repair limit'}));assert.equal((await one('tenant',tid,id)).status,'offered');
 const agr=new AgreementService(db.pg,clock);await agr.write('landlord',tid,{...defaults,repairLimit:200});const a=(await agr.view('landlord',tid)).agreement!;for(const who of ['landlord','tenant'])await agr.sign(who,a.id,{fullName:'Full Name',sha256:a.sha256,agree:true});assert.equal((await rep.view('tenant',tid)).limit,20000);
});
test('a fault found soon after moving in is marked, and notices go to the person who must act',async()=>{
 const tid=await home('2026-06-10'),{id}=await rep.report('tenant',tid,await leak()),for1=async(who:string)=>(await rep.notices(who)).steps.filter(s=>s.tenancyId===tid).map(s=>s.title);assert.equal((await one('tenant',tid,id)).early,true);
 assert.deepEqual([await for1('landlord'),await for1('tenant')],[['Answer a repair report'],[]]);await rep.act('landlord',id,plan());assert.deepEqual([await for1('landlord'),await for1('tenant')],[[],['Check the repair plan']]);await rep.act('tenant',id,{do:'agree'});assert.deepEqual(await for1('landlord'),[]);today='2026-06-22';assert.deepEqual(await for1('landlord'),['Say when the repair is finished']);
 today='2026-08-01';const late=await rep.report('tenant',tid,await leak({item:'Tap'}));assert.equal((await one('tenant',tid,late.id)).early,false);
});
test('a repair report shows the fair decision step that the landlord was told first',async()=>{
 const tid=await home(),{id}=await rep.report('tenant',tid,await leak());await rep.act('landlord',id,{do:'decline',note:'I think the tenant should handle this'});
 const c=await judge.open('tenant',tid,{topic:'repair',item:'Kitchen: Sink pipe',amount:120,statement:'I paid a plumber after the repair was declined.'});await judge.addFile('tenant',c.id,{imageBase64:await snap()});await judge.answer('landlord',c.id,{answer:'disagree',text:'I was not asked about the price.'});
 const seen=(await judge.chat('tenant',tid)).cases.find((x:any)=>x.id===c.id)!;assert.ok(seen.finding.reasons.some((r:string)=>/repair report/i.test(r)),JSON.stringify(seen.finding));assert.equal(seen.finding.amount,12000);
});
