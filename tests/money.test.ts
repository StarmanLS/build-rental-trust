import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import sharp from 'sharp';
import {openDatabase} from '../server/db';
import {RentalService} from '../server/domain';
import {DepositService} from '../server/deposits';
import {HandoverService} from '../server/handover';
import {JourneyService} from '../server/journey';
import {JudgeService} from '../server/judge';
import {addMonths,interest,rentMonths,rentOwed} from '../server/money-rules';
import {PaymentService} from '../server/payments';
import {ReviewService} from '../server/reviews';
import {topics} from '../server/review-questions';
import {parseSlip,readOnThisComputer,type Reading} from '../server/slip-reader';
import {exampleSlipSVG,loadWhatsAppConfig,WhatsAppGateway,WhatsAppService} from '../server/whatsapp';
import {assistantWith,loadAssistant} from '../server/ai/claude';
let db:Awaited<ReturnType<typeof openDatabase>>,svc:RentalService,pay:PaymentService,judge:JudgeService,dep:DepositService,hand:HandoverService,today='2026-01-05',next:Partial<Reading>={},n=0;
const people=['landlord','tenant','outsider','mod','agency'].map(id=>({id,email:`${id}@example.invalid`,emailVerified:true})),by=Object.fromEntries(people.map(p=>[p.id,p]));
const reading=():Reading=>({amount:150000,paidOn:today,reference:'FT'+String(++n).padStart(8,'0'),text:'Recipient AINA HOLDINGS',confidence:90,failed:false,by:'test',...next});
before(async()=>{
 db=await openDatabase();const t=()=>today;svc=new RentalService(db.pg,'http://localhost:5199',undefined,t);pay=new PaymentService(db.pg,t,async()=>reading());judge=new JudgeService(db.pg,t,async()=>reading());dep=new DepositService(db.pg,judge,t);hand=new HandoverService(db.pg);
 for(const u of people)await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[u.id,'Name '+u.id,u.email]);await db.pg.query("INSERT INTO reviewer_grants(user_id) VALUES('mod'),('landlord')");
});
beforeEach(()=>{today='2026-01-05';next={}});after(()=>db.pg.close());
const pic=async()=>(await sharp({create:{width:40,height:40,channels:3,background:{r:++n%256,g:(n>>8)%256,b:7}}}).png().toBuffer()).toString('base64');
async function home(){
 const p=await svc.createProperty('landlord',{label:'Unit '+(++n),address:'9 Jalan Contoh, Kuala Lumpur',kind:'Apartment',role:'owner'}),t=await svc.createTenancy('landlord',{propertyId:p.id,startDate:'2026-01-01',endDate:'2026-12-31',rent:1500}),i=await svc.invite('landlord',t.id,{email:by.tenant.email});
 await svc.respond(by.tenant as any,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});await pay.saveAccount('landlord',t.id,{payeeName:'Aina Holdings'});return t.id as string;
}
const finish=(tid:string,on='2026-12-31')=>db.pg.query("UPDATE tenancies SET status='completed',closed_at=$2::timestamptz WHERE id=$1",[tid,on+'T04:00:00Z']);
const slip=async(tid:string)=>pay.submit('tenant',tid,{imageBase64:await pic()});
const denied=(f:()=>Promise<unknown>)=>assert.rejects(f,(e:any)=>e.status===404||e.status===403);
const held=async(plan='1+1')=>{const tid=await home();await dep.propose('landlord',tid,{plan,agencyName:'Example Agency',agencyEmail:'agency@example.invalid'});await dep.respond('tenant',tid,{accept:true,plan});await dep.payIn('tenant',tid);return tid};
const room=(condition:string)=>({observedOn:'2026-01-01',syntheticOnly:true,items:[{kind:'condition',label:'Kitchen',condition,note:''}]});
async function record(tid:string,author:string,phase:string,condition:string,answer?:'acknowledged'|'disputed'){
 const base=phase==='move_out'?(await db.pg.query("SELECT id FROM handovers WHERE tenancy_id=$1 AND phase='move_in' ORDER BY version DESC LIMIT 1",[tid])).rows[0].id:null;
 const h=await hand.create(author,tid,{...room(condition),phase,...(base?{baselineId:base}:{})});if(answer){const items=(await db.pg.query('SELECT items FROM handovers WHERE id=$1',[h.id])).rows[0].items;await hand.respond(author==='tenant'?'landlord':'tenant',h.id,{itemId:items[0].id,response:answer,note:answer==='disputed'?'It was not like that':''})}
}
const openCase=async(tid:string,x:object={},who='landlord')=>(await judge.open(who,tid,{topic:'damage',item:'Kitchen',amount:800,statement:'The kitchen cabinet door is broken.',...x})).id as string;
const oneCase=async(tid:string,cid:string,who='tenant')=>(await judge.chat(who,tid)).cases.find(c=>c.id===cid)!;

