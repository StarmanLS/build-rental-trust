import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/db';
import {RentalService} from '../server/domain';
import {defaults} from '../server/agreement-text';
import {MoveListService,moveTasks} from '../server/move-list';
let db:Awaited<ReturnType<typeof openDatabase>>,home:string,shop:string,today='2027-01-10';const svc=()=>new MoveListService(db.pg,()=>today),names=(x:any)=>x.lists.flatMap((l:any)=>l.tasks.map((t:any)=>t.key));
before(async()=>{db=await openDatabase();const s=new RentalService(db.pg,'http://localhost:5199');for(const id of ['tenant','landlord','other'])await db.pg.query('INSERT INTO auth_user(id,name,email,email_verified,created_at,updated_at) VALUES($1,$1,$2,true,now(),now())',[id,`${id}@example.invalid`]);
 const make=async(kind:string)=>{const p=await s.createProperty('landlord',{label:kind,address:'1 Jalan Ipoh, Ipoh',kind,role:'owner'}),id=(await s.createTenancy('landlord',{propertyId:p.id,startDate:'2027-02-01',endDate:'2028-01-31',rent:1500})).id,i=await s.invite('landlord',id,{email:'tenant@example.invalid'});await s.respond({id:'tenant',email:'tenant@example.invalid',emailVerified:true} as any,i.id,{token:new URL(i.link).hash.slice(1),decision:'accept'});
  await db.pg.query("INSERT INTO agreements(id,tenancy_id,version,author_id,options,body,sha256,status,signed_on) VALUES(gen_random_uuid(),$1,1,'landlord',$2,$3,repeat('b',64),'signed','2027-01-05')",[id,JSON.stringify({...defaults,bills:'tenant',fitOutWeeks:2}),JSON.stringify({facts:{kind},clauses:[]})]);return id};
 home=await make('Apartment');shop=await make('Shop lot')});
after(()=>db.pg.close());
test('a shop has licence and building steps, a home does not, and accounts depend on who pays the bills',()=>{
 const keys=(use:any,o:any,when='in')=>moveTasks(use,o).filter(t=>t.when===when).map(t=>t.key);
 assert.deepEqual(keys('home',{bills:'tenant'}),['power','water','office']);assert.deepEqual(keys('home',{bills:'landlord'}),['office']);
 for(const k of ['papers','licence','fire','plan','builder'])assert.ok(keys('business',{fitOutWeeks:4}).includes(k));assert.ok(!keys('business',{fitOutWeeks:0}).includes('builder'));assert.ok(keys('business',{reinstate:'original'},'out').includes('restore'));
});
test('each person ticks only their own steps, and only the two people can see them',async()=>{
 const v=await svc().view('tenant',shop);assert.ok(names(v).includes('licence')&&!names(v).includes('restore'));assert.equal(v.lists[0].tasks.find((t:any)=>t.key==='builder')!.by,'2027-01-18');
 await svc().mark('tenant',shop,{task:'licence',done:true});await svc().mark('tenant',shop,{task:'licence',done:true});const t=(await svc().view('landlord',shop)).lists[0].tasks.find((t:any)=>t.key==='licence')!;assert.equal(t.doneOn,today);assert.equal(t.mine,false);
 await assert.rejects(svc().mark('landlord',shop,{task:'licence',done:false}),(e:any)=>e.status===403);await assert.rejects(svc().mark('tenant',home,{task:'licence',done:true}),(e:any)=>e.status===404);
 for(const f of [()=>svc().view('other',shop),()=>svc().mark('other',shop,{task:'licence',done:true})])await assert.rejects(f,(e:any)=>e.status===404);
 await svc().mark('tenant',shop,{task:'licence',done:false});assert.equal((await svc().view('tenant',shop)).lists[0].tasks.find((t:any)=>t.key==='licence')!.doneOn,null);
});
test('the move-out list opens 90 days before the last day, and nothing changes after the end',async()=>{
 today='2027-11-01';assert.deepEqual((await svc().view('tenant',home)).lists.map((l:any)=>l.when),[]);today='2027-11-02';assert.deepEqual((await svc().view('tenant',home)).lists.map((l:any)=>l.when),['out']);
 await db.pg.query("UPDATE tenancies SET status='completed' WHERE id=$1",[home]);await assert.rejects(svc().mark('tenant',home,{task:'bills',done:true}),(e:any)=>e.status===409);
});
