import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults,type Options} from '../server/agreement-text';
import {keyDates} from '../server/key-dates';
const at=(o:Partial<Options>,use:'home'|'business'='home',x={})=>keyDates({start:'2027-01-01',last:'2028-12-31',use,options:{...defaults,...o},signedOn:'2026-12-20',stamped:false,...x}).map(d=>[d.key,d.on]);
test('every date comes from the signed agreement',()=>{
 assert.deepEqual(at({leave:'tenant',minStay:12,renewNotice:2,viewings:2,reportDays:14,airconMonths:0}),[['start','2027-01-01'],['report','2027-01-14'],['stamp','2027-01-19'],['leave','2028-01-01'],['renew','2028-10-31'],['viewings','2028-11-01'],['last','2028-12-31']]);
});
test('a shop has its fit-out and opening steps, and a home does not',()=>{
 const shop=at({fitOutWeeks:4,reinstate:'original'},'business');assert.deepEqual(shop.slice(0,2),[['fitout','2026-12-04'],['start','2027-01-01']]);assert.ok(shop.some(d=>d[0]==='last'));assert.ok(!at({fitOutWeeks:4}).some(d=>d[0]==='fitout'));
});
test('nothing is made up: a missing answer, a stamped agreement and dates outside the tenancy are left out',()=>{
 const old={bills:'tenant'} as any;assert.deepEqual(keyDates({start:'2027-01-01',last:'2027-12-31',use:'home',options:old,signedOn:'2026-12-20',stamped:true}).map(d=>d.key),['start','last']);
 assert.ok(!at({leave:'agree'}).some(d=>d[0]==='leave'));const short=at({renewNotice:3,viewings:0},'home',{last:'2027-02-28'});assert.ok(!short.some(d=>d[0]==='renew'||d[0]==='viewings'));
});