test('rent months follow the start day, short months and part months',()=>{
 assert.equal(addMonths('2026-01-31',1),'2026-02-28');assert.equal(addMonths('2026-01-31',2),'2026-03-31');
 const m=rentMonths('2026-01-01','2026-03-15',310000,[{amount:310000,paidOn:'2026-01-03'},{amount:100000,paidOn:'2026-02-02'}],'2026-02-10');
 assert.deepEqual(m.map(x=>[x.due,x.amount,x.state,x.daysLate]),[['2026-01-01',310000,'paid',2],['2026-02-01',310000,'part',9],['2026-03-01',150000,'upcoming',0]]);assert.equal(rentOwed(m,'2026-02-10'),210000);
 assert.equal(interest(300000,1,'2026-01-01','2027-01-01'),3000);
});
test('rent can be paid every 2, 3, 6 or 12 months, and each payment covers its own range',()=>{
 const sum=(m:{amount:number}[])=>m.reduce((n,x)=>n+x.amount,0),q=rentMonths('2026-01-01','2026-12-31',180000,[{amount:540000,paidOn:'2026-01-16'}],'2026-04-03',3);
 assert.deepEqual(q.map(x=>[x.due,x.ends,x.amount,x.state,x.daysLate]),[['2026-01-01','2026-03-31',540000,'paid',15],['2026-04-01','2026-06-30',540000,'overdue',2],['2026-07-01','2026-09-30',540000,'upcoming',0],['2026-10-01','2026-12-31',540000,'upcoming',0]]);
 assert.equal(rentOwed(q,'2026-04-03'),540000);
 for(const every of [1,2,3,6,12])assert.equal(sum(rentMonths('2026-01-31','2027-03-15',180000,[],'2026-01-31',every)),sum(rentMonths('2026-01-31','2027-03-15',180000,[],'2026-01-31')),`${every}`);
 assert.deepEqual(rentMonths('2026-01-31','2026-07-30',100000,[],'2026-01-31',2).map(x=>[x.due,x.ends]),[['2026-01-31','2026-03-30'],['2026-03-31','2026-05-30'],['2026-05-31','2026-07-30']]);
});
test('slip text is read in Malaysian and bank formats, and unclear text is left empty',()=>{
 assert.deepEqual(parseSlip('Transfer successful\nAmount: RM 1,500.00\nDate 05/01/2026\nReference No: MBB12345678'),{amount:150000,paidOn:'2026-01-05',reference:'MBB12345678',failed:false});
 assert.deepEqual(parseSlip('Jumlah\nRM850.50\n3 Ogos 2026\nRujukan 9988776655'),{amount:85050,paidOn:'2026-08-03',reference:'9988776655',failed:false});
 assert.equal(parseSlip('RM 10.00\nRM 20.00').amount,null);assert.equal(parseSlip('Date 31/02/2026').paidOn,null);assert.equal(parseSlip('Transaction pending').failed,true);assert.equal(parseSlip('Transfer was unsuccessful').failed,true);
});
test('the reader on this computer reads a picture of a slip',async()=>{
 const png=await sharp(Buffer.from(exampleSlipSVG({amount:150000,paidOn:'2026-01-05',payee:'AINA HOLDINGS',last4:'4321',reference:'EX1234567890'}))).png().toBuffer(),r=await readOnThisComputer(png);
 assert.deepEqual([r.amount,r.paidOn,r.reference,r.failed],[150000,'2026-01-05','EX1234567890',false],r.text);assert.match(r.text,/AINA HOLDINGS/);
});
test('a clear slip counts towards rent and is not called received until the landlord says so',async()=>{
 const tid=await home(),s=await slip(tid);assert.equal(s.status,'matched');let v=await pay.view('tenant',tid);assert.equal(v.months[0].state,'paid');assert.equal(v.months[0].daysLate,4);assert.equal(v.slips[0].status,'matched');
 for(const who of ['outsider','mod'])for(const f of [()=>pay.view(who,tid),()=>pay.picture(who,s.id),()=>pay.answer(who,s.id,{received:true})])await denied(f);
 await denied(()=>pay.answer('tenant',s.id,{received:true}));await denied(()=>pay.submit('landlord',tid,{imageBase64:'aaaa'}));
 await assert.rejects(()=>pay.answer('landlord',s.id,{received:false}),/what you checked/);await pay.answer('landlord',s.id,{received:false,note:'Nothing arrived in the bank'});v=await pay.view('tenant',tid);assert.equal(v.months[0].state,'overdue');
 await pay.answer('landlord',s.id,{received:true});assert.equal((await pay.view('tenant',tid)).slips[0].status,'received');assert.equal((await pay.business('landlord','2026-01')).rows.find(r=>r.tenancyId===tid)!.state,'paid');assert.equal((await pay.business('outsider','2026-01')).rows.length,0);
});
test('doubtful slips wait for the landlord and never count by themselves',async()=>{
 const tid=await home(),cases:[Partial<Reading>,RegExp][]=[[{amount:null},/amount could not/],[{paidOn:null},/date could not/],[{paidOn:'2026-02-01'},/future/],[{reference:null},/reference could not/],[{text:'Recipient SOMEONE ELSE'},/does not match/],[{failed:true},/did not go through/],[{confidence:20},/hard to read/],[{amount:900000},/much higher/]];
 for(const [r,why] of cases){next=r;const s=await slip(tid);assert.equal(s.status,'needs_check');assert.match(s.reasons.join(' '),why)}
 assert.equal((await pay.view('tenant',tid)).paid,0);
 next={reference:'SAME-REF-0001'};assert.equal((await slip(tid)).status,'matched');const other=await home();assert.match((await slip(other)).reasons.join(' '),/already used/);
 next={};const same=await pic();await pay.submit('tenant',tid,{imageBase64:same});await assert.rejects(()=>pay.submit('tenant',tid,{imageBase64:same}),/already sent/);
 for(const bad of [Buffer.from('%PDF-1.7 not a picture').toString('base64'),Buffer.from([137,80,78,71,1,2,3]).toString('base64')])await assert.rejects(()=>pay.submit('tenant',tid,{imageBase64:bad}),(e:any)=>e.status===422);
 next={amount:null};const s=await slip(other);next={};await assert.rejects(()=>pay.answer('landlord',s.id,{received:true}),/amount and date/);await pay.answer('landlord',s.id,{received:true,amount:1500});assert.equal((await pay.view('tenant',other)).paid,150000);
});
test('WhatsApp links a phone once, records slips without a login and ignores repeats',async()=>{
 const tid=await home(),wa=new WhatsAppService(db.pg,pay),phone='test-1',img=await pic();
 assert.match((await wa.receive({id:'a1',phone,image:async()=>img}))!,/not linked/);assert.equal((await pay.view('tenant',tid)).slips.length,0);
 await assert.rejects(()=>pay.linkCode('landlord',tid));const {code}=await pay.linkCode('tenant',tid);assert.match((await wa.receive({id:'a2',phone,text:code.toLowerCase()}))!,/now linked/);assert.match((await wa.receive({id:'a3',phone:'test-2',text:code}))!,/expired or was already used/);
 assert.match((await wa.receive({id:'a4',phone,image:async()=>img}))!,/Slip recorded: RM 1,500\.00 paid on 5 Jan 2026/);assert.equal(await wa.receive({id:'a4',phone,image:async()=>img}),null);assert.match((await wa.receive({id:'a5',phone,image:async()=>img}))!,/already sent/);
 const v=await pay.view('tenant',tid);assert.equal(v.slips.length,1);assert.equal(v.slips[0].source,'whatsapp');assert.equal(v.whatsapp.linked,true);assert.match((await wa.receive({id:'a6',phone,text:'hello'}))!,/No rent is overdue/);
});
test('the real WhatsApp connection is off by default and checks every signature',async()=>{
 assert.equal(loadWhatsAppConfig({} as any),null);assert.throws(()=>loadWhatsAppConfig({WHATSAPP_APPROVED:'1'} as any),/WHATSAPP_APP_SECRET/);
 const tid=await home(),{code}=await pay.linkCode('tenant',tid),wa=new WhatsAppService(db.pg,pay),img=Buffer.from(await pic(),'base64'),calls:{url:string,auth:string,body?:any}[]=[];let mediaHost='lookaside.fbsbx.com';
 const send=(async(url:any,init:any)=>{calls.push({url:String(url),auth:init.headers.Authorization,body:init.body&&JSON.parse(init.body)});return String(url).includes(mediaHost)?new Response(img):new Response(JSON.stringify({url:`https://${mediaHost}/x`,file_size:img.length}))}) as typeof fetch;
 const gate=new WhatsAppGateway({verifyToken:'v',appSecret:'s',accessToken:'secret-key',phoneNumberId:'99',version:'v23.0'},wa,send);
 const deliver=(id:string,m:object,secret='s',to='99')=>{const raw=Buffer.from(JSON.stringify({entry:[{changes:[{value:{metadata:{phone_number_id:to},messages:[{id,from:'60120000000',...m}]}}]}]}));return gate.handle(raw,'sha256='+createHmac('sha256',secret).update(raw).digest('hex'))};
 assert.equal(gate.verify({'hub.mode':'subscribe','hub.verify_token':'v','hub.challenge':'42'}),'42');assert.equal(gate.verify({'hub.mode':'subscribe','hub.verify_token':'x'}),null);
 await assert.rejects(()=>deliver('b1',{type:'text',text:{body:code}},'wrong'),/Signature/);await assert.rejects(()=>gate.handle(Buffer.from('{}'),undefined),/Signature/);assert.equal(calls.length,0);
 await deliver('b1',{type:'text',text:{body:code}},'s','77');assert.equal(calls.length,0);
 await deliver('b1',{type:'text',text:{body:code}});await deliver('b2',{type:'image',image:{id:'m1'}});assert.match(calls.at(-1)!.body.text.body,/Slip recorded/);assert.equal((await pay.view('tenant',tid)).slips.length,1);
 mediaHost='evil.example';await assert.rejects(()=>deliver('b3',{type:'image',image:{id:'m2'}}),/Unexpected picture address/);assert.ok(!calls.some(c=>c.url.includes('evil.example')));
});
test('chat is private to the two people, stops abuse, and answers the last-month deposit trick once',async()=>{
 const tid=await home();for(const who of ['outsider','mod']){await denied(()=>judge.chat(who,tid));await denied(()=>judge.say(who,tid,{body:'hi'}))}
 for(const bad of ['I will hurt you','you idiot','bodoh betul','my ic 900101-14-5678'])await assert.rejects(()=>judge.say('tenant',tid,{body:bad}),/not sent/);
 await judge.say('tenant',tid,{body:'Can you use my deposit for the last two months rent?'});await judge.say('landlord',tid,{body:'No, please do not use the deposit as rent.'});
 const {messages}=await judge.chat('tenant',tid);assert.equal(messages.length,3);assert.equal(messages.filter(m=>m.judge).length,1);assert.match(messages.find(m=>m.judge)!.body,/deposit is not rent/);
});
test('the judge follows the records, not who complains',async()=>{
 const outcome=async(before:[string,string,any?],after:[string,string,any?],price:number|null,claimant='landlord')=>{
  const tid=await home();await record(tid,before[0],'move_in',before[1],before[2]);await record(tid,after[0],'move_out',after[1],after[2]);const cid=await openCase(tid);if(price!==null){next={amount:price};await judge.addFile('landlord',cid,{imageBase64:await pic()});next={}}
  await judge.answer('tenant',cid,{answer:'disagree',text:'I left it as I found it.'});return (await oneCase(tid,cid)).finding};
 assert.equal((await outcome(['landlord','good','acknowledged'],['landlord','damaged','acknowledged'],60000)).amount,60000);
 assert.equal((await outcome(['landlord','good','acknowledged'],['tenant','damaged'],90000)).amount,80000,'never above the claim');
 assert.equal((await outcome(['landlord','good','acknowledged'],['landlord','damaged','disputed'],60000)).amount,30000);
 const oneSided=await outcome(['landlord','good'],['landlord','damaged','disputed'],60000);assert.equal(oneSided.amount,0);assert.equal(oneSided.strength,'none');
 assert.equal((await outcome(['landlord','damaged'],['landlord','damaged'],60000)).amount,0);assert.equal((await outcome(['landlord','good','acknowledged'],['landlord','wear','acknowledged'],60000)).amount,0);
 assert.equal((await outcome(['landlord','good','acknowledged'],['landlord','damaged','acknowledged'],null)).amount,0,'a cost must be shown');
 const bare=await home(),cid=await openCase(bare);await judge.answer('tenant',cid,{answer:'disagree',text:'That is simply not true.'});const f=(await oneCase(bare,cid)).finding;assert.equal(f.amount,0);assert.ok(f.missing.length>=2);
});
test('repair costs need a receipt and an earlier message; unpaid rent follows the payment record',async()=>{
 const tid=await home();await assert.rejects(()=>openCase(tid,{topic:'rent'},'tenant'));await judge.say('tenant',tid,{body:'The water heater stopped working today.'});
 const cid=await openCase(tid,{topic:'repair',item:'Water heater',amount:250,statement:'I paid a plumber to fix it.'},'tenant');next={amount:25000};await judge.addFile('tenant',cid,{imageBase64:await pic()});next={};await judge.answer('landlord',cid,{answer:'disagree',text:'Nobody told me about it.'});
 const c=await oneCase(tid,cid);assert.equal(c.finding.amount,25000);assert.equal(c.finding.strength,'strong');
 today='2026-02-10';const rent=await openCase(tid,{topic:'rent',item:'Two months',amount:9000,statement:'Rent was not paid at all.'});await judge.answer('tenant',rent,{answer:'disagree',text:'I will pay it soon.'});assert.equal((await oneCase(tid,rent)).finding.amount,300000);
});
test('both must accept; new evidence resets it; silence and disagreement go forward',async()=>{
 const tid=await home();await record(tid,'landlord','move_in','good','acknowledged');await record(tid,'landlord','move_out','damaged','acknowledged');const cid=await openCase(tid);
 await denied(()=>judge.answer('landlord',cid,{answer:'agree'}));await denied(()=>judge.answer('outsider',cid,{answer:'agree'}));
 today='2026-01-08';assert.equal((await oneCase(tid,cid)).status,'open');today='2026-01-09';let c=await oneCase(tid,cid);assert.equal(c.status,'finding');assert.match(c.finding.reasons[0],/Silence is not agreement/);
 await judge.respond('landlord',cid,{response:'accept'});next={amount:50000};await judge.addFile('tenant',cid,{imageBase64:await pic()});next={};c=await oneCase(tid,cid,'landlord');assert.equal(c.iAccepted,false);
 await judge.respond('landlord',cid,{response:'accept'});await judge.respond('landlord',cid,{response:'accept'});assert.equal((await oneCase(tid,cid)).status,'finding','one person cannot accept for both');
 await denied(()=>judge.decide('mod',cid,{amount:1,reason:'Too early to decide this.'}).catch(e=>{throw e.status===409?{status:403}:e}));
 today='2026-01-17';assert.equal((await oneCase(tid,cid)).status,'person');assert.ok((await judge.queue('mod')).some(x=>x.id===cid));assert.ok(!(await judge.queue('landlord')).some(x=>x.id===cid),'a reviewer never judges their own case');
 await denied(()=>judge.decide('landlord',cid,{amount:800,reason:'I decide for myself.'}));await denied(()=>judge.queue('outsider'));await assert.rejects(()=>judge.decide('mod',cid,{amount:900,reason:'More than the claim.'}),/more than/);
 await judge.decide('mod',cid,{amount:400,reason:'The quotation covers half of it.'});c=await oneCase(tid,cid);assert.equal(c.final,40000);assert.equal(c.byPerson,true);
});
test('a deposit is agreed by both, cannot be spent as rent, and goes back in full with interest when nothing is claimed',async()=>{
 const tid=await home();await denied(()=>dep.propose('tenant',tid,{plan:'1+1'}));await dep.propose('landlord',tid,{plan:'1+1'});await assert.rejects(()=>dep.payIn('tenant',tid),/not ready/);await assert.rejects(()=>dep.respond('tenant',tid,{accept:true,plan:'2+0.5'}),/has changed/);
 await dep.propose('landlord',tid,{plan:'2+0.5',agencyName:'Example Agency',agencyEmail:'agency@example.invalid'});await denied(()=>dep.respond('landlord',tid,{accept:true,plan:'2+0.5'}));await dep.respond('tenant',tid,{accept:true,plan:'2+0.5'});await assert.rejects(()=>dep.propose('landlord',tid,{plan:'1+1'}),/already agreed/);await dep.payIn('tenant',tid);await assert.rejects(()=>dep.payIn('tenant',tid));
 for(const who of ['outsider','mod','agency'])await denied(()=>dep.view(who,tid));
 today='2026-12-31';assert.equal((await dep.view('tenant',tid)).deposit!.status,'held','unpaid rent never opens the deposit');await finish(tid);today='2027-01-05';let d=(await dep.view('tenant',tid)).deposit!;assert.equal(d.status,'held');assert.equal(d.canClaim,true);assert.equal(d.total,375000);assert.deepEqual(d.interest,{tenant:3750,landlord:3750,agency:3750,platform:3750});
 assert.equal((await dep.agency('agency'))[0].share,3750);assert.deepEqual(await dep.agency('outsider'),[]);assert.ok(!JSON.stringify(await dep.agency('agency')).includes('Name '));
 await denied(()=>dep.waive('tenant',tid));await dep.waive('landlord',tid);d=(await dep.view('tenant',tid)).deposit!;assert.equal(d.status,'released');const e=Object.fromEntries(d.entries.map((x:any)=>[x.kind,x.amount]));assert.equal(e.to_tenant,375000);assert.equal(e.to_landlord,0);await dep.settle(tid);assert.equal((await dep.view('tenant',tid)).deposit!.entries.length,7);
});
test('an open case holds the deposit; the decided amount goes to the landlord and the rest to the tenant',async()=>{
 const tid=await held();await record(tid,'landlord','move_in','good','acknowledged');await record(tid,'landlord','move_out','damaged','acknowledged');await finish(tid);today='2027-01-02';const cid=await openCase(tid);next={amount:60000};await judge.addFile('landlord',cid,{imageBase64:await pic()});next={};
 await judge.answer('tenant',cid,{answer:'disagree',text:'The hinge was loose before.'});today='2027-01-08';assert.equal((await dep.view('tenant',tid)).deposit!.status,'held');await assert.rejects(()=>openCase(tid,{topic:'cleaning',item:'Bathroom'}),/have passed/);
 for(const who of ['landlord','tenant'])await judge.respond(who,cid,{response:'accept'});const d=(await dep.view('tenant',tid)).deposit!,e=Object.fromEntries(d.entries.map((x:any)=>[x.kind,x.amount]));assert.equal(d.status,'released');assert.equal(e.to_landlord,60000);assert.equal(e.to_tenant,240000);
});
test('claims can never take more than the deposit, and simultaneous checks pay out once',async()=>{
 const tid=await held();await finish(tid);today='2027-01-02';for(const item of ['Kitchen','Bathroom']){const cid=await openCase(tid,{item,amount:2500});await judge.answer('tenant',cid,{answer:'agree'})}
 today='2027-01-08';await Promise.all([1,2,3,4].map(()=>dep.settle(tid)));const e=(await dep.view('landlord',tid)).deposit!.entries;assert.equal(e.length,7);assert.equal(e.find((x:any)=>x.kind==='to_landlord').amount,300000);assert.equal(e.find((x:any)=>x.kind==='to_tenant').amount,0);
});
test('the steps and reminders follow the records',async()=>{
 const tid=await home(),j=new JourneyService(db.pg,()=>today),state=async()=>Object.fromEntries((await j.view('tenant',tid)).steps.map(s=>[s.name,s.state]));await denied(()=>j.view('outsider',tid));
 assert.equal((await state()).Deposit,'now');await dep.propose('landlord',tid,{plan:'1+1'});assert.ok((await j.notices('tenant')).some(x=>x.tenancyId===tid&&/deposit proposal/.test(x.title)));assert.ok((await j.notices('tenant')).some(x=>x.tenancyId===tid&&x.title==='Rent is overdue'));
 await dep.respond('tenant',tid,{accept:true,plan:'1+1'});await dep.payIn('tenant',tid);assert.equal((await state()).Deposit,'done');await finish(tid);today='2027-01-20';await dep.settle(tid);assert.equal((await state())['Deposit returned'],'done');assert.equal((await j.notices('outsider')).length,0);
});
test('the area review is optional, stays hidden until both are out, and reaches the property page totals',async()=>{
 assert.equal(topics.property.length,15);assert.ok(topics.tenant.length>=10&&topics.tenant.length<15);const rev=new ReviewService(db.pg,()=>today),fill=(k:keyof typeof topics)=>Object.fromEntries(topics[k].map(([q])=>[q,4])),tid=await home();await finish(tid);today='2027-01-02';
 const person=(k:'landlord'|'tenant')=>({answers:fill(k),rentAgain:'yes',comment:''});await rev.submit('tenant',tid,{person:person('landlord'),property:{answers:fill('property'),comment:''},area:{answers:fill('area'),comment:'Near the train.'}});
 assert.ok(!(await rev.mine('landlord')).aboutMe.some((r:any)=>r.about==='area'));await rev.submit('landlord',tid,{person:person('tenant')});assert.equal((await rev.mine('landlord')).aboutMe.find((r:any)=>r.about==='area')!.comment,'Near the train.');
});
test('AI is off by default, cannot change an amount, and a conflict is left for a person',async()=>{
 assert.equal(loadAssistant({} as any).read,readOnThisComputer);assert.throws(()=>loadAssistant({AI_APPROVED:'1'} as any),/ANTHROPIC_API_KEY/);
 let answer:any,sent=0;const client={messages:{parse:async()=>{sent++;if(answer instanceof Error)throw answer;return {stop_reason:'end_turn',parsed_output:answer}}}} as any,base:Reading={amount:150000,paidOn:null,reference:'AB123456',text:'x',confidence:40,failed:false,by:'local'},png=Buffer.from('x');
 const ai=assistantWith(client,'m',async()=>({...base}));answer={amount:'1,500.00',paidOn:'2026-01-05',reference:'AB123456',recipient:'AINA HOLDINGS',failed:false};let r=await ai.read(png);assert.deepEqual([r.amount,r.paidOn],[150000,'2026-01-05']);
 answer={...answer,amount:'9500.00'};r=await ai.read(png);assert.equal(r.amount,null);answer=new Error('down');r=await ai.read(png);assert.equal(r.paidOn,null);assert.equal(await ai.explain({topic:'damage',item:'x',claimed:1,finding:{amount:0,strength:'none',reasons:[],missing:[]}}),null);
 sent=0;await assistantWith(client,'m',async()=>({...base,paidOn:'2026-01-05',confidence:90})).read(png);assert.equal(sent,0,'a readable slip is never sent out');
 const j=new JudgeService(db.pg,()=>today,async()=>reading(),async()=>'The full RM 800 is owed.'),tid=await home(),cid=await openCase(tid);await j.answer('tenant',cid,{answer:'disagree',text:'That is simply not true.'});const f=(await oneCase(tid,cid)).finding;assert.equal(f.amount,0);assert.equal(f.plain,'The full RM 800 is owed.');
});
