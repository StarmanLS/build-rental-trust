import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {openDatabase} from '../server/db';
import {RentalService} from '../server/domain';
import {HandoverService} from '../server/handover';
import {HomeRecordService} from '../server/home-record';
import {difference,homeTemplate} from '../server/home-template';
import {JourneyService} from '../server/journey';
import {JudgeService} from '../server/judge';
import {RenewalService} from '../server/renewals';
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,rec:HomeRecordService,hand:HandoverService,judge:JudgeService,today='',n=0;
const clock=()=>today,people=['landlord','tenant','outsider','reviewer'].map(id=>({id,email:`${id}@example.invalid`,emailVerified:true}));
before(async()=>{db=await openDatabase();svc=new RentalService(db.pg,'http://localhost:5199',undefined,clock);rec=new HomeRecordService(db.pg,clock);hand=new HandoverService(db.pg);judge=new JudgeService(db.pg,clock,async()=>({amount:30000,paidOn:null,reference:null,text:'',confidence:90,failed:false,by:'test'}));
 for(const u of people)await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[u.id,'Name '+u.id,u.email]);await db.pg.query("INSERT INTO reviewer_grants(user_id,granted_by) VALUES('reviewer','test')").catch(()=>db.pg.query("INSERT INTO reviewer_grants(user_id) VALUES('reviewer')"))});
