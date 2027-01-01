import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {malaysiaToday} from './dates';
import type {DatabasePort,QueryPort} from './db';
import {DomainError} from './domain';
import {ringgit} from './money-rules';
import type {NextStep} from './next-steps';
import {directNames,type DirectKind} from './offer-rules';
import {checkText} from './review-text';
import {partySQL,tenancyFor,type Tenancy} from './tenancy-access';
const kind=z.enum(['earnest','renovation']),on=z.string().date();
const input=z.discriminatedUnion('do',[z.object({do:z.literal('sent'),kind,on}).strict(),z.object({do:z.literal('received'),kind}).strict(),z.object({do:z.literal('not_received'),kind}).strict(),z.object({do:z.literal('return'),kind,kept:z.number().min(0).max(1e6).default(0),reason:z.string().trim().max(500).default('')}).strict(),z.object({do:z.literal('got_it'),kind}).strict()]);
/** Who may take each step, from which state, and where it leads. Nobody can confirm for the other person. */
const steps={sent:['tenant','due','sent','marked as paid'],received:['landlord','sent','received','received'],not_received:['landlord','sent','due','not received'],return:['landlord','received','returned','returned'],got_it:['tenant','returned','closed','settled']} as const;
type Do=keyof typeof steps;
type Row={kind:DirectKind,amount:number,status:string,sent:string|null,received:string|null,returned:string|null,closed:string|null,kept:number,reason:string};
type Agreed={signed:boolean,signBy:string|null,renovation:number};
/** Money paid straight from the tenant to the landlord. Each person records their own step. Rental Trust holds none of it. */
export class DirectDepositService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 private async agreed(tx:QueryPort,tid:string):Promise<Agreed>{const r=(await tx.query("SELECT EXISTS(SELECT 1 FROM agreements WHERE tenancy_id=$1 AND status='signed') signed,(SELECT to_char(sign_by,'YYYY-MM-DD') FROM offer_letters WHERE tenancy_id=$1 AND status='accepted') sign_by,COALESCE((SELECT (options->>'renovationDeposit')::numeric FROM agreements WHERE tenancy_id=$1 AND status='signed'),0)::float8 renovation",[tid])).rows[0];return {signed:r.signed,signBy:r.sign_by,renovation:Math.round(Number(r.renovation)*100)}}
 private async rows(tx:QueryPort,tid:string,a:Agreed):Promise<Row[]>{
  const rows:Row[]=(await tx.query("SELECT kind,amount_minor amount,status,to_char(sent_on,'YYYY-MM-DD') sent,to_char(received_on,'YYYY-MM-DD') received,to_char(returned_on,'YYYY-MM-DD') returned,to_char(closed_on,'YYYY-MM-DD') closed,kept_minor kept,reason FROM direct_deposits WHERE tenancy_id=$1 ORDER BY kind",[tid])).rows;
  // The signed agreement asks for it, so it is due even before anyone records a step.
  if(a.renovation&&!rows.some(r=>r.kind==='renovation'))rows.push({kind:'renovation',amount:a.renovation,status:'due',sent:null,received:null,returned:null,closed:null,kept:0,reason:''});return rows;
 }
 private can(r:Row,t:Tenancy,a:Agreed):Do[]{if(r.kind==='earnest'&&a.signed&&['received','returned','closed'].includes(r.status))return [];return (Object.keys(steps) as Do[]).filter(k=>steps[k][0]===t.side&&steps[k][1]===r.status&&!(t.cancelled&&k==='sent'))}
 async view(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),a=await this.agreed(this.db,tid),today=this.today();
  return {side:t.side,today,signBy:a.signed?null:a.signBy,deposits:(await this.rows(this.db,tid,a)).map(r=>({...r,name:directNames[r.kind],counted:r.kind==='earnest'&&a.signed&&r.status==='received',can:this.can(r,t,a),keepFrom:this.keepFrom(r,a)}))};
 }
 /** An earnest deposit can be kept only after the time to sign has passed. */
 private keepFrom(r:Row,a:Agreed){return r.kind==='earnest'?a.signBy:null}
 async act(actor:string,tid:string,body:unknown){
  const x=input.parse(body);return this.db.transaction(async tx=>{
   const t=await tenancyFor(tx,actor,tid,true),a=await this.agreed(tx,tid),today=this.today(),r=(await this.rows(tx,tid,a)).find(r=>r.kind===x.kind),[side,,to,said]=steps[x.do];if(!r)throw new DomainError(404,'No such deposit in this tenancy');
   if(side!==t.side)throw new DomainError(403,`The ${side} does this step`);if(!this.can(r,t,a).includes(x.do))throw new DomainError(409,'This deposit has moved on. Refresh and check it again.');
   let kept=r.kept,reason=r.reason;
   if(x.do==='sent'&&x.on>today)throw new DomainError(422,'The payment date cannot be in the future');
   if(x.do==='return'){kept=Math.round(x.kept*100);reason=x.reason;if(kept>r.amount)throw new DomainError(422,'You cannot keep more than was paid');if(kept&&reason.length<10)throw new DomainError(422,'Say what the kept amount is for');if(!kept)reason='';if(checkText(reason).fix.some(f=>/threat|IC number/.test(f)))throw new DomainError(422,'Leave out IC numbers and threats');
    const from=this.keepFrom(r,a);if(kept&&from&&today<=from)throw new DomainError(409,'Nothing can be kept before the time to sign has passed')}
   const date=x.do==='sent'?x.on:today,column=({sent:'sent_on',received:'received_on',return:'returned_on',got_it:'closed_on'} as Record<string,string>)[x.do];
   await tx.query('INSERT INTO direct_deposits(tenancy_id,kind,amount_minor) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[tid,x.kind,r.amount]);
   await tx.query(`UPDATE direct_deposits SET status=$3,kept_minor=$4,reason=$5,${column?`${column}=$6`:'sent_on=$6'} WHERE tenancy_id=$1 AND kind=$2`,[tid,x.kind,to,kept,reason,column?date:null]);
   await tx.query('INSERT INTO events(id,tenancy_id,actor_id,action,detail) VALUES($1,$2,$3,$4,$5)',[randomUUID(),tid,actor,`${directNames[x.kind]} ${said}`,`${ringgit(r.amount)}${kept&&x.do==='return'?`, ${ringgit(kept)} kept: ${reason}`:''}.`.replace(/\.\.$/,'.')]);return {status:to};
  });
 }
 async notices(actor:string):Promise<NextStep[]>{
  const today=this.today(),rows=(await this.db.query(`SELECT t.id,p.label,t.creator_id=$1 landlord,to_char(l.sign_by,'YYYY-MM-DD') sign_by,(SELECT a.status FROM agreements a WHERE a.tenancy_id=t.id AND a.status IN ('offered','signed')) agreement FROM tenancies t JOIN properties p ON p.id=t.property_id LEFT JOIN offer_letters l ON l.tenancy_id=t.id AND l.status='accepted' WHERE ${partySQL('$1')} AND t.status IN ('mutually_confirmed','ending') AND (l.id IS NOT NULL OR EXISTS(SELECT 1 FROM agreements a WHERE a.tenancy_id=t.id AND a.status='signed' AND (a.options->>'renovationDeposit')::numeric>0))`,[actor])).rows,out:NextStep[]=[];
  for(const r of rows){const t=await tenancyFor(this.db,actor,r.id),a=await this.agreed(this.db,r.id),add=(page:string,title:string,due?:string)=>out.push({kind:'response',workspace:r.landlord?'manager':'tenant',page,tenancyId:r.id,title,detail:r.label,...(due?{due}:{})});
   for(const d of await this.rows(this.db,r.id,a)){const name=directNames[d.kind].toLowerCase(),can=this.can(d,t,a);if(can.includes('sent'))add('Deposit',`Pay the ${name}`);if(can.includes('received'))add('Deposit',`Check that the ${name} arrived`);if(can.includes('got_it'))add('Deposit',`Check the returned ${name}`);if(d.kind==='earnest'&&can.includes('return')&&r.sign_by<today)add('Deposit','Settle the earnest deposit')}
   if(r.landlord&&r.sign_by&&!r.agreement)add('Agreements','Write the tenancy agreement',r.sign_by)}
  return out;
 }
}
