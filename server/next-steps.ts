import type {DatabasePort} from './db';
import {lapsedSQL,lastDay} from './lifecycle';
import {clock12,publicTitle} from './listing-guide';
export type NextStep={kind:'response'|'date'|'news',workspace:'tenant'|'manager'|'vendor',page:string,title:string,detail:string,tenancyId?:string,propertyId?:string,due?:string};
const START_NOTICE=14,END_NOTICE=60;
/**
 * What is waiting for this person, worked out by fixed rules from saved records each time the Overview opens.
 * No AI, no messages sent, and no assumption about anyone who has not answered.
 */
export async function nextSteps(db:DatabasePort,user:{id:string,email:string},today:string):Promise<NextStep[]>{
 const side="CASE WHEN t.creator_id=$1 THEN 'manager' ELSE 'tenant' END workspace",mine='(t.creator_id=$1 OR EXISTS(SELECT 1 FROM participants m WHERE m.tenancy_id=t.id AND m.user_id=$1))';
 const asked=`EXISTS(SELECT 1 FROM tenancy_proposals x WHERE x.tenancy_id=t.id AND x.status='pending' AND NOT ${lapsedSQL('$2')})`;
 const q=async(sql:string,params:unknown[]=[user.id])=>(await db.query(sql,params)).rows;
 const [requests,viewings,documents,handovers,dates,claims,visits]=await Promise.all([
  q(`SELECT x.kind,to_char(x.end_date,'YYYY-MM-DD') end_date,t.id tid,p.label,${side} FROM tenancy_proposals x JOIN tenancies t ON t.id=x.tenancy_id JOIN properties p ON p.id=t.property_id WHERE x.status='pending' AND x.proposer_id<>$1 AND ${mine} AND NOT ${lapsedSQL('$2')} ORDER BY x.created_at`,[user.id,today]),
  q("SELECT p.label FROM property_viewings v JOIN properties p ON p.id=v.property_id WHERE v.tenant_id=$1 AND v.status='reported' ORDER BY v.created_at"),
  q(`SELECT t.id tid,p.label,count(*) n,${side} FROM tenancy_documents d JOIN tenancies t ON t.id=d.tenancy_id JOIN properties p ON p.id=t.property_id WHERE d.uploader_id<>$1 AND d.file_state='text_only' AND ${mine} AND NOT EXISTS(SELECT 1 FROM document_responses r WHERE r.document_id=d.id AND r.user_id=$1) GROUP BY t.id,p.label ORDER BY p.label`),
  q(`SELECT t.id tid,p.label,h.phase,h.version,${side} FROM handovers h JOIN tenancies t ON t.id=h.tenancy_id JOIN properties p ON p.id=t.property_id WHERE h.author_id<>$1 AND ${mine} AND NOT EXISTS(SELECT 1 FROM handovers n WHERE n.tenancy_id=h.tenancy_id AND n.phase=h.phase AND n.version>h.version) AND jsonb_array_length(h.items)>(SELECT count(DISTINCT r.item_id) FROM handover_responses r WHERE r.handover_id=h.id AND r.user_id=$1) ORDER BY h.created_at`),
  q(`SELECT t.id tid,p.label,to_char(t.start_date,'YYYY-MM-DD') starts,to_char(${lastDay},'YYYY-MM-DD') ends,t.start_date-$2::date to_start,${lastDay}-$2::date to_end,${asked} asked,EXISTS(SELECT 1 FROM handovers h WHERE h.tenancy_id=t.id AND h.phase='move_in') moved_in,${side} FROM tenancies t JOIN properties p ON p.id=t.property_id WHERE t.status IN ('mutually_confirmed','ending') AND ${mine} ORDER BY ${lastDay}`,[user.id,today]),
  q("SELECT p.id pid,p.label,v.review_status,l.location_status FROM claims c JOIN properties p ON p.id=c.property_id JOIN property_verifications v ON v.property_id=p.id LEFT JOIN property_listings l ON l.property_id=p.id WHERE c.user_id=$1 AND (v.review_status='more_information_required' OR l.location_status IN ('rejected','correction_requested')) ORDER BY p.label"),
  q("SELECT p.label,p.kind,v.status,to_char(v.on_date,'YYYY-MM-DD') AS day,v.at_time,v.on_date-$2::date AS days,v.host_id=$1 AS host FROM visits v JOIN properties p ON p.id=v.property_id WHERE (v.status='asked' AND v.host_id=$1 AND v.on_date>=$2::date) OR (v.status='confirmed' AND (v.host_id=$1 AND v.host_said IS NULL OR v.tenant_id=$1 AND v.tenant_said IS NULL) AND v.on_date<=$2::date+3) ORDER BY v.on_date,v.at_time",[user.id,today])
 ]);
 const steps:NextStep[]=[];const days=(n:number)=>n===0?'today':n===1?'tomorrow':`in ${n} days`;
 for(const r of requests)steps.push({kind:'response',workspace:r.workspace,page:'Tenancies',tenancyId:r.tid,title:{cancel:'Respond to a cancellation request',end_early:'Respond to a proposed end date',complete:'Confirm that this tenancy is complete'}[r.kind as 'cancel'],detail:r.label,...(r.end_date?{due:r.end_date}:{})});
 for(const v of viewings)steps.push({kind:'response',workspace:'tenant',page:'My viewings',title:'Confirm or dispute a viewing',detail:v.label});
 for(const v of visits){const n=Number(v.days),at=clock12(v.at_time),where={workspace:v.host?'manager':'tenant',page:v.host?'Viewings':'My viewings',detail:v.host?v.label:publicTitle(v.label,v.kind)} as const;steps.push(v.status==='asked'?{kind:'response',...where,title:'Answer a request to visit',due:v.day}:n<0?{kind:'response',...where,title:'Say if the visit happened',due:v.day}:{kind:'date',...where,title:`Visit ${days(n)} at ${at}`,due:v.day})}
 for(const d of documents)steps.push({kind:'response',workspace:d.workspace,page:'Agreements',tenancyId:d.tid,title:Number(d.n)===1?'Respond to a shared file':`Respond to ${d.n} shared files`,detail:d.label});
 for(const h of handovers)steps.push({kind:'response',workspace:h.workspace,page:'Handover',tenancyId:h.tid,title:`Check the ${h.phase==='move_in'?'move-in':'move-out'} record`,detail:h.label});
 for(const c of claims)steps.push({kind:'response',workspace:'manager',page:'Properties',propertyId:c.pid,title:c.review_status==='more_information_required'?'The reviewer needs more information':'Correct this property’s location',detail:c.label});
 for(const t of dates){
  const to=Number(t.to_start),left=Number(t.to_end),step=(title:string,due:string,page='Tenancies')=>steps.push({kind:'date',workspace:t.workspace,page,tenancyId:t.tid,title,detail:t.label,due});
  if(left<0){if(!t.asked)step('The term has ended. Ask the other person to confirm',t.ends)}
  else if(to>0){if(to<=START_NOTICE)step(`Tenancy starts ${days(to)}`,t.starts)}
  else{if(!t.moved_in)step('Record the condition at move-in',t.starts,'Handover');if(left<=END_NOTICE)step(`Tenancy ends ${days(left)}`,t.ends)}
 }
 return steps;
}
