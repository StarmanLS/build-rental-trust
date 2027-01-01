import {Art} from './topic-art';
const work:[string,string][]=[['tools','Repairs'],['bubbles','Cleaning'],['luggage','Move-out'],['snowflake','Air conditioner'],['bricks','Painting and building work'],['plant','Garden and outdoor']];
const steps:[string,string,string][]=[['camera','Post the job','Photos and a short description.'],['tag','Vendors send offers','A price and a date for the work.'],['handshake','Choose one','Compare prices and reviews, then accept.'],['shield','Check the work','Photos before and after, kept with the home.']];
/** Coming later. Nothing here can be pressed, so nobody thinks a job has been sent. */
export default function ServicesPanel(){return <section className="records-section services">
 <div className="section-heading"><h2>Find someone for the job</h2><span className="badge amber">Upcoming</span></div>
 <ol className="service-steps">{steps.map(([art,name,detail],i)=><li key={name}><Art name={art} className="kind-art"/><strong>{i+1}. {name}</strong><small>{detail}</small></li>)}</ol>
 <h3>Kinds of work</h3><ul className="service-kinds">{work.map(([art,name])=><li key={name}><Art name={art} className="kind-art"/>{name}</li>)}</ul>
 <p className="evidence-note">Not open yet. For now, plan a repair with your tenant under Repairs.</p></section>}
