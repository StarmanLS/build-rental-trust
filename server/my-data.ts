import type {DatabasePort} from './db';
import {ringgit} from './money-rules';
import {nameSQL} from './tenancy-access';
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const words=(k:string)=>{const s=k.replace(/_/g,' ');return s[0].toUpperCase()+s.slice(1)};
const show=(k:string,v:unknown):string=>v===null||v===undefined||v===''?'—':k.endsWith('_minor')?ringgit(Number(v)):v instanceof Date?v.toLocaleString('en-GB',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):Array.isArray(v)?v.map(x=>show(k,x)).join('; '):typeof v==='object'?Object.entries(v as object).map(([a,b])=>`${words(a)}: ${show(a,b)}`).join('; '):typeof v==='boolean'?v?'Yes':'No':String(v);
const day=(c:string)=>`to_char(${c},'YYYY-MM-DD')`;
const mine='(t.creator_id=$1 OR EXISTS(SELECT 1 FROM participants m WHERE m.tenancy_id=t.id AND m.user_id=$1))',home='JOIN tenancies t ON t.id=x.tenancy_id JOIN properties p ON p.id=t.property_id';
/** Everything here belongs to, or was written by, the person asking. Other people's messages and private drafts are left out. */
const parts:[string,string][]=[
 ['Account',`SELECT u.name,u.email,${nameSQL('u.id')} shown_name,u.created_at,(SELECT json_agg(r.role) FROM user_roles r WHERE r.user_id=u.id) workspaces FROM auth_user u WHERE u.id=$1`],
 ['Properties you added','SELECT p.label home,p.address,p.kind,c.role your_role,c.status FROM claims c JOIN properties p ON p.id=c.property_id WHERE c.user_id=$1 ORDER BY p.label'],
 ['Tenancies',`SELECT p.label home,p.address,CASE WHEN t.creator_id=$1 THEN 'Landlord' ELSE 'Tenant' END your_side,${day('t.start_date')} starts,${day('COALESCE(t.agreed_end_date,t.end_date)')} ends,t.rent_minor,t.status FROM tenancies t JOIN properties p ON p.id=t.property_id WHERE ${mine} ORDER BY t.start_date`],
 ['Agreements you signed',`SELECT p.label home,s.full_name signed_as,s.signed_at,s.sha256 fingerprint FROM agreement_signatures s JOIN agreements x ON x.id=s.agreement_id ${home} WHERE s.user_id=$1 ORDER BY s.signed_at`],
 ['Payment slips you sent',`SELECT p.label home,x.amount_minor,${day('x.paid_on')} paid_on,x.reference,x.status,x.created_at sent FROM payment_slips x ${home} WHERE x.uploader_id=$1 ORDER BY x.created_at`],
 ['Deposits',`SELECT p.label home,x.plan,x.total_minor,x.status,${day('x.held_on')} held_on,${day('x.released_on')} released_on FROM deposits x ${home} WHERE ${mine} ORDER BY x.created_at`],
 ['Letters of offer',`SELECT p.label home,x.body::jsonb->'clauses' letter,x.status,x.author_name landlord_signed,x.accepted_name tenant_signed,${day('x.sign_by')} sign_agreement_by FROM offer_letters x ${home} WHERE x.author_id=$1 OR x.accepted_by=$1 ORDER BY x.created_at`],
 ['Money paid straight to the landlord',`SELECT p.label home,x.kind,x.amount_minor,x.status,${day('x.sent_on')} sent_on,${day('x.returned_on')} returned_on,x.kept_minor,x.reason FROM direct_deposits x ${home} WHERE ${mine} ORDER BY x.created_at`],
 ['Your vendor details','SELECT business,kinds,about,company_no,licence_no FROM vendors WHERE user_id=$1'],
 ['Registrations you stated',`SELECT kind,number,${day('expires_on')} expires_on FROM vendor_papers WHERE vendor_id=$1`],
 ['Registers you looked up',`SELECT v.business,l.kind,l.number,l.found,${day('l.looked_on')} looked_on FROM vendor_lookups l JOIN vendors v ON v.user_id=l.vendor_id WHERE l.landlord_id=$1`],
 ['Jobs you posted',`SELECT p.label home,j.kind,j.title,j.description,j.status,${day('j.wanted_by')} wanted_by,${day('j.paid_on')} paid_on FROM jobs j JOIN properties p ON p.id=j.property_id WHERE j.owner_id=$1 ORDER BY j.created_at`],
 ['Offers you sent',`SELECT j.title,o.price_minor,${day('o.start_on')} start_on,o.note,o.status FROM job_offers o JOIN jobs j ON j.id=o.job_id WHERE o.vendor_id=$1 ORDER BY o.created_at`],
 ['Messages you wrote',`SELECT p.label home,x.body message,x.created_at sent FROM chat_messages x ${home} WHERE x.author_id=$1 ORDER BY x.created_at`],
 ['Fair decision cases you are part of',`SELECT p.label home,x.topic,x.item,x.amount_minor,CASE WHEN x.claimant_id=$1 THEN x.statement ELSE x.answer_text END your_words,x.status,x.final_minor,x.decision_reason FROM judge_cases x ${home} WHERE x.claimant_id=$1 OR x.other_id=$1 ORDER BY x.created_at`],
 ['Repairs in your tenancies',`SELECT p.label home,x.area,x.item,x.urgency,x.description,${day('x.reported_on')} reported_on,x.status,x.payer,x.cost_minor FROM repairs x ${home} WHERE ${mine} ORDER BY x.created_at`],
 ['Move-in and move-out records you made',`SELECT p.label home,x.phase,x.version,${day('x.observed_on')} observed_on,(SELECT json_agg(json_build_object('place',i->>'label','condition',COALESCE(i->>'condition',i->>'quantity',i->>'reading'),'note',i->>'note')) FROM jsonb_array_elements(x.items) i) items FROM handovers x ${home} WHERE x.author_id=$1 ORDER BY x.created_at`],
 ['Your answers to records',`SELECT p.label home,x.phase,r.response,r.note,r.created_at answered FROM handover_responses r JOIN handovers x ON x.id=r.handover_id ${home} WHERE r.user_id=$1 ORDER BY r.created_at`],
 ['Files you uploaded',`SELECT p.label home,x.kind,x.filename,x.byte_size,x.created_at uploaded FROM tenancy_documents x ${home} WHERE x.uploader_id=$1 ORDER BY x.created_at`],
 ['Viewings',`SELECT p.label home,${day('v.viewed_on')} viewed_on,v.status FROM property_viewings v JOIN properties p ON p.id=v.property_id WHERE v.agent_id=$1 OR v.tenant_id=$1 ORDER BY v.created_at`],
 ['Reviews you wrote',`SELECT p.label home,x.about,x.answers,x.rent_again,x.comment,x.status,x.created_at written FROM reviews x ${home} WHERE x.author_id=$1 ORDER BY x.created_at`],
 ['Published reviews about you',`SELECT p.label home,x.answers,x.rent_again,x.shown_comment comment,x.published_at FROM reviews x ${home} WHERE x.subject_id=$1 AND x.status='published' ORDER BY x.published_at`],
 ['Your replies to reviews','SELECT y.body reply,y.status,y.created_at written FROM review_replies y WHERE y.author_id=$1 ORDER BY y.created_at'],
 ['Passport shares and your consent',`SELECT s.recipient,s.purpose,s.sections,s.created_at shared,s.expires_at ends,s.revoked_at stopped,CASE WHEN s.accepted_at IS NOT NULL THEN ${nameSQL('s.viewer_id')} END viewer,(SELECT json_agg(to_char(v.viewed_at AT TIME ZONE 'Asia/Kuala_Lumpur','YYYY-MM-DD HH24:MI') ORDER BY v.viewed_at) FROM passport_views v WHERE v.share_id=s.id) views FROM passport_shares s WHERE s.tenant_id=$1 ORDER BY s.created_at`],
 ['Passports you opened',`SELECT ${nameSQL('s.tenant_id')} tenant,s.purpose,v.viewed_at FROM passport_views v JOIN passport_shares s ON s.id=v.share_id WHERE v.viewer_id=$1 ORDER BY v.viewed_at`],
 ['Homes you saved','SELECT p.kind,s.created_at saved FROM saved_homes s JOIN properties p ON p.id=s.property_id WHERE s.user_id=$1 ORDER BY s.created_at'],
 ['Visits before renting',`SELECT CASE WHEN x.host_id=$1 THEN 'You showed the home' ELSE 'You visited' END your_side,p.kind,${day('x.on_date')} on_date,x.at_time,x.status,CASE WHEN x.host_id=$1 THEN x.host_said ELSE x.tenant_said END you_said FROM visits x JOIN properties p ON p.id=x.property_id WHERE x.host_id=$1 OR x.tenant_id=$1 ORDER BY x.on_date`],
 ['Homes you reported','SELECT p.kind,r.reason,r.note,r.status,r.created_at reported FROM listing_reports r JOIN properties p ON p.id=r.property_id WHERE r.reporter_id=$1 ORDER BY r.created_at'],
 ['Your activity',"SELECT e.action,e.detail,e.created_at at FROM events e WHERE e.actor_id=$1 ORDER BY e.created_at"],
];
/** One page that opens in any browser, with no outside files. */
export async function myData(db:DatabasePort,actor:string,now=new Date()){
 const found=await Promise.all(parts.map(async([title,sql])=>[title,(await db.query(sql,[actor])).rows] as const));
 const section=([title,rows]:readonly [string,any[]])=>`<h2>${esc(title)}</h2>${rows.length?`<div class="scroll"><table><thead><tr>${Object.keys(rows[0]).map(k=>`<th>${esc(words(k.replace(/_minor$/,'')))}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${Object.entries(r).map(([k,v])=>`<td>${esc(show(k,v))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p>Nothing saved.</p>'}`;
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>My Rental Trust data</title><style>body{font:15px/1.5 Arial,sans-serif;color:#222;max-width:1100px;margin:40px auto;padding:0 20px}h2{margin-top:36px;font-size:18px}.scroll{overflow-x:auto}table{border-collapse:collapse;font-size:13px}th,td{text-align:left;vertical-align:top;border-bottom:1px solid #e8e8e8;padding:8px 14px 8px 0;min-width:80px}</style></head><body><h1>My Rental Trust data</h1><p>Made ${esc(show('at',now))}, Malaysia time. Pictures and signed PDFs can be opened inside Rental Trust. Messages written by other people are not included.</p>${found.map(section).join('')}</body></html>`;
}
