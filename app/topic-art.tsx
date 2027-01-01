/** One family of soft 3D icons for the whole app. Files and licence are in public/art. */
export const Art=({name,className='art'}:{name:string,className?:string})=><img className={className} src={`/art/${name}.webp`} alt="" aria-hidden="true" width="64" height="64" draggable={false}/>;
const topics:Record<string,string>={Overview:'home',Properties:'homes',Homes:'search',Viewings:'calendar','My viewings':'calendar',Tenancies:'key',Payments:'card',Deposit:'lock',Chat:'chat',Agreements:'agreement',Handover:'camera',Repairs:'tools',Services:'handshake','Find work':'search','My work':'case','My business':'shop',Reviews:'star',Passport:'passport',Activity:'bell',Reviewer:'scales'};
/** Soft card colours. Pink: money to pay. Yellow: dates and repairs. Blue: papers, photos and messages. Green: homes and things that are fine. */
const tones:Record<string,string>={Payments:'pink',Deposit:'pink',Repairs:'yellow',Viewings:'yellow','My viewings':'yellow',Activity:'yellow',Reviews:'yellow',Agreements:'blue',Handover:'blue',Chat:'blue',Passport:'blue'};
export const tone=(topic:string)=>'tone-'+(tones[topic]||'green');
export default function TopicArt({name}:{name:string}){return <Art name={topics[name]||'home'} className="topic-art"/>}
const kinds:Record<string,string>={water:'drop',electric:'bolt',aircon:'snowflake',appliance:'plug',door:'door',damp:'rain',pests:'roach',other:'wrench'};
export const KindArt=({name}:{name:string})=><Art name={kinds[name]||'wrench'} className="kind-art"/>;
const answers:Record<string,string>={easy:'sun',balanced:'scales',careful:'shield',none:'door',partly:'chair',fully:'sofa',aircon:'snowflake',heater:'shower',fridge:'ice',washer:'bubbles',stove:'fire',bed:'bed',wardrobe:'clothes',sofa:'sofa',table:'plate',tv:'tv',curtains:'window',internet:'signal',counter:'tag',shelves:'box',desk:'case',partition:'bricks',signboard:'sign',shutter:'shop',pantry:'coffee',toilet:'toilet',cctv:'video',alarm:'siren',lift:'lift'};
/** Pictures for the agreement questions. */
export const AgreementArt=({name}:{name:string})=>answers[name]?<Art name={answers[name]} className="kind-art"/>:null;
/** Shown until a home has a photo of its own. */
export const HomeArt=({n,kind}:{n:number,kind:string})=><span className={'home-art tone-'+n%3}><Art name={/shop/i.test(kind)?'shop':/condo|apart|office/i.test(kind)?'building':/terrace/i.test(kind)?'homes':'home'}/></span>;
/** The person's own cover photo, or the picture above until they add one. */
export const HomePicture=({id,n,kind,label}:{id?:string|null,n:number,kind:string,label:string})=>id?<img className="home-photo" src={`/api/v1/property-photos/${id}`} alt={`${label}`}/>:<HomeArt n={n} kind={kind}/>;