beforeEach(()=>{today='2026-06-01'});after(()=>db.pg.close());
let property='';
async function home(reuse=false){
 if(!reuse)property=(await svc.createProperty('landlord',{label:'Unit '+(++n),address:'9 Jalan Contoh, Kuala Lumpur',kind:'Apartment',role:'owner'})).id;const t=await svc.createTenancy('landlord',{propertyId:property,startDate:reuse?'2027-06-01':'2026-06-01',endDate:reuse?'2028-05-31':'2027-05-31',rent:1500}),i=await svc.invite('landlord',t.id,{email:people[1].email});
 await svc.respond(people[1] as any,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});return t.id as string;
}
const snap=async()=>(await sharp({create:{width:60,height:40,channels:3,background:{r:n++%256,g:(n*7)%256,b:(n*31)%256}}}).png().toBuffer()).toString('base64');
const no=(f:()=>Promise<unknown>,status:number,words?:RegExp)=>assert.rejects(f,(e:any)=>(e.status===status||status===422&&e.name==='ZodError')&&(!words||words.test(e.message)));
const small={type:'room',bedrooms:0,bathrooms:0,furnished:'none',balcony:false,yard:false} as const;
const begin=async(who:string,tid:string,o:any={phase:'move_in',home:small})=>{await rec.start(who,tid,o);return (await rec.view(who,tid)).draft!};
async function fill(who:string,d:any,over:Record<string,any>={}){for(const i of d.items){if(i.kind!=='keys'&&!i.photos.length)await rec.change(who,d.id,{do:'photo',itemId:i.id,imageBase64:await snap()});await rec.change(who,d.id,{do:'set',itemId:i.id,...(i.kind==='condition'?{condition:'good'}:i.kind==='keys'?{quantity:2}:{reading:10}),...over[i.label]})}}
async function locked(tid:string,over={},first?:string){const d=await begin('landlord',tid);if(first){await rec.change('landlord',d.id,{do:'photo',itemId:d.items[0].id,imageBase64:first});d.items=(await rec.view('landlord',tid)).draft!.items}await fill('landlord',d,over);const r=await rec.share('landlord',d.id,{agree:true});assert.deepEqual(await hand.accept('tenant',r.id),{locked:true,left:0});return r.id as string}
test('the template follows the home and never repeats a label',()=>{
 const flat=homeTemplate({type:'apartment',bedrooms:3,bathrooms:2,furnished:'full',balcony:true,yard:true}),labels=flat.map(i=>i.kind+i.label.toLowerCase());assert.equal(new Set(labels).size,labels.length);
 assert.ok(flat.some(i=>i.label==='Bedroom 3: wardrobe')&&flat.some(i=>i.label==='Access cards')&&flat.some(i=>i.label==='Water'&&i.kind==='meter'));
 assert.ok(homeTemplate({type:'house',bedrooms:8,bathrooms:8,furnished:'full',balcony:true,yard:true}).length<=100);assert.ok(!homeTemplate({...small}).some(i=>i.label.startsWith('Kitchen')));
 assert.equal(difference({kind:'condition',condition:'good'},{kind:'condition',condition:'damaged'}),'worse');assert.equal(difference({kind:'keys',quantity:3},{kind:'keys',quantity:2}),'worse');
});
test('a draft is private, needs every photo and condition, and is sent once',async()=>{
 const tid=await home(),d=await begin('landlord',tid);await no(()=>rec.start('landlord',tid,{phase:'move_in',home:small}),409,/already started/);await no(()=>rec.start('outsider',tid,{phase:'move_in',home:small}),404);
 await no(()=>rec.share('landlord',d.id,{agree:true}),422,/Still needed: Room, door and lock \(photo and condition\)/);await no(()=>rec.change('tenant',d.id,{do:'remove',itemId:d.items[0].id}),404);
 const picture=await snap();await rec.change('landlord',d.id,{do:'photo',itemId:d.items[0].id,imageBase64:picture});await no(()=>rec.change('landlord',d.id,{do:'photo',itemId:d.items[1].id,imageBase64:picture}),409,/already in the record/);await no(()=>rec.change('landlord',d.id,{do:'photo',itemId:d.items[1].id,imageBase64:Buffer.from('not a photo').toString('base64')}),422);
 const photo=(await rec.view('landlord',tid)).draft!.items[0].photos[0];assert.equal(photo.by,'landlord');const jpeg=await rec.photo('landlord',photo.id);assert.equal((await sharp(jpeg).metadata()).format,'jpeg');await no(()=>rec.photo('tenant',photo.id),404);
 const seen=await rec.view('tenant',tid);assert.equal(seen.draft,null);assert.deepEqual(seen.preparing,['move-in']);assert.equal(seen.records.length,0);
 await rec.change('landlord',d.id,{do:'add',kind:'condition',area:'Room',place:'mirror'});await no(()=>rec.change('landlord',d.id,{do:'add',kind:'condition',area:'room',place:'Mirror'}),409);
 await fill('landlord',(await rec.view('landlord',tid)).draft);await no(()=>rec.share('landlord',d.id,{agree:false}),422);const both=await Promise.allSettled([1,2].map(()=>rec.share('landlord',d.id,{agree:true})));assert.equal(both.filter(r=>r.status==='fulfilled').length,1);
 const v=await rec.view('tenant',tid);assert.equal(v.records.length,1);assert.equal(v.records[0].items.length,d.items.length+1);await rec.photo('tenant',photo.id);await no(()=>rec.photo('outsider',photo.id),404);await no(()=>rec.photo('reviewer',photo.id),404);
});
test('deleting a draft deletes its photos; a shared photo cannot be deleted',async()=>{
 const tid=await home(),d=await begin('landlord',tid),count=async()=>Number((await db.pg.query('SELECT count(*) n FROM handover_photos WHERE tenancy_id=$1',[tid])).rows[0].n);
 await rec.change('landlord',d.id,{do:'photo',itemId:d.items[0].id,imageBase64:await snap()});await rec.change('landlord',d.id,{do:'photo',itemId:d.items[1].id,imageBase64:await snap()});await rec.change('landlord',d.id,{do:'remove',itemId:d.items[1].id});assert.equal(await count(),1);await rec.discard('landlord',d.id);assert.equal(await count(),0);
 await locked(tid);await assert.rejects(()=>db.pg.query('DELETE FROM handover_photos WHERE tenancy_id=$1',[tid]),/cannot be removed/);await assert.rejects(()=>db.pg.query("UPDATE handover_photos SET image_base64='x' WHERE tenancy_id=$1",[tid]),/cannot change/);
});
test('a disagreement with a photo stops the lock; a corrected version carries it and can be locked',async()=>{
 const tid=await home(),d=await begin('landlord',tid);await fill('landlord',d);const r=await rec.share('landlord',d.id,{agree:true}),items=(await rec.view('tenant',tid)).records[0].items,wall=items.find((i:any)=>i.label==='Room: walls and floor');
 const line=async(who:string)=>(await new JourneyService(db.pg,clock).view(who,tid)).steps.find(s=>s.name==='Move-in record')!;assert.deepEqual([(await line('tenant')).state,(await line('tenant')).detail,(await line('landlord')).detail],['now','Waiting for you to check it','Waiting for the other person to check it']);await no(()=>hand.accept('landlord',r.id),409);await no(()=>hand.accept('outsider',r.id),404);
 await hand.respond('tenant',r.id,{itemId:wall.id,response:'disputed',note:'There is a crack by the window',imageBase64:await snap()});assert.deepEqual(await hand.accept('tenant',r.id),{locked:false,left:1});assert.equal((await rec.view('landlord',tid)).records[0].lockedAt,null);
 assert.ok((await new JourneyService(db.pg,clock).notices('landlord')).some(s=>s.tenancyId===tid&&/disagreed/.test(s.title)));await no(()=>rec.start('tenant',tid,{phase:'move_in',from:'correction'}),409);
 const fix=await begin('landlord',tid,{phase:'move_in',from:'correction'}),same=fix.items.find((i:any)=>i.label===wall.label)!;assert.equal(same.said,'There is a crack by the window');assert.deepEqual(same.photos.map((p:any)=>p.by),['landlord','tenant']);
 await rec.change('landlord',fix.id,{do:'set',itemId:same.id,condition:'wear',note:'Crack by the window'});const next=await rec.share('landlord',fix.id,{agree:true});await no(()=>hand.accept('tenant',r.id),409,/newer version/);assert.equal((await hand.accept('tenant',next.id)).locked,true);
 const v=(await rec.view('tenant',tid)).records.find((x:any)=>x.id===next.id)!;assert.ok(v.lockedAt&&v.intact&&v.items.find((i:any)=>i.label===wall.label).condition==='wear');
});
test('a locked record cannot be answered, replaced or edited, even in the database',async()=>{
 const tid=await home(),id=await locked(tid),v=await rec.view('tenant',tid);assert.equal(v.canMoveIn,false);assert.equal(v.canMoveOut,true);
 await no(()=>hand.respond('tenant',id,{itemId:v.records[0].items[0].id,response:'disputed',note:'Changed my mind'}),409,/locked/);await no(()=>rec.start('landlord',tid,{phase:'move_in',home:small}),409,/locked/);
 await no(()=>hand.create('landlord',tid,{phase:'move_in',observedOn:'2026-06-01',syntheticOnly:true,items:[{kind:'keys',label:'Door',quantity:1,note:''}]}),409,/locked/);
 for(const q of ["UPDATE handovers SET items='[]' WHERE id=$1",'DELETE FROM handovers WHERE id=$1','DELETE FROM handover_responses WHERE handover_id=$1','DELETE FROM handover_locks WHERE handover_id=$1'])await assert.rejects(()=>db.pg.query(q,[id]),/cannot change/);
 // Two acceptances at the same moment make one lock.
 const t2=await home(),d=await begin('landlord',t2);await fill('landlord',d);const r=await rec.share('landlord',d.id,{agree:true}),done=await Promise.all([1,2,3].map(()=>hand.accept('tenant',r.id)));assert.ok(done.every(x=>x.locked));
});
test('silence is never acceptance',async()=>{const tid=await home(),d=await begin('landlord',tid);await fill('landlord',d);await rec.share('landlord',d.id,{agree:true});today='2027-05-31';assert.equal((await rec.view('landlord',tid)).records[0].lockedAt,null);assert.match((await new JourneyService(db.pg,clock).view('landlord',tid)).steps.find(s=>s.name==='Move-in record')!.detail,/Waiting for the other person/)});
test('move-out photographs the same places, refuses the old photo, and the pair reaches the case and its reviewer',async()=>{
 const tid=await home();await no(()=>rec.start('landlord',tid,{phase:'move_out'}),409,/no move-in/);const first=await snap();await locked(tid,{},first);const at=(await rec.view('landlord',tid)).records[0].items;today='2027-05-31';
 const d=await begin('landlord',tid,{phase:'move_out'});assert.deepEqual(d.items.map((i:any)=>i.label),at.map((i:any)=>i.label));assert.ok(d.items[0].before.photos.length&&!d.items[0].photos.length);
 await no(()=>rec.change('landlord',d.id,{do:'photo',itemId:d.items[0].id,imageBase64:first}),409,/move-in photo/);
 await fill('landlord',d,{'Room: walls and floor':{condition:'damaged',note:'Hole in the wall'}});const r=await rec.share('landlord',d.id,{agree:true});await hand.accept('tenant',r.id);
 await db.pg.query("UPDATE tenancies SET status='completed',closed_at='2027-05-31T04:00:00Z' WHERE id=$1",[tid]);
 assert.equal((await judge.chat('landlord',tid)).items[0],'Room: walls and floor');const {id}=await judge.open('landlord',tid,{topic:'damage',item:'room: Walls and floor',amount:300,statement:'The wall has a hole and needs repair.'});await judge.addFile('landlord',id,{imageBase64:await snap()});await judge.answer('tenant',id,{answer:'disagree',text:'It was a small mark only.'});
 const c=(await judge.chat('tenant',tid)).cases[0];assert.equal(c.finding.amount,30000);assert.ok(c.finding.reasons.some((x:string)=>x.startsWith('Photos of the same place')));assert.deepEqual([c.photos!.before.length,c.photos!.after.length],[1,1]);
 await no(()=>rec.photo('reviewer',c.photos!.before[0].id),404);await judge.respond('tenant',id,{response:'ask_person'});assert.equal((await judge.queue('reviewer')).find((x:any)=>x.id===id)!.photos!.after.length,1);await rec.photo('reviewer',c.photos!.before[0].id);await rec.photo('reviewer',c.photos!.after[0].id);
 await no(()=>rec.photo('reviewer',at[0].photos[0].id),404);
 const pdf=await rec.pdf('tenant',r.id,true);assert.equal(pdf.name,'move-out-record-v1.pdf');assert.equal(pdf.bytes.subarray(0,4).toString(),'%PDF');await no(()=>rec.pdf('outsider',r.id,true),404);
});
test('the move-in record follows a renewal, so move-out in the new period compares with the first day',async()=>{
 const tid=await home(),id=await locked(tid),ren=new RenewalService(db.pg,clock),o=await ren.propose('landlord',tid,{endDate:'2028-05-31',rent:1500}),next=(await ren.respond('tenant',o.id,{decision:'accept'})).tenancyId as string,v=await rec.view('tenant',next);
 assert.equal(v.records[0].id,id);assert.equal(v.records[0].fromEarlier,true);assert.equal(v.canMoveIn,false);assert.match((await new JourneyService(db.pg,clock).view('tenant',next)).steps.find(s=>s.name==='Move-in record')!.detail,/locked/);
 const d=await begin('tenant',next,{phase:'move_out'});await fill('tenant',d,{'Room: walls and floor':{condition:'damaged'}});const r=await rec.share('tenant',d.id,{agree:true});await hand.accept('landlord',r.id);
 await judge.open('landlord',next,{topic:'damage',item:'Room: walls and floor',amount:300,statement:'The wall has a hole and needs repair.'});assert.equal((await judge.chat('tenant',next)).cases[0].photos!.before.length,1);
});
test('the next tenancy of the same home can reuse the list, but not photos or notes',async()=>{
 const tid=await home();assert.equal((await rec.view('landlord',tid)).copyable,false);await locked(tid,{'Room keys':{note:'Private note'}});today='2027-06-02';await db.pg.query("UPDATE tenancies SET status='completed',closed_at='2027-05-31T04:00:00Z' WHERE id=$1",[tid]);
 const next=await home(true);assert.equal((await rec.view('landlord',next)).copyable,true);assert.equal((await rec.view('tenant',next)).copyable,false);await no(()=>rec.start('tenant',next,{phase:'move_in',from:'last_tenancy'}),404);
 const d=await begin('landlord',next,{phase:'move_in',from:'last_tenancy'});assert.ok(d.items.length&&d.items.every((i:any)=>!i.photos.length&&!i.note));
});
