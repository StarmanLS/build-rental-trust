import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import next from 'next';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { openDatabase,openPostgres } from './db';
import { createAuth } from './auth';
import { mountApi } from './api';
import { RentalService } from './domain';
import { loadIdentityConfig,MOCK_PATH } from './identity-config';
import { endSessionsFromOtherProviders,linkTestPeople } from './identity-accounts';
import { mountMockIdentity } from './mock-identity';
if(process.env.NODE_ENV==='production')throw new Error('Synthetic local server cannot run as production.');
const port=Number(process.env.PORT||5199),baseURL=`http://localhost:${port}`;
// Checked before the database opens: wrong or incomplete sign-in settings stop here.
const identity=(()=>{try{return loadIdentityConfig(process.env,baseURL,randomBytes(32).toString('hex'))}catch(error){console.error(`Rental Trust did not start. ${error instanceof Error?error.message:'Check the sign-in settings.'}`);process.exit(1)}})();
await mkdir('.local',{recursive:true,mode:0o700});
let secret:string;try{secret=await readFile('.local/auth-secret','utf8')}catch{secret=randomBytes(48).toString('hex');await writeFile('.local/auth-secret',secret,{mode:0o600,flag:'wx'})}
const db=process.env.DATABASE_URL?await openPostgres(process.env.DATABASE_URL):await openDatabase('.local/postgres');const auth=createAuth(db,secret,baseURL,identity);const service=new RentalService(db.pg,baseURL);
await endSessionsFromOtherProviders(db.pg,identity);
if(identity.mode==='mock'){
await linkTestPeople(db.pg,identity);
// Rename only the original fixture labels; account IDs, roles, and records stay intact.
for(const [email,oldName,newName] of [['manager@example.invalid','Aina · Test Manager','Aina'],['tenant@example.invalid','Daniel · Test Tenant','Daniel'],['outsider@example.invalid','Unrelated · Test User','Unrelated User']]){
 await db.pg.query('UPDATE auth_user SET name=$3 WHERE email=$1 AND name=$2',[email,oldName,newName]);
 await db.pg.query('UPDATE user_preferences SET display_name=$3 WHERE user_id=(SELECT id FROM auth_user WHERE email=$1) AND display_name=$2',[email,oldName,newName]);
}
const manager:any=(await db.pg.query('SELECT id FROM auth_user WHERE email=$1',['manager@example.invalid'])).rows[0];
if(!(await db.pg.query('SELECT id FROM claims WHERE user_id=$1',[manager.id])).rows.length){
 for(const [label,address,kind,rent] of [['Seri Maya · A-12-03','Setapak, Kuala Lumpur','Condominium',2200],['Damansara · B-08-11','Petaling Jaya, Selangor','Apartment',1800],['Taman Melati · 18','Kuala Lumpur','Terrace house',2600]]){
 const p=await service.createProperty(manager.id,{label,address,kind,role:'property_manager'});await service.createTenancy(manager.id,{propertyId:p.id,startDate:'2027-01-01',endDate:'2027-12-31',rent});
 }
}
}
class Root{};Module({})(Root);
const app=await NestFactory.create(Root,{bodyParser:false,logger:['error','warn']});
const server=app.getHttpAdapter().getInstance();
mountApi(server,db.pg,auth,baseURL,identity);
if(identity.mode==='mock')await mountMockIdentity(server,db.pg,identity,baseURL);
else server.use([MOCK_PATH,'/test-sign-in'],(_req:any,res:any)=>res.status(404).json({message:'Not available'}));
const frontend=next({dev:process.env.PREVIEW_BUILD!=='1',hostname:'localhost',port});await frontend.prepare();server.use((req:any,res:any)=>frontend.getRequestHandler()(req,res));
const sockets = new Set<import('node:net').Socket>();
const httpServer = app.getHttpServer();
httpServer.on('connection', (socket: import('node:net').Socket) => {
 sockets.add(socket);
 socket.on('close', () => sockets.delete(socket));
});
await app.listen(port,'127.0.0.1');console.log(`Rental Trust local preview: ${baseURL} — synthetic data only, ${identity.label}`);
let stopping = false;
async function shutdown(){
 if(stopping)return;
 stopping=true;
 // Next dev keeps upgraded browser sockets open; close them before Nest waits for HTTP shutdown.
 for(const socket of sockets)socket.destroy();
 httpServer.closeAllConnections?.();
 try{await app.close();await db.pg.close();process.exit(0)}
 catch(error){console.error('Preview shutdown failed',error);process.exit(1)}
}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
