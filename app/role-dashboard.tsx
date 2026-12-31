'use client';
import TopicArt from './topic-art';

type Role = 'tenant' | 'landlord' | 'agent';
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
function Tile({title,value,detail,onClick}: {title:string;value:string|number;detail:string;onClick?:()=>void}) {
  const content = <><TopicArt name={topic[title]||'Tenancies'}/><span className="dashboard-tile-title">{title}</span><strong>{value}</strong><span className="dashboard-tile-detail">{detail}</span></>;
  return onClick ? <button className="dashboard-tile dashboard-tile-action" onClick={onClick}>{content}<span className="dashboard-tile-arrow" aria-hidden="true">→</span></button> : <div className="dashboard-tile">{content}</div>;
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
    <div className="role-dashboard-heading"><div><span className="overline">YOUR RENTAL OVERVIEW</span><h2>Everything in one place</h2><p>See your properties, tenancy records and items that need a response.</p></div><button className="secondary" onClick={addProperty}>Add property</button></div>
    <div className="dashboard-tile-grid">
      <Tile title="Properties" value={properties.length} detail="Properties on your account" onClick={()=>navigate('Properties')}/>
      <Tile title="Active tenancies" value={active.length} detail="Started and confirmed by both people" onClick={()=>navigate('Tenancies')}/>
      <Tile title="Upcoming tenancies" value={inPhase('upcoming').length} detail="Confirmed, not started yet" onClick={()=>navigate('Tenancies')}/>
      <Tile title="Ending" value={ending.length} detail="End date agreed or passed, not yet completed" onClick={()=>navigate('Tenancies')}/>
      <Tile title="Completed tenancies" value={inPhase('completed').length} detail="Confirmed as finished by both people" onClick={()=>navigate('Tenancies')}/>
      <Tile title="Scheduled rent" value={scheduledRent?money(scheduledRent):'—'} detail="Monthly total for current tenancies" onClick={()=>navigate('Payments')}/>
      <Tile title="Pending confirmations" value={awaiting.length} detail="Invitations awaiting a tenant" onClick={()=>navigate('Tenancies')}/>
      <Tile title="Open repairs" value={repairCount} detail="Reported and not yet confirmed as fixed" onClick={()=>navigate('Repairs')}/>
      <Tile title="Reviews about you" value={reviewCount} detail="Published, from completed rentals only" onClick={()=>navigate('Reviews')}/>
    </div>
    {!properties.length&&<button className="primary" onClick={addProperty}>Register your first property</button>}
    {properties.length>0&&!tenancies.length&&<button className="primary" onClick={addTenancy}>Create a tenancy</button>}
  </section>;

  if(role==='tenant') return <section className="role-dashboard" aria-label="Tenant summary">
    <div className="role-dashboard-heading"><div><span className="overline">YOUR RENTAL OVERVIEW</span><h2>Your home, at a glance</h2><p>Keep the details you have confirmed close at hand.</p></div></div>
    <div className="dashboard-tile-grid">
      <Tile title="Current rental" value={current?text(current.label):upcoming?'Not yet started':'None confirmed'} detail={current?'Your active tenancy':upcoming?`${text(upcoming.label)} starts ${new Date(text(upcoming.start_date)).toLocaleDateString('en-MY',{day:'numeric',month:'short',year:'numeric'})}`:'Review an invitation to confirm a tenancy'} onClick={()=>navigate('Tenancies')}/>
      <Tile title="Property information" value={current?text(current.label):'—'} detail={current?text(current.address).replace(/^Fictional unit · /,''):'No current property record'} onClick={()=>navigate('Tenancies')}/>
      <Tile title="Rent" value={current?money(Number(current.rent_minor||0)):'—'} detail={current?'Each month. See what is paid and add slips':'No current tenancy'} onClick={()=>navigate('Payments')}/>
      <Tile title="Open repairs" value={repairCount} detail="Reported and not yet confirmed as fixed" onClick={()=>navigate('Repairs')}/>
      <Tile title="Agreements" value={shared.length} detail="Confirmed tenancies with private documents" onClick={()=>navigate('Agreements')}/>
      <Tile title="Reviews about you" value={reviewCount} detail="Published, from completed rentals only" onClick={()=>navigate('Reviews')}/>
      <Tile title="Completed rentals" value={inPhase('completed').length} detail="Confirmed as finished by both people" onClick={()=>navigate('Tenancies')}/>
      <Tile title="Rental Trust Passport" value="Yours" detail="See your record and choose who can read it" onClick={()=>navigate('Passport')}/>
    </div>
  </section>;

  return <section className="role-dashboard" aria-label="Agent summary">
    <div className="role-dashboard-heading"><div><span className="overline">YOUR AGENT OVERVIEW</span><h2>Stay close to every viewing</h2><p>Your clients and viewing responses are visible only within your account.</p></div><button className="secondary" onClick={properties.length?addViewing:addProperty}>{properties.length?'Record viewing':'Add property'}</button></div>
    <div className="dashboard-tile-grid">
      <Tile title="Clients" value={clientCount} detail="People in your viewing records" onClick={()=>navigate('Viewings')}/>
      <Tile title="Properties" value={properties.length} detail="Properties you own or manage" onClick={()=>navigate('Properties')}/>
      <Tile title="Upcoming viewings" value="—" detail="No scheduled viewing records are available"/>
      <Tile title="Pending confirmations" value={awaitingViewing.length} detail="Viewing records awaiting a tenant" onClick={()=>navigate('Viewings')}/>
      <Tile title="Viewing history" value={ownViewings.length} detail="Visits you have recorded" onClick={()=>navigate('Viewings')}/>
      <Tile title="Reviews about you" value={reviewCount} detail="Published, from completed rentals only" onClick={()=>navigate('Reviews')}/>
      <Tile title="Follow-up tasks" value={awaitingViewing.length} detail="Viewing responses to check" onClick={()=>navigate('Viewings')}/>
    </div>
  </section>;
}
