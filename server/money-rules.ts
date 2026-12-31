/** Shared by the screens and the server. One place for every number in the rent, deposit and judge rules. */
export const plans={'1+1':{name:'1 + 1',months:2,detail:'1 month security and 1 month for utilities and other charges'},'2+0.5':{name:'2 + ½',months:2.5,detail:'2 months security and half a month for utilities'},'3+1':{name:'3 + 1',months:4,detail:'3 months security and 1 month for utilities and other charges. For shops, offices and warehouses'}} as const;
export type Plan=keyof typeof plans;
/** Yearly interest, in percent of the deposit, for each party. */
export const interestShares={tenant:1,landlord:1,agency:1,platform:1} as const;
export const CLAIM_DAYS=7,ANSWER_DAYS=3,ACCEPT_DAYS=7,DUE_SOON_DAYS=7;
export const caseTopics:[string,string][]=[['damage','Damage'],['cleaning','Cleaning'],['repair','Repair I paid for'],['rent','Unpaid rent'],['other','Something else']];
const parse=(iso:string)=>Date.parse(iso+'T00:00:00Z');
export const daysBetween=(from:string,to:string)=>Math.round((parse(to)-parse(from))/864e5);
export const addDays=(iso:string,n:number)=>new Date(parse(iso)+n*864e5).toISOString().slice(0,10);
/** The same day in a later month, or that month's last day when it is shorter. */
export function addMonths(iso:string,n:number){const [y,m,d]=iso.split('-').map(Number),last=new Date(Date.UTC(y,m+n,0)).getUTCDate();return new Date(Date.UTC(y,m-1+n,Math.min(d,last))).toISOString().slice(0,10)}
/** Simple daily interest on the full deposit, rounded down to the sen. */
export const interest=(minor:number,percent:number,from:string,to:string)=>Math.floor(minor*percent*Math.max(0,daysBetween(from,to))/36500);
export const depositAmount=(rentMinor:number,plan:Plan)=>Math.round(rentMinor*plans[plan].months);
export const ringgit=(minor:number)=>'RM '+(minor/100).toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2});
export type SlipLine={amount:number,paidOn:string};
export type Month={starts:string,due:string,amount:number,paid:number,paidOn:string|null,daysLate:number,state:'paid'|'part'|'overdue'|'due'|'upcoming'};
/** Rent for each month, filled oldest first by the counted payments. A short last month is charged by the day. */
export function rentMonths(start:string,last:string,rent:number,payments:SlipLine[],today:string):Month[]{
 const months:Month[]=[],queue=[...payments].sort((a,b)=>a.paidOn.localeCompare(b.paidOn)).map(p=>({...p}));
 for(let i=0;i<240;i++){
  const starts=addMonths(start,i);if(starts>last)break;
  const next=addMonths(start,i+1),amount=addDays(next,-1)<=last?rent:Math.round(rent*(daysBetween(starts,last)+1)/daysBetween(starts,next));
  let paid=0,paidOn:string|null=null;while(paid<amount&&queue.length){const take=Math.min(amount-paid,queue[0].amount);paid+=take;queue[0].amount-=take;paidOn=queue[0].paidOn;if(!queue[0].amount)queue.shift()}
  const full=paid>=amount;months.push({starts,due:starts,amount,paid,paidOn:full?paidOn:null,daysLate:full?Math.max(0,daysBetween(starts,paidOn!)):Math.max(0,daysBetween(starts,today)),state:full?'paid':starts<today?paid?'part':'overdue':daysBetween(today,starts)<=DUE_SOON_DAYS?'due':'upcoming'});
 }
 return months;
}
export const rentOwed=(months:Month[],today:string)=>months.filter(m=>m.due<=today).reduce((n,m)=>n+m.amount-m.paid,0);
