// Adds a clearly fictional demo account for each side of a tenancy, then stops. npm run demo adds them and opens the preview.
// It creates new people and records only. Existing records are never changed.
import {openDatabase,openPostgres} from '../server/db';
import {loadIdentityConfig} from '../server/identity-config';
import {outsidePhoto} from './demo-buildings';
import {tellStory} from './demo-story';
if(process.env.NODE_ENV==='production')throw new Error('The demo account is for the local preview only.');
const base='http://localhost:5199';
if(!process.env.DATABASE_URL&&await fetch(base+'/api/v1/health').then(r=>r.ok,()=>false)){console.error('Rental Trust is already running. Stop it first, then run this again.');process.exit(1)}
const db=process.env.DATABASE_URL?await openPostgres(process.env.DATABASE_URL):await openDatabase('.local/postgres'),pg=db.pg,config=loadIdentityConfig(process.env,base,'x'.repeat(64));
try{
 if((await pg.query("SELECT 1 FROM test_identity_people WHERE subject='demo-tenant'")).rows.length)console.log('The demo account is already there.');
 else{
  await tellStory(pg,config,{base,photo:outsidePhoto});
  console.log('Added the demo account: Mei (tenant), Farid (landlord) and Bright Homes (property agency). The buildings are real places. The unit numbers, people, tenancies and money are fictional.');
 }
}finally{await pg.close()}
