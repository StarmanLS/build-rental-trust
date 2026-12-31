/** Shared by the screens and the server. */
export const passportSections={
 identity:{name:'Identity',detail:'Your name, and how you signed in'},
 history:{name:'Rental history',detail:'Area, type of home and length of stay for each finished tenancy'},
 handover:{name:'Move-in and move-out records',detail:'How many were answered by both people'},
 reviews:{name:'Reviews',detail:'Every published review about you, with your replies. All or none.'},
} as const;
export type Section=keyof typeof passportSections;
export const allSections=Object.keys(passportSections) as Section[];
export const shareDays=[7,14,30] as const,DEFAULT_DAYS=14;
export const NOT_SHARED='This is the tenant’s choice and says nothing about them.';
const places=['Kuala Lumpur','Putrajaya','Labuan','Selangor','Johor','Penang','Pulau Pinang','Perak','Pahang','Kedah','Kelantan','Terengganu','Perlis','Melaka','Malacca','Negeri Sembilan','Sabah','Sarawak','Petaling Jaya','Subang Jaya','Shah Alam','Klang','Kajang','Bangi','Cyberjaya','Puchong','Cheras','Ampang','Setapak','Bangsar','Mont Kiara','Kepong','Sentul','Wangsa Maju','Damansara','Seri Kembangan','Rawang','Gombak','Batu Caves','Sepang','George Town','Bayan Lepas','Butterworth','Ipoh','Johor Bahru','Iskandar Puteri','Skudai','Batu Pahat','Muar','Seremban','Nilai','Kuantan','Alor Setar','Sungai Petani','Kota Bharu','Kuala Terengganu','Kangar','Kota Kinabalu','Sandakan','Tawau','Kuching','Miri','Sibu','Bintulu'];
const known=new Map(places.map(p=>[p.toLowerCase(),p]));
/** Only names on this list leave the record, so a street, building or unit can never slip through. */
export function areaOf(address:string){const found=address.split(',').map(s=>known.get(s.replace(/\b\d{5}\b/,'').trim().toLowerCase())).filter((x):x is string=>!!x);return [...new Set(found)].slice(-2).join(', ')||'Area not recorded'}
export function stayLength(start:string,last:string){
 const a=new Date(start+'T00:00:00Z'),b=new Date(Date.parse(last+'T00:00:00Z')+864e5);let m=(b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth();if(b.getUTCDate()<a.getUTCDate())m--;
 const y=Math.floor(m/12),r=m%12,part=(n:number,w:string)=>`${n} ${w}${n===1?'':'s'}`;return m<1?'Less than a month':[y?part(y,'year'):'',r?part(r,'month'):''].filter(Boolean).join(' ');
}
