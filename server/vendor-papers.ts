import {addDays} from './money-rules';
/** What a vendor can state, and where anyone can look it up. Rental Trust checks none of it. */
export const papers:Record<string,{name:string,register?:string}>={
 ssm:{name:'SSM',register:'https://www.ssm.com.my/Pages/e-Search.aspx'},
 cidb:{name:'CIDB',register:'https://www.cidb.gov.my/eng/contractor-registration/'},
 st:{name:'Energy Commission (ST)',register:'https://ecos.st.gov.my/ms/web/guest/senarai-kontraktor-elektrik-berdaftar'},
 insurance:{name:'Liability insurance'},
};
/** The registration a landlord should see before giving this kind of work. */
export const needed:Record<string,string>={electrical:'st',building:'cidb'};
export const repeats:Record<number,string>={0:'Just once',1:'Every month',3:'Every 3 months',4:'Every 4 months',6:'Every 6 months',12:'Every year'};
export type Paper={kind:string,number:string,expires:string|null};
export const paperState=(p:Paper,today:string)=>!p.expires?'':p.expires<today?'expired':p.expires<=addDays(today,30)?'soon':'';
/** Empty when nothing is missing. */
export function missingPaper(job:string,list:Paper[],today:string){const k=needed[job];if(!k)return '';const p=list.find(x=>x.kind===k);return !p?`No ${papers[k].name} registration stated`:paperState(p,today)==='expired'?`${papers[k].name} registration is past its date`:''}
