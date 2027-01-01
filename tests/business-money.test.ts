import {test} from 'node:test';
import assert from 'node:assert/strict';
import {averageMonthly,rentMonths,rentOwed,serviceTaxRate} from '../server/money-rules';
import {defaults,laterYears,moneyTerms,problems,writeAgreement,type Facts,type Options} from '../server/agreement-text';
import {stampDuty} from '../server/stamp-duty';
const f:Facts={landlord:'Farid',tenant:'Mei',owner:'',label:'Shop 18',address:'Ipoh',kind:'Shop lot',start:'2027-01-01',last:'2029-12-31',rent:320000,payee:'Farid',deposit:null},shop={...defaults,businessUse:'Bakery'},text=(o:Partial<Options>,x:Partial<Facts>={})=>writeAgreement({...f,...x},{...shop,...o}).clauses.flatMap(c=>c.text).join('\n');
test('the rent steps up each year, and one payment can cross two years',()=>{
 const m=rentMonths(f.start,f.last,f.rent,[],'2027-01-01',1,{steps:[340000,360000],charge:0,tax:false});
 assert.equal(m.length,36);assert.deepEqual([m[0],m[11],m[12],m[23],m[24],m[35]].map(x=>x.amount),[320000,320000,340000,340000,360000,360000]);
 const q=rentMonths('2027-01-01','2028-02-28',100000,[],'2027-01-01',3,{steps:[200000],charge:0,tax:false});assert.deepEqual(q.map(x=>x.amount),[300000,300000,300000,300000,200000+Math.round(200000*28/29)]);
});
test('service charge and service tax are separate lines, and tax is on the rent only',()=>{
 const m=rentMonths(f.start,f.last,f.rent,[{amount:364200,paidOn:'2027-01-01'}],'2027-02-01',1,{steps:[],charge:25000,tax:true});
 assert.deepEqual(m[0].parts,{rent:320000,charge:25000,tax:19200});assert.equal(m[0].amount,364200);assert.equal(m[0].state,'paid');assert.equal(rentOwed(m,'2027-02-01'),364200);
 assert.deepEqual([serviceTaxRate('2025-06-30'),serviceTaxRate('2025-07-01'),serviceTaxRate('2026-01-01')],[0,8,6]);
 assert.deepEqual(rentMonths(f.start,f.last,f.rent,[],'2027-01-01').map(x=>x.amount),Array(36).fill(320000));
});
test('stamp duty uses the average of every month’s rent and service charge',()=>{
 assert.equal(averageMonthly(f.start,f.last,320000,{steps:[340000,360000],charge:0,tax:true}),340000);assert.equal(averageMonthly(f.start,f.last,320000,{steps:[],charge:25000,tax:false}),345000);
 const a=writeAgreement(f,{...shop,rentSteps:[3400,3600]});assert.equal(a.average,340000);assert.ok(stampDuty(a.average!,f.start,f.last).duty>stampDuty(f.rent,f.start,f.last).duty);assert.equal(writeAgreement(f,shop).average,undefined);
});
test('the agreement says what each year costs, and needs every year',()=>{
 const s=text({rentSteps:[3400,3600]});assert.match(s,/RM 3,200\.00 each month from 1 January 2027 to 31 December 2027/);assert.match(s,/RM 3,600\.00 each month from 1 January 2029 to 31 December 2029/);assert.doesNotMatch(s,/stays the same/);assert.match(text({}),/The rent stays the same/);
 assert.deepEqual([12,13,24,36].map(laterYears),[0,1,1,2]);assert.ok(problems({...shop,rentSteps:[3400]},'business',36)[0].includes('each year'));assert.deepEqual(problems({...shop,rentSteps:[3400,3600]},'business',36),[]);
});
test('service charge, tax and renovation deposit are written only for business premises',()=>{
 const s=text({serviceCharge:'tenant',chargeAmount:250,taxCharged:'yes',renovationDeposit:3000});assert.match(s,/RM 250\.00 each month for the building’s service charge/);assert.match(s,/6% when this was written/);assert.match(s,/Renovation deposit: RM 3,000\.00/);
 assert.deepEqual(moneyTerms({...shop,chargeAmount:250,taxCharged:'yes',serviceTax:'included'}),{steps:[],charge:0,tax:false});assert.ok(problems({...defaults,renovationDeposit:3000},'home',12)[0].includes('business premises'));
});
