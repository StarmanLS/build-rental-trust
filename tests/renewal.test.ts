import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {openDatabase} from '../server/db';
import {AgreementChangeService} from '../server/agreement-changes';
import {AgreementService} from '../server/agreements';
import {defaults} from '../server/agreement-text';
import {DepositService} from '../server/deposits';
import {RentalService} from '../server/domain';
import {JourneyService} from '../server/journey';
import {JudgeService} from '../server/judge';
import {LifecycleService} from '../server/lifecycle';
import {PaymentService} from '../server/payments';
import {RenewalService} from '../server/renewals';
import {WhatsAppService} from '../server/whatsapp';
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,ren:RenewalService,agr:AgreementService,chg:AgreementChangeService,dep:DepositService,judge:JudgeService,life:LifecycleService,pay:PaymentService,today='',n=0;
const clock=()=>today,people=['landlord','tenant','outsider'].map(id=>({id,email:`${id}@example.invalid`,emailVerified:true})),by=Object.fromEntries(people.map(p=>[p.id,p]));
const reading=async()=>({amount:150000,paidOn:today,reference:'FT'+String(++n).padStart(8,'0'),text:'Recipient AINA HOLDINGS',confidence:90,failed:false,by:'test'});
before(async()=>{db=await openDatabase();svc=new RentalService(db.pg,'http://localhost:5199',undefined,clock);ren=new RenewalService(db.pg,clock);agr=new AgreementService(db.pg,clock);chg=new AgreementChangeService(db.pg,clock);judge=new JudgeService(db.pg,clock,reading);dep=new DepositService(db.pg,judge,clock);life=new LifecycleService(db.pg,clock);pay=new PaymentService(db.pg,clock,reading);
 for(const u of people)await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[u.id,'Name '+u.id,u.email])});
beforeEach(()=>{today='2026-11-05'});after(()=>db.pg.close());
let property='';
async function home(start='2026-01-01',end='2026-12-31',reuse=false){
 if(!reuse)property=(await svc.createProperty('landlord',{label:'Unit '+(++n),address:'9 Jalan Contoh, Kuala Lumpur',kind:'Apartment',role:'owner'})).id;const t=await svc.createTenancy('landlord',{propertyId:property,startDate:start,endDate:end,rent:1500}),i=await svc.invite('landlord',t.id,{email:by.tenant.email});
 await svc.respond(by.tenant as any,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});return t.id as string;
}
const no=(f:()=>Promise<unknown>,...status:number[])=>assert.rejects(f,(e:any)=>status.includes(e.status)||status.includes(422)&&e.name==='ZodError');
const offer=(tid:string,o={})=>ren.propose('landlord',tid,{endDate:'2027-12-31',rent:1600,...o});
const renew=async(tid:string)=>{const {id}=await offer(tid);return (await ren.respond('tenant',id,{decision:'accept'})).tenancyId as string};
const hold=async(tid:string)=>{await dep.propose('landlord',tid,{plan:'1+1'});await dep.respond('tenant',tid,{accept:true,plan:'1+1'});await dep.payIn('tenant',tid)};
const finish=async(tid:string,on:string)=>{today=on;const p=await life.propose('landlord',tid,{kind:'complete'});await life.respond('tenant',p.id,{decision:'accept'});
 // The database dates this with the real clock, so give it the day these tests pretend it is.
 await db.pg.query('UPDATE tenancies SET closed_at=$1 WHERE id=$2',[on+'T04:00:00Z',tid])};
const entries=async(tid:string)=>Object.fromEntries((await dep.view('tenant',tid)).deposit!.entries.map((e:any)=>[e.kind,e.amount]));
const sign=async(tid:string)=>{await agr.write('landlord',tid,defaults);for(const w of ['landlord','tenant']){const a=(await agr.view(w,tid)).agreement!;await agr.sign(w,a.id,{fullName:'Full '+w,sha256:a.sha256,agree:true})}};

