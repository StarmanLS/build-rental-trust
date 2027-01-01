import {useOf,type Options,type Use} from './agreement-text';
import type {QueryPort} from './db';
import {addDays,addMonths} from './money-rules';
import {stampBy} from './stamp-duty';
export type KeyDate={key:'fitout'|'start'|'report'|'stamp'|'leave'|'renew'|'viewings'|'last',on:string,title:string};
/**
 * The dates that the signed agreement sets, oldest first. An answer that is missing from an older agreement is left out, never guessed.
 */
export function keyDates(x:{start:string,last:string,use:Use,options:Partial<Options>,signedOn:string|null,stamped:boolean}):KeyDate[]{
 const {start,last,options:o}=x,out:KeyDate[]=[],shop=x.use==='business',add=(key:KeyDate['key'],on:string,title:string)=>{out.push({key,on,title})};
 if(shop&&o.fitOutWeeks)add('fitout',addDays(start,-7*o.fitOutWeeks),'Fit-out can start, no rent yet');
 add('start',start,'Tenancy starts');
 if(o.reportDays)add('report',addDays(start,o.reportDays-1),'Last day to report move-in problems');
 if(x.signedOn&&!x.stamped)add('stamp',stampBy(x.signedOn),'Last day to stamp the agreement');
 if(o.leave&&o.leave!=='agree'&&o.minStay){const on=addMonths(start,o.minStay);if(on<last)add('leave',on,o.leave==='both'?'Either person can end early from here, with notice':'The tenant can end early from here, with notice')}
 if(o.renewNotice){const on=addMonths(last,-o.renewNotice);if(on>start)add('renew',on,'Last day to say you want to stay longer')}
 if(o.viewings){const on=addDays(addMonths(last,-o.viewings),1);if(on>start)add('viewings',on,`Viewings for the next ${shop?'business':'tenant'} can start`)}
 add('last',last,shop&&o.reinstate==='original'?'Last day, premises put back as they were':'Last day of the tenancy');
 return out.sort((a,b)=>a.on.localeCompare(b.on));
}
/** The key dates of a running tenancy with a signed agreement, for the page and the calendar. The caller has already checked who is asking. */
export async function agreedDates(db:QueryPort,t:{id:string,status:string,start:string,last:string}):Promise<KeyDate[]>{
 if(!['mutually_confirmed','ending'].includes(t.status))return [];
 const a=(await db.query("SELECT a.options,a.body,to_char(a.signed_on,'YYYY-MM-DD') signed_on,EXISTS(SELECT 1 FROM stampings s WHERE s.agreement_id=a.id AND s.status='stamped') stamped FROM agreements a WHERE a.tenancy_id=$1 AND a.status='signed'",[t.id])).rows[0];
 return a?keyDates({start:t.start,last:t.last,use:useOf(JSON.parse(a.body).facts.kind),options:a.options,signedOn:a.signed_on,stamped:a.stamped}):[];
}
