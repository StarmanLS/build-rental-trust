import type {DatabasePort} from './db';
import {malaysiaToday} from './dates';
import type {NextStep} from './next-steps';
import {ringgit} from './money-rules';
import {rentFor} from './payments';
import {partySQL,tenancyFor} from './tenancy-access';
type State='done'|'now'|'later'|'skipped';
/** One line of steps from confirmation to reviews, worked out from saved records. */
export class JourneyService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 async view(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),today=this.today(),has=async(sql:string)=>(await this.db.query(sql,[tid])).rows[0];
  const [d,moveIn,moveOut,rent,cases,reviews]=await Promise.all([has('SELECT status FROM deposits WHERE tenancy_id=$1'),has("SELECT 1 y FROM handovers WHERE tenancy_id=$1 AND phase='move_in' LIMIT 1"),has("SELECT 1 y FROM handovers WHERE tenancy_id=$1 AND phase='move_out' LIMIT 1"),rentFor(this.db,t,today),has("SELECT count(*)::int n FROM judge_cases WHERE tenancy_id=$1 AND status<>'closed'"),has('SELECT reviews_published_at p FROM tenancies WHERE id=$1')]);
  const started=today>=t.start,done=t.status==='completed',held=['held','released'].includes(d?.status),paid=rent.months.filter(m=>m.state==='paid').length;
  const step=(name:string,page:string,detail:string,state:State)=>({name,page,detail,state});
  return {label:t.label,openCases:cases.n,steps:[
   step('Tenancy confirmed','Tenancies','Both people agreed to the terms','done'),
   step('Deposit','Deposit',held?'Held safely by neither side':d?{proposed:'Waiting for the tenant',declined:'Declined',agreed:'Ready to pay in'}[d.status as string]||'':'Not set up',held?'done':done?'skipped':'now'),
   step('Move-in record','Handover',moveIn?'Saved':'Record each room before moving in',moveIn?'done':done?'skipped':'now'),
   step('Monthly rent','Payments',`${paid} of ${rent.months.length} months paid${rent.owed?`, ${ringgit(rent.owed)} due now`:''}`,paid===rent.months.length?'done':started||rent.months[0]?.state==='due'?'now':'later'),
   step('Move-out record','Handover',moveOut?'Saved':'Compare each room with the move-in record',moveOut?'done':done?'skipped':today>=t.last||t.status==='ending'?'now':'later'),
   step('Tenancy completed','Tenancies',done?'Confirmed by both people':'Both people confirm at the end',done?'done':today>t.last?'now':'later'),
   step('Deposit returned','Deposit',d?.status==='released'?'Paid out':cases.n?`${cases.n} open ${cases.n===1?'case':'cases'}`:held?'After completion':'No deposit held here',d?.status==='released'?'done':held?done?'now':'later':done?'skipped':'later'),
   step('Reviews','Reviews',reviews.p?'Published':done?'Open for 14 days':'After completion',reviews.p?'done':done?'now':'later')]};
 }
 async notices(actor:string):Promise<NextStep[]>{
  const today=this.today(),steps:NextStep[]=[];
  const rows=(await this.db.query(`SELECT t.id,p.label,t.status,t.creator_id=$1 landlord,to_char(t.closed_at AT TIME ZONE 'Asia/Kuala_Lumpur','YYYY-MM-DD') closed,d.status deposit,(SELECT count(*)::int FROM payment_slips s WHERE s.tenancy_id=t.id AND s.status='needs_check') slips,(SELECT count(*)::int FROM judge_cases c WHERE c.tenancy_id=t.id AND c.other_id=$1 AND c.status='open' AND c.answer IS NULL) answers,(SELECT count(*)::int FROM judge_cases c WHERE c.tenancy_id=t.id AND c.status='finding' AND NOT CASE WHEN c.claimant_id=$1 THEN c.claimant_accepted ELSE c.other_accepted END) findings FROM tenancies t JOIN properties p ON p.id=t.property_id LEFT JOIN deposits d ON d.tenancy_id=t.id WHERE t.status IN ('mutually_confirmed','ending','completed') AND EXISTS(SELECT 1 FROM participants x WHERE x.tenancy_id=t.id) AND ${partySQL('$1')} ORDER BY t.start_date`,[actor])).rows;
  for(const r of rows){
   const add=(page:string,title:string,due?:string)=>steps.push({kind:'response',workspace:r.landlord?'manager':'tenant',page,tenancyId:r.id,title,detail:r.label,...(due?{due}:{})});
   if(r.landlord&&r.slips)add('Payments',r.slips===1?'Check a payment slip':`Check ${r.slips} payment slips`);if(r.answers)add('Chat','Answer a case');if(r.findings)add('Chat','Read a suggested outcome');
   if(!r.landlord&&r.deposit==='proposed'&&r.status==='mutually_confirmed')add('Deposit','Answer the deposit proposal');if(!r.landlord&&r.deposit==='agreed'&&r.status!=='completed')add('Deposit','Pay in the deposit');if(r.landlord&&r.deposit==='held'&&r.status==='completed')add('Deposit','Return the deposit or open a case');
   if(!r.landlord&&r.status!=='completed'){const t=await tenancyFor(this.db,actor,r.id),next=(await rentFor(this.db,t,today)).months.find(m=>m.state!=='paid'&&m.state!=='upcoming');if(next)add('Payments',next.state==='due'?'Rent is due soon':'Rent is overdue',next.due)}
  }
  return steps;
 }
}