test('a renewal needs the other person, then makes one linked tenancy from the next day',async()=>{
 const tid=await home();await pay.saveAccount('landlord',tid,{payeeName:'Aina Holdings'});for(const f of [()=>ren.view('outsider',tid),()=>ren.propose('outsider',tid,{endDate:'2027-12-31',rent:1})])await no(f,404);
 await no(()=>offer(tid,{endDate:'2027-01-01'}),422);const {id}=await offer(tid);await no(()=>offer(tid),409);await no(()=>ren.respond('landlord',id,{decision:'accept'}),403);await no(()=>ren.respond('outsider',id,{decision:'accept'}),404);await no(()=>ren.respond('tenant',id,{decision:'withdraw'}),403);
 const both=await Promise.all([1,2].map(()=>ren.respond('tenant',id,{decision:'accept'})));assert.equal(both[0].tenancyId,both[1].tenancyId);const v=await ren.view('tenant',tid);assert.deepEqual([v.next.start,v.next.last,v.next.rent,v.canPropose],['2027-01-01','2027-12-31',160000,false]);
 const next=both[0].tenancyId!;assert.equal((await ren.view('landlord',next)).previous!.id,tid);assert.equal((await pay.view('tenant',next)).account!.payee_name,'Aina Holdings');await no(()=>offer(tid),409);await no(()=>offer(next),409);
});
test('declined, withdrawn, overlapping, ending and long finished tenancies are handled',async()=>{
 const tid=await home();let r=await offer(tid);await ren.respond('tenant',r.id,{decision:'decline'});r=await offer(tid);await ren.respond('landlord',r.id,{decision:'withdraw'});await no(()=>ren.respond('tenant',r.id,{decision:'accept'}),409);
 r=await ren.propose('tenant',tid,{endDate:'2027-06-30',rent:1500});await home('2027-03-01','2027-08-31',true);await no(()=>ren.respond('landlord',r.id,{decision:'accept'}),409);assert.equal((await ren.view('tenant',tid)).next,null);
 const early=await home(),wait=await offer(early),p=await life.propose('tenant',early,{kind:'end_early',reason:'New job',endDate:'2026-11-30'});await life.respond('landlord',p.id,{decision:'accept'});await no(()=>ren.respond('tenant',wait.id,{decision:'accept'}),409);assert.equal((await ren.view('tenant',early)).pending,null);
 const late=await home();today='2027-01-31';await no(()=>offer(late),409);today='2027-01-30';await offer(late);
});
test('the held deposit moves to the new period once, with nothing new to pay in',async()=>{
 const tid=await home();await hold(tid);const next=await renew(tid);let d=(await dep.view('tenant',next)).deposit!;assert.deepEqual([d.status,d.waitsForLastPeriod,d.total],['agreed',true,300000]);await no(()=>dep.payIn('tenant',next),409);
 const j=new JourneyService(db.pg,clock);assert.ok(!(await j.notices('tenant')).some(s=>s.tenancyId===next&&/Pay in/.test(s.title)));assert.equal((await j.view('tenant',tid)).steps.find(s=>s.name==='Move-out record')!.state,'skipped');
 await finish(tid,'2026-12-31');today='2027-01-08';await Promise.all([1,2,3].map(()=>dep.view('tenant',next)));d=(await dep.view('tenant',next)).deposit!;assert.deepEqual([d.status,d.total,d.heldOn],['held',300000,'2027-01-08']);
 const old=await entries(tid);assert.equal(old.moved_on,300000);assert.equal(old.to_tenant,undefined);assert.ok(old.interest_tenant>0);assert.deepEqual(await entries(next),{moved_in:300000});
 await finish(next,'2027-12-31');await dep.waive('landlord',next);assert.equal((await entries(next)).to_tenant,300000);
});
test('a claim is settled first and only the rest moves; a cancelled renewal sends the deposit home',async()=>{
 const a=await home();await hold(a);const next=await renew(a);await finish(a,'2026-12-31');const {id}=await judge.open('landlord',a,{topic:'damage',item:'Door',amount:500,statement:'The bedroom door was broken.'});await judge.answer('tenant',id,{answer:'agree',text:'I broke it.'});today='2027-01-08';
 const d=(await dep.view('landlord',next)).deposit!;assert.deepEqual([d.status,d.total],['held',250000]);assert.equal((await entries(a)).to_landlord,50000);
 today='2026-11-05';const b=await home();await hold(b);const gone=await renew(b),p=await life.propose('tenant',gone,{kind:'cancel',reason:'Plans changed'});await life.respond('landlord',p.id,{decision:'accept'});assert.equal((await ren.view('tenant',b)).canPropose,true);
 const again=await renew(b);assert.equal((await dep.view('tenant',again)).deposit!.waitsForLastPeriod,true);const q=await life.propose('tenant',again,{kind:'cancel',reason:'Plans changed'});await life.respond('landlord',q.id,{decision:'accept'});await finish(b,'2026-12-31');await dep.waive('landlord',b);assert.equal((await entries(b)).to_tenant,300000);
});
test('a signed agreement changes only when both sign the same words, and rent cannot be changed this way',async()=>{
 const tid=await home(),change=(o={})=>({items:{pets:'yes'},extra:'',effectiveOn:'2026-11-10',fullName:'Full tenant',agree:true,...o});await no(()=>chg.propose('tenant',tid,change()),409);await sign(tid);
 for(const f of [()=>chg.view('outsider',tid),()=>chg.propose('outsider',tid,change())])await no(f,404);await no(()=>chg.propose('tenant',tid,change({items:{rent:1}})),422);await no(()=>chg.propose('tenant',tid,change({items:{pets:'ask'}})),422);await no(()=>chg.propose('tenant',tid,change({effectiveOn:'2026-11-04'})),422);await no(()=>chg.propose('tenant',tid,change({extra:'IC 900101-14-5678'})),422);
 const {id}=await chg.propose('tenant',tid,change());await no(()=>chg.propose('landlord',tid,change()),409);const v=await chg.view('landlord',tid);assert.ok(v.signed);if(!v.signed)return;assert.match(JSON.stringify(v.changes[0].body),/Pets: ask first becomes allowed/);assert.equal(v.options.pets,'ask');
 const yes={decision:'sign',fullName:'Full landlord',sha256:v.changes[0].sha256,agree:true};await no(()=>chg.respond('tenant',id,yes),403);await no(()=>chg.respond('outsider',id,yes),404);await no(()=>chg.pdf('outsider',id,true),404);await no(()=>chg.respond('landlord',id,{...yes,sha256:'0'.repeat(64)}),409);
 await chg.respond('landlord',id,yes);const w=await chg.view('tenant',tid);assert.ok(w.signed&&w.options.pets==='yes'&&w.changes[0].signatures.length===2);assert.equal((await chg.pdf('tenant',id,true)).bytes.subarray(0,5).toString(),'%PDF-');
 const next=await renew(tid);assert.equal((await agr.view('landlord',next)).options.pets,'yes');const second=await chg.propose('landlord',tid,change({items:{},extra:'The tenant may use the store room.',fullName:'Full landlord'}));assert.equal(second.number,2);await chg.respond('tenant',second.id,{decision:'decline'});
});
test('the same WhatsApp chat keeps working after a renewal',async()=>{
 today='2026-12-01';const tid=await home('2026-12-01','2026-12-31');await pay.saveAccount('landlord',tid,{payeeName:'Aina Holdings'});const w=new WhatsAppService(db.pg,pay),{code}=await pay.linkCode('tenant',tid) as any,say=async(x:object)=>w.receive({id:'m'+(++n),phone:'60123',...x} as any);await say({text:code});
 const r=await ren.propose('tenant',tid,{endDate:'2027-12-31',rent:1500});await ren.respond('landlord',r.id,{decision:'accept'});const next=(await ren.view('tenant',tid)).next.id,image=async()=>(await sharp({create:{width:40,height:40,channels:3,background:{r:++n%256,g:9,b:7}}}).png().toBuffer()).toString('base64');
 await say({image});today='2027-01-01';await say({image});assert.equal((await pay.view('tenant',tid)).slips.length,1);assert.equal((await pay.view('tenant',next)).slips.length,1);
});
