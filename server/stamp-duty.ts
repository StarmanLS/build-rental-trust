import {addDays,addMonths,daysBetween} from './money-rules';
/**
 * Stamp duty on a tenancy, Stamp Act 1949, First Schedule, item 49(a), for agreements signed from 1 January 2025.
 * Checked against the worked example in LHDN's own guide: RM1,400 a month for 24 months is RM204.
 * This is an estimate. LHDN's figure is the one that counts.
 */
export const STAMP_DAYS=30,COPY_MINOR=1000,MINIMUM_MINOR=1000;
export const bands=[{years:1,ringgit:1,name:'1 year or less'},{years:3,ringgit:3,name:'More than 1 year, up to 3'},{years:5,ringgit:5,name:'More than 3 years, up to 5'},{years:Infinity,ringgit:7,name:'More than 5 years'}];
export function stampDuty(rentMinor:number,start:string,last:string){
 const band=bands.find(b=>b.years===Infinity||last<=addDays(addMonths(start,b.years*12),-1))!,yearly=rentMinor*12,blocks=Math.ceil(yearly/25000);
 return {duty:Math.max(MINIMUM_MINOR,blocks*band.ringgit*100),yearly,blocks,rate:band.ringgit,band:band.name};
}
export const stampBy=(signedOn:string)=>addDays(signedOn,STAMP_DAYS);
/** The late penalty in section 47A: RM50 or 10% within three months after the last day, then RM100 or 20%, whichever is more. */
export function latePenalty(duty:number,signedOn:string,today:string){
 const by=stampBy(signedOn);if(daysBetween(by,today)<=0)return 0;
 return today<=addMonths(by,3)?Math.max(5000,Math.ceil(duty/10)):Math.max(10000,Math.ceil(duty/5));
}
