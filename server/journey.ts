import type {DatabasePort} from './db';
import {malaysiaToday} from './dates';
import type {NextStep} from './next-steps';
import {moveInFor} from './handover';
import {ringgit} from './money-rules';
import {rentFor} from './payments';
import {partySQL,tenancyFor} from './tenancy-access';
type State='done'|'now'|'later'|'skipped';
/** One line of steps from confirmation to reviews, worked out from saved records. */
export class JourneyService{
 constructor(private db:DatabasePort,private today:()=>string=malaysiaToday){}
 async view(actor:string,tid:string){
  const t=await tenancyFor(this.db,actor,tid),today=this.today(),has=async(sql:string)=>(await this.db.query(sql,[tid])).rows[0];
  const [ag,d,moveIn,moveOut,rent,cases,reviews,renewed]=await Promise.all([has("SELECT a.status,a.change_note,(SELECT count(*)::int FROM agreement_signatures g WHERE g.agreement_id=a.id) n,(SELECT s.status FROM stampings s WHERE s.agreement_id=a.id) stamp,to_char(a.signed_on+30,'YYYY-MM-DD') by FROM agreements a WHERE a.tenancy_id=$1 AND a.status IN ('offered','signed')"),has("SELECT d.status,EXISTS(SELECT 1 FROM deposits o WHERE o.id=d.carried_from AND o.status='held') waits,EXISTS(SELECT 1 FROM deposits n JOIN deposit_entries e ON e.deposit_id=n.id AND e.kind='moved_in' WHERE n.carried_from=d.id) moved FROM deposits d WHERE d.tenancy_id=$1"),moveInFor(this.db,tid).then(h=>h&&this.recordState(h.id)),has("SELECT id FROM handovers WHERE tenancy_id=$1 AND phase='move_out' ORDER BY version DESC LIMIT 1").then(h=>h&&this.recordState(h.id)),rentFor(this.db,t,today),has("SELECT count(*)::int n FROM judge_cases WHERE tenancy_id=$1 AND status<>'closed'"),has('SELECT reviews_published_at p FROM tenancies WHERE id=$1'),has("SELECT 1 y FROM renewals r JOIN tenancies n ON n.id=r.new_tenancy_id WHERE r.tenancy_id=$1 AND n.status<>'cancelled'")]);
  const started=today>=t.start,done=t.status==='completed',held=['held','released'].includes(d?.status),paid=rent.months.filter(m=>m.state==='paid').length;
  const step=(name:string,page:string,detail:string,state:State)=>({name,page,detail,state});
  return {label:t.label,openCases:cases.n,steps:[
   step('Tenancy confirmed','Tenancies','Both people agreed to the terms','done'),
   step('Agreement signed','Agreements',ag?.status==='signed'?'Signed by both people':ag?.change_note?'A change was asked for':ag?ag.n?'Waiting for one signature':'Ready to read and sign':'Not written yet',ag?.status==='signed'?'done':done?'skipped':'now'),
   step('Agreement stamped','Agreements',ag?.stamp==='stamped'?'Certificate saved':ag?.stamp?'With the stamping agent':ag?.by?`Stamp by ${ag.by.split('-').reverse().join('/')}`:'After both people sign',ag?.stamp==='stamped'?'done':ag?.by?'now':done?'skipped':'later'),
   step('Deposit','Deposit',held?'Held safely by neither side':d?.waits?'Moves across from the last period':d?{proposed:'Waiting for the tenant',declined:'Declined',agreed:'Ready to pay in'}[d.status as string]||'':'Not set up',held?'done':done?'skipped':d?.waits?'later':'now'),
   step('Move-in record','Handover',moveIn||'Photograph each area before moving in',moveIn?'done':done?'skipped':'now'),
   step('Monthly rent','Payments',`${paid} of ${rent.months.length} months paid${rent.owed?`, ${ringgit(rent.owed)} due now`:''}`,paid===rent.months.length?'done':started||rent.months[0]?.state==='due'?'now':'later'),
   step('Move-out record','Handover',moveOut||(renewed?'Not needed, the tenant is staying':'Photograph the same places again'),moveOut?'done':done||renewed?'skipped':today>=t.last||t.status==='ending'?'now':'later'),
   step('Tenancy completed','Tenancies',done?'Confirmed by both people':'Both people confirm at the end',done?'done':today>t.last?'now':'later'),
   step('Deposit returned','Deposit',d?.moved?'Moved to the next period':d?.status==='released'?'Paid out':cases.n?`${cases.n} open ${cases.n===1?'case':'cases'}`:held?'After completion':'No deposit held here',d?.status==='released'?'done':held?done?'now':'later':done?'skipped':'later'),
   step('Reviews','Reviews',reviews.p?'Published':done?'Open for 14 days':'After completion',reviews.p?'done':done?'now':'later')]};
 }
 private async recordState(hid:string){const r=(await this.db.query("SELECT EXISTS(SELECT 1 FROM handover_locks l WHERE l.handover_id=h.id) locked,jsonb_array_length(h.items)>(SELECT count(DISTINCT r.item_id) FROM handover_responses r WHERE r.handover_id=h.id) open,EXISTS(SELECT 1 FROM (SELECT DISTINCT ON (r.item_id) r.response FROM handover_responses r WHERE r.handover_id=h.id ORDER BY r.item_id,r.created_at DESC,r.id DESC) z WHERE z.response='disputed') no FROM handovers h WHERE h.id=$1",[hid])).rows[0];return r.locked?'Accepted by both and locked':r.no?'Not agreed on every item yet':r.open?'Waiting for the other person to check it':'Saved'}
 async notices(actor:string):Promise<NextStep[]>{
  const today=this.today(),steps:NextStep[]=[];
  const rows=(await this.db.query(`SELECT t.id,p.label,t.status,t.creator_id=$1 landlord,to_char(t.closed_at AT TIME ZONE 'Asia/Kuala_Lumpur','YYYY-MM-DD') closed,d.status deposit,EXISTS(SELECT 1 FROM deposits o WHERE o.id=d.carried_from AND o.status='held') waits,EXISTS(SELECT 1 FROM renewals w WHERE w.tenancy_id=t.id AND w.status='pending' AND w.proposer_id<>$1) renewal,EXISTS(SELECT 1 FROM agreement_changes g WHERE g.agreement_id=ag.id AND g.status='pending' AND g.proposer_id<>$1) agreement_change,(SELECT json_agg(json_build_object('phase',h.phase,'mine',h.author_id=$1,'open',jsonb_array_length(h.items)>(SELECT count(DISTINCT q.item_id) FROM handover_responses q WHERE q.handover_id=h.id),'no',EXISTS(SELECT 1 FROM (SELECT DISTINCT ON (q.item_id) q.response FROM handover_responses q WHERE q.handover_id=h.id ORDER BY q.item_id,q.created_at DESC,q.id DESC) z WHERE z.response='disputed'))) FROM handovers h WHERE h.tenancy_id=t.id AND NOT EXISTS(SELECT 1 FROM handovers y WHERE y.tenancy_id=h.tenancy_id AND y.phase=h.phase AND y.version>h.version) AND NOT EXISTS(SELECT 1 FROM handover_locks l WHERE l.handover_id=h.id)) records,ag.status agreement,ag.change_note,(SELECT array_agg(g.side) FROM agreement_signatures g WHERE g.agreement_id=ag.id) signed,ag.options->>'dutyPayer' payer,to_char(ag.signed_on+30,'YYYY-MM-DD') stamp_by,(SELECT z.status FROM stampings z WHERE z.agreement_id=ag.id) stamp,(SELECT count(*)::int FROM payment_slips s WHERE s.tenancy_id=t.id AND s.status='needs_check') slips,(SELECT count(*)::int FROM judge_cases c WHERE c.tenancy_id=t.id AND c.other_id=$1 AND c.status='open' AND c.answer IS NULL) answers,(SELECT count(*)::int FROM judge_cases c WHERE c.tenancy_id=t.id AND c.status='finding' AND NOT CASE WHEN c.claimant_id=$1 THEN c.claimant_accepted ELSE c.other_accepted END) findings FROM tenancies t JOIN properties p ON p.id=t.property_id LEFT JOIN deposits d ON d.tenancy_id=t.id LEFT JOIN agreements ag ON ag.tenancy_id=t.id AND ag.status IN ('offered','signed') WHERE t.status IN ('mutually_confirmed','ending','completed') AND EXISTS(SELECT 1 FROM participants x WHERE x.tenancy_id=t.id) AND ${partySQL('$1')} ORDER BY t.start_date`,[actor])).rows;
  for(const r of rows){
   const add=(page:string,title:string,due?:string)=>steps.push({kind:'response',workspace:r.landlord?'manager':'tenant',page,tenancyId:r.id,title,detail:r.label,...(due?{due}:{})});
   const live=['mutually_confirmed','ending'].includes(r.status),mine=r.landlord?'landlord':'tenant';
   if(r.renewal&&r.status==='mutually_confirmed')add('Agreements','Answer the renewal offer');if(live&&r.agreement_change)add('Agreements','Read and sign a change to the agreement');
   for(const h of r.records||[])if(live||h.phase==='move_out'){const what=h.phase==='move_in'?'move-in':'move-out';if(!h.mine&&h.open)add('Handover',`Check the ${what} photos`);if(h.mine&&h.no)add('Handover',`See what they disagreed with in the ${what} record`)}
   if(live&&r.landlord&&r.change_note)add('Agreements','Answer the change your tenant asked for');else if(live&&r.agreement==='offered'&&!r.change_note&&!r.signed?.includes(mine))add('Agreements','Read and sign the agreement');
   if(r.agreement==='signed'&&(!r.stamp||r.stamp==='cancelled')&&(r.payer===mine||r.payer==='shared'))add('Agreements','Stamp the agreement',r.stamp_by);if(r.stamp==='awaiting_payment')add('Agreements','Pay for the stamping');
   if(r.landlord&&r.slips)add('Payments',r.slips===1?'Check a payment slip':`Check ${r.slips} payment slips`);if(r.answers)add('Chat','Answer a case');if(r.findings)add('Chat','Read a suggested outcome');
   if(!r.landlord&&r.deposit==='proposed'&&r.status==='mutually_confirmed')add('Deposit','Answer the deposit proposal');if(!r.landlord&&r.deposit==='agreed'&&!r.waits&&r.status!=='completed')add('Deposit','Pay in the deposit');if(r.landlord&&r.deposit==='held'&&r.status==='completed')add('Deposit','Release the deposit or open a case');
   if(!r.landlord&&r.status!=='completed'){const t=await tenancyFor(this.db,actor,r.id),next=(await rentFor(this.db,t,today)).months.find(m=>m.state!=='paid'&&m.state!=='upcoming');if(next)add('Payments',next.state==='due'?'Rent is due soon':'Rent is overdue',next.due)}
  }
  return steps;
 }
}
