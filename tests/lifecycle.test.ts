import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/db';
import {malaysiaToday} from '../server/dates';
import {RentalService} from '../server/domain';
import {EvidenceService} from '../server/evidence';
import {HandoverService} from '../server/handover';
import {LifecycleService} from '../server/lifecycle';
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,life:LifecycleService,today='2027-06-01';
const people=['landlord','tenant','second','outsider'].map(id=>({id,email:`${id}@example.invalid`,emailVerified:true})),[landlord,tenant,second,outsider]=people;
before(async()=>{db=await openDatabase();svc=new RentalService(db.pg,'http://localhost:5199',undefined,()=>today);life=new LifecycleService(db.pg,()=>today);for(const u of people)await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$1,$2,true,now(),now())',[u.id,u.email])});
beforeEach(()=>{today='2027-06-01'});after(()=>db.pg.close());
const property=async()=>(await svc.createProperty('landlord',{label:'Lifecycle home',address:'5 Jalan Kitar, Kuala Lumpur',kind:'Apartment',role:'owner'})).id;
const draft=async(propertyId:string,startDate='2027-01-01',endDate='2027-12-31')=>svc.createTenancy('landlord',{propertyId,startDate,endDate,rent:1500});
async function invite(tid:string,to=tenant){const i=await svc.invite('landlord',tid,{email:to.email});return (decision='accept')=>svc.respond(to,i.id,{token:new URL(i.link).hash.slice(1),decision})}
async function confirmed(start?:string,end?:string,pid?:string){pid??=await property();const t=await draft(pid,start,end);await (await invite(t.id))();return {tid:t.id,pid}}
const view=async(tid:string,who=landlord)=>(await svc.dashboard(who)).tenancies.find((t:any)=>t.id===tid) as any;
const events=async(tid:string,who:typeof landlord)=>(await svc.dashboard(who)).events.filter((e:any)=>e.tenancy_id===tid).map((e:any)=>e.action);
const early={kind:'end_early',endDate:'2027-07-31',reason:'Moving for work'};

test('today follows Malaysia time, not the computer or UTC',()=>{assert.equal(malaysiaToday(new Date('2027-05-31T15:59:59Z')),'2027-05-31');assert.equal(malaysiaToday(new Date('2027-05-31T16:00:00Z')),'2027-06-01')});
test('upcoming, active and ended are calculated from the dates and never stored',async()=>{
 const {tid}=await confirmed();for(const [d,phase] of [['2026-12-31','upcoming'],['2027-01-01','active'],['2027-12-31','active'],['2028-01-01','term_ended']]){today=d;assert.equal((await view(tid)).phase,phase);assert.equal((await view(tid)).status,'mutually_confirmed')}
});
test('only the creator edits a draft, a pending invitation blocks it, and the version rises',async()=>{
 const t=await draft(await property()),terms={startDate:'2027-02-01',endDate:'2028-01-31',rent:1700};
 await assert.rejects(()=>life.editTerms('outsider',t.id,terms),/not available/);await assert.rejects(()=>life.editTerms('landlord',t.id,{...terms,endDate:'2027-01-01'}),/End date/);
 const accept=await invite(t.id);await assert.rejects(()=>life.editTerms('landlord',t.id,terms),/Revoke/);await svc.revoke('landlord',t.id);
 assert.equal((await life.editTerms('landlord',t.id,terms)).version,2);assert.equal((await view(t.id)).rent_minor,170000);await assert.rejects(()=>accept(),/no longer pending/);
 await (await invite(t.id))();await assert.rejects(()=>life.editTerms('landlord',t.id,terms),/cannot be edited/);await assert.rejects(()=>life.editTerms('tenant',t.id,terms),/Only the person/);
});
test('cancelling a draft is immediate and revokes its invitation',async()=>{
 const t=await draft(await property()),accept=await invite(t.id);await assert.rejects(()=>life.cancelDraft('outsider',t.id),/not available/);await life.cancelDraft('landlord',t.id);
 assert.equal((await view(t.id)).status,'cancelled');await assert.rejects(()=>accept(),/no longer pending/);await assert.rejects(()=>svc.invite('landlord',t.id,{email:tenant.email}),/closed/);assert.equal((await life.cancelDraft('landlord',t.id) as any).replayed,true);
});
test('a confirmed tenancy is cancelled before its start only when both people agree',async()=>{
 const {tid}=await confirmed('2027-08-01','2028-07-31');await assert.rejects(()=>life.cancelDraft('landlord',tid),/must agree/);
 const ask=await life.propose('tenant',tid,{kind:'cancel',reason:'Plans changed'});assert.equal((await view(tid)).status,'mutually_confirmed');
 await assert.rejects(()=>life.respond('tenant',ask.id,{decision:'accept'}),/other person/);await assert.rejects(()=>life.respond('outsider',ask.id,{decision:'accept'}),/not available/);await assert.rejects(()=>life.withdraw('landlord',ask.id),/Only the person/);
 await life.respond('landlord',ask.id,{decision:'accept'});assert.equal((await view(tid)).status,'cancelled');assert.equal((await life.respond('landlord',ask.id,{decision:'accept'}) as any).replayed,true);
 for(const who of [landlord,tenant])assert.ok((await events(tid,who)).includes('Tenancy cancelled by both people'));
});
test('a cancellation cannot be requested or accepted once the tenancy has started',async()=>{
 const {tid}=await confirmed('2027-06-10','2028-06-09');const ask=await life.propose('landlord',tid,{kind:'cancel',reason:'Repairs needed'});today='2027-06-10';
 await assert.rejects(()=>life.respond('tenant',ask.id,{decision:'accept'}),/has started/);assert.equal((await view(tid)).proposal,null);await assert.rejects(()=>life.propose('tenant',tid,{kind:'cancel',reason:'Too late now'}),/has started/);
 // The overtaken request does not block a new one.
 await life.propose('tenant',tid,early);assert.equal((await view(tid)).proposal.kind,'end_early');
});
test('ending early needs a valid date, a reason and the other person',async()=>{
 const {tid}=await confirmed();for(const bad of [{...early,endDate:'2027-12-31'},{...early,endDate:'2026-12-31'},{...early,reason:''}])await assert.rejects(()=>life.propose('tenant',tid,bad));await assert.rejects(()=>life.propose('outsider',tid,early),/not available/);
 const no=await life.propose('tenant',tid,early);await assert.rejects(()=>life.propose('landlord',tid,early),/already awaiting/);await life.respond('landlord',no.id,{decision:'decline',note:'Please stay until August'});assert.equal((await view(tid)).status,'mutually_confirmed');
 const gone=await life.propose('tenant',tid,early);await life.withdraw('tenant',gone.id);await assert.rejects(()=>life.respond('landlord',gone.id,{decision:'accept'}),/no longer/);
 const yes=await life.propose('landlord',tid,early);await life.respond('tenant',yes.id,{decision:'accept'});const t=await view(tid);assert.equal(t.status,'ending');assert.equal(new Date(t.last_date).toISOString().slice(0,10).slice(0,7),'2027-07');
 await assert.rejects(()=>life.propose('tenant',tid,early),/already agreed/);
});
test('completion waits for the end date and for the other person',async()=>{
 const {tid}=await confirmed();await life.respond('landlord',(await life.propose('tenant',tid,early)).id,{decision:'accept'});today='2027-07-30';await assert.rejects(()=>life.propose('tenant',tid,{kind:'complete'}),/on or after 31 Jul 2027/);
 today='2027-07-31';const ask=await life.propose('tenant',tid,{kind:'complete'});await assert.rejects(()=>life.respond('tenant',ask.id,{decision:'accept'}),/other person/);assert.equal((await view(tid)).status,'ending');
 today='2027-09-01';assert.equal((await view(tid)).phase,'term_ended');await life.respond('landlord',ask.id,{decision:'accept'});assert.equal((await view(tid)).phase,'completed');await assert.rejects(()=>life.propose('tenant',tid,{kind:'complete'}),/Only a confirmed/);
});
test('a disagreement is separate, changes no access, and only its author resolves it',async()=>{
 const {tid}=await confirmed(),reason='The parking bay was not provided.';await assert.rejects(()=>life.openDispute('tenant',tid,{reason:'no'}),/Describe/);await assert.rejects(()=>life.openDispute('outsider',tid,{reason}),/not available/);await assert.rejects(async()=>life.openDispute('landlord',(await draft(await property())).id,{reason}),/both people confirmed/);
 const d=await life.openDispute('tenant',tid,{reason});await life.openDispute('landlord',tid,{reason});await assert.rejects(()=>life.openDispute('tenant',tid,{reason}),/already have/);
 assert.equal((await view(tid)).status,'mutually_confirmed');assert.equal((await view(tid)).disputes.length,2);await new EvidenceService(db.pg).list('tenant',tid);
 await assert.rejects(()=>life.resolveDispute('landlord',d.id,{}),/Only the person/);await assert.rejects(()=>life.resolveDispute('outsider',d.id,{}),/not available/);await life.resolveDispute('tenant',d.id,{});assert.equal((await view(tid)).disputes.filter((x:any)=>x.status==='open').length,1);
});
test('a second tenancy for the same days is refused with a neutral message; drafts only warn',async()=>{
 const {pid}=await confirmed('2027-01-01','2027-12-31');const t=await draft(pid,'2027-12-31','2028-12-30');assert.equal(t.overlapWarning,true);assert.equal((await view(t.id)).overlap_warning,true);const accept=await invite(t.id,second);
 await assert.rejects(()=>accept(),(e:any)=>e.status===409&&/cannot be confirmed for these dates/.test(e.message)&&!/tenant@|another/i.test(e.message));assert.equal((await view(t.id)).status,'invitation_sent');assert.equal((await accept('decline')).status,'declined');
 const later=await draft(pid,'2028-01-01','2028-12-31');assert.equal(later.overlapWarning,false);await (await invite(later.id,second))();
});
test('an agreed early end frees the days after it, and a cancelled tenancy frees them all',async()=>{
 const {tid,pid}=await confirmed();const next=await draft(pid,'2027-08-01','2028-07-31');const accept=await invite(next.id,second);await assert.rejects(()=>accept(),/cannot be confirmed/);
 await life.respond('landlord',(await life.propose('tenant',tid,early)).id,{decision:'accept'});assert.equal((await accept()).status,'accepted');
 await life.respond('second',(await life.propose('landlord',next.id,{kind:'cancel',reason:'Both agreed to stop'})).id,{decision:'accept'});await (await invite((await draft(pid,'2027-09-01','2028-08-31')).id))();
});
test('files and handovers stay readable after completion; only a move-out record can be added',async()=>{
 const {tid}=await confirmed('2026-01-01','2026-06-30'),files=new EvidenceService(db.pg),rooms=new HandoverService(db.pg);const file=(n:string)=>({kind:'agreement',filename:'a.txt',contentBase64:Buffer.from(n).toString('base64'),syntheticOnly:true}),items=[{kind:'keys',label:'Front door',quantity:2,note:''}];
 await files.upload('landlord',tid,file('Synthetic agreement'));const move=await rooms.create('landlord',tid,{phase:'move_in',observedOn:'2026-01-01',items,syntheticOnly:true});
 await life.respond('landlord',(await life.propose('tenant',tid,{kind:'complete'})).id,{decision:'accept'});
 assert.equal((await files.list('tenant',tid)).documents.length,1);assert.equal((await rooms.list('tenant',tid)).reports.length,1);await assert.rejects(()=>files.upload('landlord',tid,file('Late file')),/closed/);await assert.rejects(()=>rooms.create('tenant',tid,{phase:'move_in',observedOn:'2026-01-02',items,syntheticOnly:true}),/Only a move-out/);
 await rooms.create('tenant',tid,{phase:'move_out',observedOn:'2026-06-30',baselineId:move.id,items,syntheticOnly:true});await assert.rejects(()=>files.list('outsider',tid),/not available/);
});
test('a cancelled draft never becomes a shared record',async()=>{const t=await draft(await property());await life.cancelDraft('landlord',t.id);await assert.rejects(()=>new EvidenceService(db.pg).list('landlord',t.id),/Confirm the tenancy/);await assert.rejects(()=>new HandoverService(db.pg).list('landlord',t.id),/Confirm the tenancy/)});
test('Overview lists what each person must answer, and nothing for outsiders',async()=>{
 const steps=async(who:typeof landlord,tid:string)=>(await svc.dashboard(who)).nextSteps.filter(s=>s.tenancyId===tid).map(s=>s.title);
 const {tid}=await confirmed('2027-01-01','2027-07-15');assert.deepEqual(await steps(tenant,tid),['Record the condition at move-in','Tenancy ends in 44 days']);
 await new HandoverService(db.pg).create('landlord',tid,{phase:'move_in',observedOn:'2026-01-01',items:[{kind:'keys',label:'Door',quantity:1,note:''}],syntheticOnly:true});assert.deepEqual((await steps(tenant,tid)).filter(s=>/move-in/.test(s)),['Check the move-in record']);assert.ok(!(await steps(landlord,tid)).includes('Check the move-in record'));
 await new EvidenceService(db.pg).upload('tenant',tid,{kind:'agreement',filename:'a.txt',contentBase64:Buffer.from('Synthetic').toString('base64'),syntheticOnly:true});assert.ok((await steps(landlord,tid)).includes('Respond to a shared file'));
 today='2027-07-16';assert.ok((await steps(landlord,tid)).some(s=>s.startsWith('The term has ended')));await life.propose('tenant',tid,{kind:'complete'});assert.ok((await steps(landlord,tid)).includes('Confirm that this tenancy is complete'));assert.ok(!(await steps(tenant,tid)).some(s=>s.startsWith('The term has ended')));assert.equal((await svc.dashboard(outsider)).nextSteps.length,0);
});
