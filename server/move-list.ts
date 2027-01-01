import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {useOf,type Options,type Use} from './agreement-text';
import {malaysiaToday} from './dates';
import type {DatabasePort,QueryPort} from './db';
import {DomainError} from './domain';
import {addDays} from './money-rules';
import {tenancyFor,type Tenancy} from './tenancy-access';
export type MoveTask={key:string,when:'in'|'out',who:'tenant'|'landlord',early?:boolean,title:string,hint:string};
/** What to sort out besides photos and keys. Steps that depend on the agreement appear only when the signed agreement says so. Keys are saved, so never rename one. */
export function moveTasks(use:Use,o:Partial<Options>):MoveTask[]{
 const shop=use==='business',own=o.bills==='tenant',fit=shop&&!!o.fitOutWeeks,out:MoveTask[]=[],add=(yes:boolean,t:MoveTask)=>{if(yes)out.push(t)};
 add(fit,{key:'plan',when:'in',who:'landlord',early:true,title:'Agree the fit-out plan',hint:'The building office may need to approve it too.'});
 add(fit,{key:'builder',when:'in',who:'tenant',early:true,title:'Choose a CIDB-registered contractor',hint:'Search the name on cims.cidb.gov.my.'});
 add(shop,{key:'papers',when:'in',who:'landlord',title:'Share the building papers',hint:'The council may ask for them with the licence.'});
 add(shop,{key:'licence',when:'in',who:'tenant',title:'Get the business and signboard licence',hint:'From the local council. Can take weeks.'});
 add(shop,{key:'fire',when:'in',who:'tenant',title:'Ask Bomba about fire safety',hint:'Some premises need a certificate before opening.'});
 add(own,{key:'power',when:'in',who:'tenant',title:'Put the electricity in the tenant’s name',hint:'On myTNB or at Kedai Tenaga.'});
 add(own,{key:'water',when:'in',who:'tenant',title:'Put the water in the tenant’s name',hint:'Ask the state water company.'});
 add(!shop,{key:'office',when:'in',who:'landlord',title:'Tell the building office who is moving in',hint:'For access cards and the lift, if there is one.'});
 add(shop&&o.reinstate==='original',{key:'restore',when:'out',who:'tenant',title:'Put the premises back as they were',hint:'Take out the fit-out before the last day.'});
 add(shop,{key:'licence_end',when:'out',who:'tenant',title:'Close the licence for this address',hint:'Tell the local council.'});
 add(true,{key:'bills',when:'out',who:'tenant',title:'Pay the final bills',hint:'Use the last meter readings.'});
 add(own,{key:'accounts_back',when:'out',who:'landlord',title:'Take the bill accounts back',hint:'Electricity and water.'});
 add(!shop,{key:'movers',when:'out',who:'tenant',title:'Book the movers with the building office',hint:'Some buildings need a form or a deposit.'});
 return out;
}
const input=z.object({task:z.string().max(30),done:z.boolean()}).strict();
/** A tick is one person’s own note. It proves nothing, so the page never calls it checked or verified. */
export class MoveListService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 private async tasks(tx:QueryPort,t:Tenancy){const r=(await tx.query("SELECT p.kind,(SELECT options FROM agreements WHERE tenancy_id=t.id AND status='signed') options FROM tenancies t JOIN properties p ON p.id=t.property_id WHERE t.id=$1",[t.id])).rows[0],o:Partial<Options>=r.options||{};return {o,tasks:moveTasks(useOf(r.kind),o)}}
 private open(t:Tenancy){return ['mutually_confirmed','ending'].includes(t.status)}
 async view(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),{o,tasks}=await this.tasks(this.db,t),today=this.today(),done=new Map((await this.db.query("SELECT task,to_char(done_on,'YYYY-MM-DD') done FROM move_tasks WHERE tenancy_id=$1",[tid])).rows.map(r=>[r.task,r.done as string]));
  const shown={in:today<=addDays(t.start,60),out:today>=addDays(t.last,-90)},by=(x:MoveTask)=>x.when==='out'?t.last:x.early?addDays(t.start,-7*(o.fitOutWeeks||0)):t.start;
  return {today,lists:this.open(t)?(['in','out'] as const).filter(w=>shown[w]).map(when=>({when,tasks:tasks.filter(x=>x.when===when).map(x=>({key:x.key,who:x.who,title:x.title,hint:x.hint,by:by(x),mine:x.who===t.side,doneOn:done.get(x.key)||null}))})).filter(l=>l.tasks.length):[]};
 }
 async mark(actor:string,tid:string,body:unknown){
  const x=input.parse(body);return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true);if(!this.open(t))throw new DomainError(409,'This tenancy has ended');
   const task=(await this.tasks(tx,t)).tasks.find(k=>k.key===x.task);if(!task)throw new DomainError(404,'This step is not in the list');if(task.who!==t.side)throw new DomainError(403,'The other person marks this step');
   if(!x.done){await tx.query('DELETE FROM move_tasks WHERE tenancy_id=$1 AND task=$2',[tid,x.task]);return {done:false}}
   const added=(await tx.query('INSERT INTO move_tasks(tenancy_id,task,done_by,done_on) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING task',[tid,x.task,actor,this.today()])).rows.length;
   if(added)await tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,'Moving step marked as done',task.title+'.']);
   return {done:true};
  });
 }
}
