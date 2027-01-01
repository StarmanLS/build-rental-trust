'use client';
import TopicArt,{tone} from './topic-art';

type Role = 'tenant' | 'landlord' | 'agent' | 'vendor';
type RecordRow = Record<string, unknown>;
type Props = {
  role: Role;
  properties: RecordRow[];
  tenancies: RecordRow[];
  viewings: RecordRow[];
  userId: string;
  reviewCount: number;
  repairCount: number;
  navigate: (page: string) => void;
  addProperty: () => void;
  addTenancy: () => void;
  addViewing: () => void;
};

const text = (value: unknown) => String(value ?? '');
const money = (minor: number) => new Intl.NumberFormat('en-MY', {style:'currency',currency:'MYR',maximumFractionDigits:0}).format(minor/100);

const topic:Record<string,string>={'Properties':'Properties','Property information':'Properties','Current rental':'Overview','Scheduled rent':'Payments','Rent':'Payments','Open repairs':'Repairs','Agreements':'Agreements','Reviews about you':'Reviews','Rental Trust Passport':'Passport','Clients':'Viewings','Upcoming viewings':'Viewings','Viewing history':'Viewings','Pending confirmations':'Activity','Follow-up tasks':'Activity'};
function Tile({title,value,onClick}: {title:string;value:string|number;onClick?:()=>void}) {
  const look='dashboard-tile '+tone(topic[title]||'Tenancies');
  const content = <><TopicArt name={topic[title]||'Tenancies'}/><span className="dashboard-tile-title">{title}</span><strong>{value}</strong></>;
  return onClick ? <button className={look+' dashboard-tile-action'} onClick={onClick}>{content}</button> : <div className={look}>{content}</div>;
}

export default function RoleDashboard({reviewCount,repairCount,role,properties,tenancies,viewings,userId,navigate,addProperty,addTenancy,addViewing}:Props){
  // Phases come from the server, which works them out in Malaysia time.
  const inPhase = (...phases:string[]) => tenancies.filter(t=>phases.includes(text(t.phase)));
  const active = inPhase('active'), ending = inPhase('ending','term_ended'), living = [...active,...inPhase('ending')];
  const shared = inPhase('upcoming','active','ending','term_ended','completed');
  const awaiting = tenancies.filter(t=>t.status==='invitation_sent');
  const ownViewings = viewings.filter(v=>v.agent_id===userId);
  const awaitingViewing = ownViewings.filter(v=>v.status==='reported');
  const clientCount = new Set(ownViewings.map(v=>text(v.tenant_id))).size;
  const current = living[0];
  const upcoming = inPhase('upcoming').sort((a,b)=>text(a.start_date).localeCompare(text(b.start_date)))[0];
  const scheduledRent = living.reduce((sum,t)=>sum+Number(t.rent_minor||0),0);

  if(role==='landlord') return <section className="role-dashboard" aria-label="Landlord summary">
    <div className="role-dashboard-heading"><div><h2>At a glance</h2></div><button className="secondary" onClick={addProperty}>Add property</button></div>
    <div className="dashboard-tile-grid">
      <Tile title="Active tenancies" value={active.length} onClick={()=>navigate('Tenancies')}/>
      <Tile title="Scheduled rent" value={scheduledRent?money(scheduledRent):'—'} onClick={()=>navigate('Payments')}/>
      <Tile title="Open repairs" value={repairCount} onClick={()=>navigate('Repairs')}/>
      <Tile title="Reviews about you" value={reviewCount} onClick={()=>navigate('Reviews')}/>
    </div>
    {!properties.length&&<button className="primary" onClick={addProperty}>Register your first property</button>}
    {properties.length>0&&!tenancies.length&&<button className="primary" onClick={addTenancy}>Create a tenancy</button>}
  </section>;

  if(role==='tenant') return <section className="role-dashboard" aria-label="Tenant summary">
    <div className="role-dashboard-heading"><div><h2>At a glance</h2></div></div>
    <div className="dashboard-tile-grid">
      <Tile title="Rent" value={current?money(Number(current.rent_minor||0)):'—'} onClick={()=>navigate('Payments')}/>
      <Tile title="Open repairs" value={repairCount} onClick={()=>navigate('Repairs')}/>
      <Tile title="Agreements" value={shared.length} onClick={()=>navigate('Agreements')}/>
      <Tile title="Reviews about you" value={reviewCount} onClick={()=>navigate('Reviews')}/>
      <Tile title="Rental Trust Passport" value="Yours" onClick={()=>navigate('Passport')}/>
    </div>
  </section>;

  return <section className="role-dashboard" aria-label="Agent summary">
    <div className="role-dashboard-heading"><div><h2>At a glance</h2></div><button className="secondary" onClick={properties.length?addViewing:addProperty}>{properties.length?'Record viewing':'Add property'}</button></div>
    <div className="dashboard-tile-grid">
      <Tile title="Clients" value={clientCount} onClick={()=>navigate('Viewings')}/>
      <Tile title="Properties" value={properties.length} onClick={()=>navigate('Properties')}/>
      <Tile title="Pending confirmations" value={awaitingViewing.length} onClick={()=>navigate('Viewings')}/>
      <Tile title="Viewing history" value={ownViewings.length} onClick={()=>navigate('Viewings')}/>
      <Tile title="Reviews about you" value={reviewCount} onClick={()=>navigate('Reviews')}/>
    </div>
  </section>;
}
