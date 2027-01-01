'use client';
/** One rent for the whole period, or a monthly rent for each year. */
export default function YearRents({rent,steps,years,set}:{rent:number,steps:number[],years:number,set:(steps:number[])=>void}){
 const on=steps.length>0,start=()=>set(Array.from({length:years},(_,i)=>Math.round(rent*1.05**(i+1)/100)));
 return <><fieldset className="pick"><legend>Does the rent go up?</legend><div>{([[false,'Same rent throughout'],[true,'A new rent each year']] as [boolean,string][]).map(([v,name])=><label key={name} className={on===v?'selected':''}><input type="radio" name="year-rents" checked={on===v} onChange={()=>v?start():set([])}/>{name}</label>)}</div></fieldset>
  {on&&<div className="year-rents"><label>Year 1 (RM)<input value={rent/100} disabled/></label>{steps.map((n,i)=><label key={i}>Year {i+2} (RM)<input type="number" inputMode="decimal" min={1} step="0.01" required value={n||''} onChange={e=>set(steps.map((v,k)=>k===i?Number(e.target.value)||0:v))}/></label>)}</div>}</>;
}
