import {randomUUID} from 'node:crypto';
import express from 'express';
import {toNodeHandler,fromNodeHeaders} from 'better-auth/node';
import type {createAuth} from './auth';
import type {DatabasePort} from './db';
import {RentalService,DomainError} from './domain';
import {EvidenceService} from './evidence';
import {HandoverService} from './handover';
import {HomeRecordService} from './home-record';
import {RepairService} from './repairs';
import {PassportService} from './passport';
import {myData} from './my-data';
import {ExportService} from './exports';
import {PropertyVerificationService} from './property-verification';
import {LifecycleService} from './lifecycle';
import {ReviewService} from './reviews';
import sharp from 'sharp';
import {loadAssistant} from './ai/claude';
import {DepositService} from './deposits';
import {AgreementService} from './agreements';
import {HomeSearchService} from './homes';
import {VisitService} from './visits';
import {FavouriteService,favouriteId} from './favourites';
import {AgreementChangeService} from './agreement-changes';
import {RenewalService} from './renewals';
import {StampingService} from './stamping';
import {ESetemAgent,loadStampConfig,readStampWebhook} from './stamp-agent';
import {JourneyService} from './journey';
import {MoveListService} from './move-list';
import {OfferLetterService} from './offer-letters';
import {DirectDepositService} from './direct-deposits';
import {JobService} from './jobs';
import {JudgeService} from './judge';
import {PaymentService} from './payments';
import {loadWhatsAppConfig,exampleSlipSVG,WhatsAppGateway,WhatsAppService} from './whatsapp';
import {tenancyFor} from './tenancy-access';
import {malaysiaToday} from './dates';
import {mapsConfig} from './maps';
import {ContactEmailService} from './identity-accounts';
import type {IdentityConfig} from './identity-config';
import {ZodError} from 'zod';

// Shared by the local Nest bootstrap and isolated real-HTTP tests.
export function mountApi(server:express.Express,pg:DatabasePort,auth:ReturnType<typeof createAuth>,baseURL:string,identity:Pick<IdentityConfig,'mode'|'providerId'|'label'>){
 const port=new URL(baseURL).port;
 const service=new RentalService(pg,baseURL),evidence=new EvidenceService(pg),handover=new HandoverService(pg),homeRecord=new HomeRecordService(pg),repairs=new RepairService(pg),moving=new MoveListService(pg),jobs=new JobService(pg),offers=new OfferLetterService(pg),direct=new DirectDepositService(pg),exports=new ExportService(pg),passports=new PassportService(pg,baseURL,{label:identity.label,practice:identity.mode==='mock'}),lifecycle=new LifecycleService(pg),reviews=new ReviewService(pg),propertyReview=new PropertyVerificationService(pg),contactEmail=new ContactEmailService(pg,baseURL);
 const assistant=loadAssistant(process.env),payments=new PaymentService(pg,malaysiaToday,assistant.read),judge=new JudgeService(pg,malaysiaToday,assistant.read,assistant.explain),deposits=new DepositService(pg,judge),journey=new JourneyService(pg),whatsapp=new WhatsAppService(pg,payments),whatsappConfig=loadWhatsAppConfig(process.env),gateway=whatsappConfig&&new WhatsAppGateway(whatsappConfig,whatsapp);
 // The preview has fictional people only, so it always uses the practice agent, even when a real one is set up.
 const practice=identity.mode==='mock',stampConfig=practice?null:loadStampConfig(process.env),agreements=new AgreementService(pg,malaysiaToday,assistant.advise),favourites=new FavouriteService(pg),homes=new HomeSearchService(pg),visits=new VisitService(pg),changes=new AgreementChangeService(pg),renewals=new RenewalService(pg),stamping=new StampingService(pg,agreements,stampConfig&&new ESetemAgent(stampConfig.key),practice);
 const identityView={mode:identity.mode,providerId:identity.providerId,label:identity.label};
server.use((req:any,res:any,next:any)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');if(req.path.startsWith('/api/'))res.setHeader('Cache-Control','no-store');if(req.path.startsWith('/api/')||req.path.startsWith('/passport'))res.setHeader('X-Robots-Tag','noindex, nofollow');if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host)){res.status(403).json({message:'Local preview only'});return}next();});
// Better Auth receives the original stream, before JSON parsing.
server.use('/api/auth',toNodeHandler(auth));
// WhatsApp signs the exact bytes it sends, so this reads them before any parsing. Without settings the address does not exist.
server.use('/webhooks/whatsapp',express.raw({type:()=>true,limit:'1mb'}),async(req:any,res:any)=>{
 if(!gateway)return res.status(404).json({message:'Not available'});
 if(req.method==='GET'){const challenge=gateway.verify(req.query);return challenge===null?res.sendStatus(403):res.type('text/plain').send(challenge)}
 if(req.method!=='POST')return res.sendStatus(405);
 try{await gateway.handle(req.body,req.headers['x-hub-signature-256']);res.sendStatus(200)}catch(e){if(e instanceof DomainError)return res.sendStatus(e.status);console.error('WhatsApp message failed:',e instanceof Error?e.message:'unknown');res.sendStatus(500)}
});
server.use('/webhooks/stamping',express.raw({type:()=>true,limit:'1mb'}),async(req:any,res:any)=>{
 if(!stampConfig)return res.status(404).json({message:'Not available'});if(req.method!=='POST')return res.sendStatus(405);
 try{const ref=readStampWebhook(req.body,req.headers,stampConfig.webhookSecret);if(ref)await stamping.fromAgent(ref);res.sendStatus(200)}catch(e){if(e instanceof DomainError)return res.sendStatus(e.status);console.error('Stamping message failed:',e instanceof Error?e.message:'unknown');res.sendStatus(500)}
});
server.use('/api/v1',express.json({limit:'3mb'}));
const limits=new Map<string,{count:number,until:number}>();
/** Each person has their own limit, so people who share one internet address do not block each other. */
function count(key:string,most:number){const now=Date.now();if(limits.size>20000)for(const [k,v] of limits)if(v.until<now)limits.delete(k);let l=limits.get(key);if(!l||l.until<now){l={count:0,until:now+60000};limits.set(key,l)}if(++l.count>most)throw new DomainError(429,'Too many requests. Try again in one minute.')}
server.use('/api/v1',async(req:any,res:any)=>{
 try{
 const origin=req.headers.origin;
 if(!['GET','HEAD'].includes(req.method)&&origin!==baseURL)throw new DomainError(403,'Request origin is not allowed');
 count(`address ${req.ip} ${req.path}`,1200);
 if(req.path==='/health')return res.json({app:'rental-trust-local',synthetic:true});
 // Local mail sink is intentionally operator-visible, contains synthetic mail only, and never exists in a production server.
 if(req.path==='/local-mail'&&req.method==='GET')return res.json((await pg.query('SELECT id,recipient,subject,link,created_at FROM mail ORDER BY created_at DESC LIMIT 50')).rows);
 const session=await auth.api.getSession({headers:fromNodeHeaders(req.headers)});
 count(`${session?`person ${session.user.id}`:`guest ${req.ip}`} ${req.path}`,120);
 // The screens ask this first. The label describes how the person signed in, never a verified identity.
 if(req.path==='/me'&&req.method==='GET')return res.json({identity:identityView,signedIn:!!session,...(session?{name:session.user.name,contactEmail:await contactEmail.status(session.user)}:{})});
 if(!session)throw new DomainError(401,'Please sign in');
 if(req.path==='/me/contact-email'&&req.method==='POST')return res.json(await contactEmail.request(session.user,req.body));
 if(req.path==='/me/contact-email/confirm'&&req.method==='POST')return res.json(await contactEmail.confirm(session.user,req.body));
 if(!session.user.emailVerified)throw new DomainError(403,'Confirm your contact email first');
 if(!session.user.email.endsWith('@example.invalid'))throw new DomainError(403,'Use a synthetic @example.invalid account in this preview');
 const user=session.user;
 if(req.path==='/dashboard'&&req.method==='GET'){const [news,money,fixes,asks,side,work]=await Promise.all([reviews.notices(user.id),journey.notices(user.id),repairs.notices(user.id),passports.notices(user),direct.notices(user.id),jobs.notices(user.id)]),board=await service.dashboard(user);return res.json({...board,nextSteps:[...fixes.steps,...asks,...board.nextSteps,...work,...side,...money,...news.steps],reviewCounts:news.published,openRepairs:fixes.open,reviewer:await propertyReview.isReviewer(user.id),user})}
 const picture=(png:Buffer)=>{res.setHeader('Content-Type','image/png');return res.send(png)};
 if(req.path==='/payments'&&req.method==='GET')return res.json(await payments.business(user.id,String(req.query.month||malaysiaToday().slice(0,7))));
 if(req.path==='/agency-deposits'&&req.method==='GET')return res.json(await deposits.agency(user.id));
 if(req.path==='/judge-cases'&&req.method==='GET')return res.json(await judge.queue(user.id));
 if(req.path==='/jobs'&&req.method==='GET')return res.json(await jobs.posted(user.id));
 if(req.path==='/jobs'&&req.method==='POST')return res.status(201).json(await jobs.post(user.id,req.body));
 if(req.path==='/vendor'&&req.method==='GET')return res.json(await jobs.work(user.id));
 if(req.path==='/vendor'&&req.method==='POST')return res.json(await jobs.saveProfile(user.id,req.body));
 const jm=req.path.match(/^\/(jobs|job-photos)\/([^/]+)\/(offer|act|lookup|picture)$/);
 if(jm){const [,on,jid,action]=jm,call=req.method+' '+on+'/'+action;
  if(call==='POST jobs/offer')return res.status(201).json(await jobs.offer(user.id,jid,req.body));
  if(call==='POST jobs/lookup')return res.json(await jobs.lookup(user.id,jid,req.body));
  if(call==='POST jobs/act')return res.json(await jobs.act(user.id,jid,req.body));
  if(call==='GET job-photos/picture'){res.setHeader('Content-Type','image/jpeg');return res.send(await jobs.photo(user.id,jid))}}
 const nm=req.path.match(/^\/(tenancies|slips|judge-cases|judge-files|agreements|renewals|agreement-changes)\/([^/]+)\/(agreement|agreement-check|sign|change|pdf|stamping|stamp-record|stamp-quote|stamp-send|stamp-refresh|stamp-practice-pay|stamp-picture|journey|move-list|offer|offer-remove|offer\.pdf|direct-deposits|chat|judge-cases|payments|slips|rent-account|whatsapp-code|whatsapp|example-slip|deposit|deposit-answer|deposit-pay-in|deposit-return|answer|picture|files|response|decision|renewal|agreement-changes)$/);
 if(nm){const [,on,nid,action]=nm,call=req.method+' '+on+'/'+action;
  if(call==='GET tenancies/journey')return res.json(await journey.view(user.id,nid));
  if(call==='GET tenancies/offer')return res.json(await offers.view(user.id,nid));
  if(call==='POST tenancies/offer')return res.status(201).json(await offers.write(user.id,nid,req.body));
  if(call==='POST tenancies/offer-remove')return res.json(await offers.remove(user.id,nid));
  if(call==='GET tenancies/offer.pdf'){const b=await offers.pdf(user.id,nid,practice);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="letter-of-offer.pdf"');return res.send(b)}
  if(call==='GET tenancies/direct-deposits')return res.json(await direct.view(user.id,nid));
  if(call==='POST tenancies/direct-deposits')return res.json(await direct.act(user.id,nid,req.body));
  if(call==='GET tenancies/move-list')return res.json(await moving.view(user.id,nid));
  if(call==='POST tenancies/move-list')return res.json(await moving.mark(user.id,nid,req.body));
  if(call==='GET tenancies/chat')return res.json(await judge.chat(user.id,nid));
  if(call==='POST tenancies/chat')return res.json(await judge.say(user.id,nid,req.body));
  if(call==='POST tenancies/judge-cases')return res.status(201).json(await judge.open(user.id,nid,req.body));
  if(call==='POST judge-cases/answer')return res.json(await judge.answer(user.id,nid,req.body));
  if(call==='POST judge-cases/files')return res.status(201).json(await judge.addFile(user.id,nid,req.body));
  if(call==='GET judge-cases/files')return res.json(await judge.files(user.id,nid));
  if(call==='GET judge-files/picture')return picture(await judge.picture(user.id,nid));
  if(call==='POST judge-cases/response')return res.json(await judge.respond(user.id,nid,req.body));
  if(call==='POST judge-cases/decision')return res.json(await judge.decide(user.id,nid,req.body));
  if(call==='GET tenancies/payments')return res.json({...await payments.view(user.id,nid),simulator:identity.mode==='mock'});
  if(call==='POST tenancies/slips')return res.status(201).json(await payments.submit(user.id,nid,req.body));
  if(call==='POST tenancies/rent-account')return res.json(await payments.saveAccount(user.id,nid,req.body));
  if(call==='POST tenancies/whatsapp-code')return res.json(await payments.linkCode(user.id,nid));
  if(call==='POST slips/answer')return res.json(await payments.answer(user.id,nid,req.body));
  if(call==='GET slips/picture')return picture(await payments.picture(user.id,nid));
  if(call==='GET tenancies/agreement')return res.json(await agreements.view(user.id,nid));
  if(call==='POST tenancies/agreement')return res.status(201).json(await agreements.write(user.id,nid,req.body));
  if(call==='POST tenancies/agreement-check')return res.json(await agreements.check(user.id,nid,req.body));
  if(call==='POST agreements/sign')return res.json(await agreements.sign(user.id,nid,req.body));
  if(call==='POST agreements/change')return res.json(await agreements.askChange(user.id,nid,req.body));
  if(call==='GET agreements/pdf'){const d=await agreements.pdf(user.id,nid,practice);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="${d.name}"`);return res.send(d.bytes)}
  if(call==='GET tenancies/agreement-changes')return res.json(await changes.view(user.id,nid));
  if(call==='POST tenancies/agreement-changes')return res.status(201).json(await changes.propose(user.id,nid,req.body));
  if(call==='POST agreement-changes/answer')return res.json(await changes.respond(user.id,nid,req.body));
  if(call==='GET agreement-changes/pdf'){const d=await changes.pdf(user.id,nid,practice);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="${d.name}"`);return res.send(d.bytes)}
  if(call==='GET tenancies/renewal')return res.json(await renewals.view(user.id,nid));
  if(call==='POST tenancies/renewal')return res.status(201).json(await renewals.propose(user.id,nid,req.body));
  if(call==='POST renewals/answer')return res.json(await renewals.respond(user.id,nid,req.body));
  if(call==='GET tenancies/stamping')return res.json(await stamping.view(user.id,nid));
  if(call==='POST tenancies/stamp-record')return res.status(201).json(await stamping.record(user.id,nid,req.body));
  if(call==='POST tenancies/stamp-quote')return res.json(await stamping.quote(user.id,nid,req.body));
  if(call==='POST tenancies/stamp-send')return res.status(201).json(await stamping.send(user,nid,req.body));
  if(call==='POST tenancies/stamp-refresh')return res.json(await stamping.refresh(user.id,nid));
  if(call==='POST tenancies/stamp-practice-pay')return res.json(await stamping.practicePay(user.id,nid));
  if(call==='GET tenancies/stamp-picture')return picture(await stamping.picture(user.id,nid));
  if(call==='GET tenancies/deposit')return res.json(await deposits.view(user.id,nid));
  if(call==='POST tenancies/deposit')return res.json(await deposits.propose(user.id,nid,req.body));
  if(call==='POST tenancies/deposit-answer')return res.json(await deposits.respond(user.id,nid,req.body));
  if(call==='POST tenancies/deposit-pay-in')return res.json(await deposits.payIn(user.id,nid));
  if(call==='POST tenancies/deposit-return')return res.json(await deposits.waive(user.id,nid));
  // The simulator stands in for a phone during local testing. It uses the same steps as the real service.
  if(identity.mode==='mock'&&['whatsapp','example-slip'].includes(action)){
   const t=await tenancyFor(pg,user.id,nid),phone='test-'+user.id;if(t.side!=='tenant')throw new DomainError(403,'The tenant uses this chat');
   if(call==='GET tenancies/whatsapp')return res.json(await whatsapp.conversation(phone));
   if(call==='POST tenancies/whatsapp'){const text=typeof req.body?.text==='string'?req.body.text.slice(0,1000):undefined,img=typeof req.body?.imageBase64==='string'?req.body.imageBase64:null;if(!text&&!img)throw new DomainError(422,'Write a message or choose a picture');await whatsapp.receive({id:'test-'+randomUUID(),phone,text,...(img?{image:async()=>img}:{})});return res.json(await whatsapp.conversation(phone))}
   if(call==='GET tenancies/example-slip'){const v=await payments.view(user.id,nid),next=v.months.find(m=>m.state!=='paid');return picture(await sharp(Buffer.from(exampleSlipSVG({amount:next?next.amount-next.paid:t.rent,paidOn:malaysiaToday(),payee:v.account?.payee_name||'ACCOUNT NOT SET',last4:v.account?.last4||'0000',reference:'EX'+Date.now().toString().slice(-10)}))).png().toBuffer())}
  }
 }
 if(req.path==='/reviews'&&req.method==='GET')return res.json(await reviews.mine(user.id));
 if(req.path==='/review-cases'&&req.method==='GET')return res.json(await reviews.queue(user.id));
 const rm=req.path.match(/^\/(tenancies|reviews|review-cases|properties|invitations)\/([^/]+)\/(offer|review|reply|report|decision|appeal|reviews)$/);
 if(rm){const [,on,rid,action]=rm,call=req.method+' '+on+'/'+action;
  if(call==='POST tenancies/review')return res.json(await reviews.submit(user.id,rid,req.body));
  if(call==='POST reviews/reply')return res.json(await reviews.reply(user.id,rid,req.body));
  if(call==='POST reviews/report')return res.json(await reviews.report(user.id,rid,req.body));
  if(call==='POST review-cases/decision')return res.json(await reviews.decide(user.id,rid,req.body));
  if(call==='POST review-cases/appeal')return res.json(await reviews.appeal(user.id,rid,req.body));
  if(call==='GET properties/reviews')return res.json(await reviews.forListing(rid));
  if(call==='GET invitations/offer')return res.json(await offers.forInvitation(user,rid));
  if(call==='GET invitations/reviews')return res.json(await reviews.forInvitation(user,rid));
 }
 if(req.path==='/property-reviews'&&req.method==='GET')return res.json(await propertyReview.listQueue(user.id));
 if(req.path==='/location-reviews'&&req.method==='GET')return res.json(await propertyReview.listLocationQueue(user.id));
 let pv=req.path.match(/^\/properties\/([^/]+)\/location-decision$/);
 if(pv&&req.method==='POST')return res.json(await propertyReview.decideLocation(user.id,pv[1],req.body));
 pv=req.path.match(/^\/properties\/([^/]+)\/verification$/);
 if(pv&&req.method==='GET')return res.json(await propertyReview.details(user.id,pv[1]));
 if(pv&&req.method==='POST')return res.json(await propertyReview.saveRelationship(user.id,pv[1],req.body));
 pv=req.path.match(/^\/properties\/([^/]+)\/verification\/submit$/);
 if(pv&&req.method==='POST')return res.json(await propertyReview.submit(user.id,pv[1]));
 pv=req.path.match(/^\/properties\/([^/]+)\/verification\/decision$/);
 if(pv&&req.method==='POST')return res.json(await propertyReview.decide(user.id,pv[1],req.body));
 pv=req.path.match(/^\/properties\/([^/]+)\/evidence$/);
 if(pv&&req.method==='POST')return res.status(201).json(await propertyReview.uploadEvidence(user.id,pv[1],req.body));
 pv=req.path.match(/^\/property-evidence\/([^/]+)\/download$/);
 if(pv&&req.method==='GET'){const d=await propertyReview.evidenceBytes(user.id,pv[1]);res.setHeader('Content-Type','text/plain; charset=utf-8');res.setHeader('Content-Disposition',`attachment; filename="${d.filename}"`);res.setHeader('Content-Security-Policy',"sandbox; default-src 'none'");return res.send(d.bytes)}
 pv=req.path.match(/^\/properties\/([^/]+)\/photos$/);
 if(pv&&req.method==='POST')return res.status(201).json(await propertyReview.uploadPhoto(user.id,pv[1],req.body));
 pv=req.path.match(/^\/property-photos\/([^/]+)$/);
 if(pv&&req.method==='GET'){const d=await propertyReview.photoBytes(user.id,pv[1]);res.setHeader('Content-Type',d.mime);return res.send(d.bytes)}
 if(pv&&req.method==='POST')return res.json(await propertyReview.photoAction(user.id,pv[1],req.body));
 if(req.path==='/maps/config'&&req.method==='GET')return res.json(mapsConfig());
 if(req.path==='/me/role'&&req.method==='POST')return res.json(await service.selectRole(user.id,req.body));
 if(req.path==='/me/setup'&&req.method==='POST')return res.json(await service.completeSetup(user.id,req.body));
 if(req.path==='/viewings'&&req.method==='POST')return res.status(201).json(await service.recordViewing(user.id,req.body));
 const viewingMatch=req.path.match(/^\/viewings\/([^/]+)\/respond$/);if(viewingMatch&&req.method==='POST')return res.json(await service.respondViewing(user.id,viewingMatch[1],req.body));
 if(req.path==='/properties'&&req.method==='POST')return res.status(201).json(await service.createProperty(user.id,req.body));
 if(req.path==='/listings'&&req.method==='GET')return res.json({homes:await homes.list(user.id),gone:await homes.gone(user.id)});
 if(req.path==='/listing-reports'&&req.method==='GET')return res.json(await homes.queue(user.id));
 if(req.path==='/visits'&&req.method==='GET')return res.json(await visits.all(user.id));
 const vm=req.path.match(/^\/(listings|properties|visits|visit-times)\/([^/]+)\/(visit|visit-times|answer|cancel|outcome|remove)$/);
 if(vm){const call=`${req.method} ${vm[1]} ${vm[3]}`,vid=vm[2];
  if(call==='GET listings visit-times')return res.json(await visits.open(user.id,vid));
  if(call==='POST listings visit')return res.status(201).json(await visits.ask(user.id,vid,req.body));
  if(call==='POST properties visit-times')return res.status(201).json(await visits.addTimes(user.id,vid,req.body));
  if(call==='POST visit-times remove')return res.json(await visits.removeTime(user.id,vid));
  if(call==='POST visits answer')return res.json(await visits.answer(user.id,vid,req.body));
  if(call==='POST visits cancel')return res.json(await visits.cancel(user.id,vid,req.body));
  if(call==='POST visits outcome')return res.json(await visits.outcome(user.id,vid,req.body));
 }
 const lm=req.path.match(/^\/(listings|listing-reports)\/([^/]+)(?:\/(save|report|decision))?$/);
 if(lm){const call=[req.method,lm[1],lm[3]].filter(Boolean).join(' ');
  if(call==='GET listings')return res.json(await homes.one(user.id,lm[2]));
  if(call==='POST listings save')return res.json(await homes.save(user.id,lm[2],req.body));
  if(call==='POST listings report')return res.status(201).json(await homes.report(user.id,lm[2],req.body));
  if(call==='POST listing-reports decision')return res.json(await homes.decide(user.id,lm[2],req.body));
 }
 const listingMatch=req.path.match(/^\/properties\/([^/]+)\/listing$/);if(listingMatch&&req.method==='POST')return res.json(await service.saveListing(user.id,listingMatch[1],req.body));
 const listingStatusMatch=req.path.match(/^\/properties\/([^/]+)\/listing-status$/);if(listingStatusMatch&&req.method==='POST')return res.json(await service.changeListingStatus(user.id,listingStatusMatch[1],req.body));
 const listingHistoryMatch=req.path.match(/^\/properties\/([^/]+)\/location-history$/);if(listingHistoryMatch&&req.method==='GET')return res.json(await service.listingHistory(user.id,listingHistoryMatch[1]));
 const propertyLocationMatch=req.path.match(/^\/properties\/([^/]+)\/location$/);if(propertyLocationMatch&&req.method==='POST')return res.json(await service.confirmLocation(user.id,propertyLocationMatch[1],req.body));
 if(req.path==='/tenancies'&&req.method==='POST')return res.status(201).json(await service.createTenancy(user.id,req.body));
 const change=req.path.match(/^\/(tenancies|proposals|disputes)\/([^/]+)\/(terms|cancel|proposals|disputes|respond|withdraw|resolve)$/);
 if(change&&req.method==='POST'){
  const [,kind,cid,action]=change;
  if(kind==='tenancies'&&action==='terms')return res.json(await lifecycle.editTerms(user.id,cid,req.body));
  if(kind==='tenancies'&&action==='cancel')return res.json(await lifecycle.cancelDraft(user.id,cid));
  if(kind==='tenancies'&&action==='proposals')return res.status(201).json(await lifecycle.propose(user.id,cid,req.body));
  if(kind==='tenancies'&&action==='disputes')return res.status(201).json(await lifecycle.openDispute(user.id,cid,req.body));
  if(kind==='proposals'&&action==='respond')return res.json(await lifecycle.respond(user.id,cid,req.body));
  if(kind==='proposals'&&action==='withdraw')return res.json(await lifecycle.withdraw(user.id,cid));
  if(kind==='disputes'&&action==='resolve')return res.json(await lifecycle.resolveDispute(user.id,cid,req.body));
 }
 const hr=req.path.match(/^\/(tenancies|handover-drafts|handover-photos|handovers)\/([^/]+)\/(home-record|change|share|discard|picture|accept|pdf)$/);
 if(hr){const [,on,hid,action]=hr,call=req.method+' '+on+'/'+action;
  if(call==='GET tenancies/home-record')return res.json(await homeRecord.view(user.id,hid));
  if(call==='POST tenancies/home-record')return res.status(201).json(await homeRecord.start(user.id,hid,req.body));
  if(call==='POST handover-drafts/change')return res.json(await homeRecord.change(user.id,hid,req.body));
  if(call==='POST handover-drafts/share')return res.status(201).json(await homeRecord.share(user.id,hid,req.body));
  if(call==='POST handover-drafts/discard')return res.json(await homeRecord.discard(user.id,hid));
  if(call==='GET handover-photos/picture'){const jpeg=await homeRecord.photo(user.id,hid);res.setHeader('Content-Type','image/jpeg');return res.send(jpeg)}
  if(call==='POST handovers/accept')return res.json(await handover.accept(user.id,hid));
  if(call==='GET handovers/pdf'){const d=await homeRecord.pdf(user.id,hid,practice);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="${d.name}"`);return res.send(d.bytes)}
 }
 if(req.path==='/my-data'&&req.method==='GET'){res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="my-rental-trust-data.html"');return res.send(await myData(pg,user.id))}
 const copy=req.path.match(/^\/tenancies\/([^/]+)\/(rent-record\.pdf|messages\.html|dates\.ics)$/);
 if(copy&&req.method==='GET'){const [,tid,name]=copy,body=name==='rent-record.pdf'?await exports.rent(user.id,tid,practice):name==='messages.html'?await exports.messages(user.id,tid):await exports.calendar(user.id,tid);res.setHeader('Content-Type',name==='rent-record.pdf'?'application/pdf':name==='messages.html'?'text/html; charset=utf-8':'text/calendar; charset=utf-8');res.setHeader('Content-Disposition',`attachment; filename="${name}"`);return res.send(body)}
 const fav=req.path.match(/^\/favourites(?:\/([^/]+)\/remove)?$/);
 if(fav&&!fav[1]&&req.method==='GET')return res.json(await favourites.list(user.id));
 if(fav&&req.method==='POST')return fav[1]?res.json(await favourites.remove(user.id,favouriteId.parse(fav[1]))):res.status(201).json(await favourites.add(user.id,req.body));
 const pp=req.path.match(/^\/passport(?:\/(preview|shares|received))?$/)||req.path.match(/^\/(passport-shares|passport-requests|tenancies)\/([^/]+)\/(open|live|stop|decline|passport-request)$/);
 if(pp){const call=req.method+' '+pp.slice(1).filter((x:string|undefined,i:number)=>x&&i!==1).join('/'),pid=pp[2];
  if(call==='GET ')return res.json(await passports.mine(user));
  if(call==='POST preview')return res.json(await passports.preview(user.id,req.body));
  if(call==='POST shares')return res.status(201).json(await passports.share(user,req.body));
  if(call==='GET received')return res.json(await passports.received(user.id));
  if(call==='POST passport-shares/open')return res.json(await passports.open(user.id,pid,req.body));
  if(call==='GET passport-shares/live')return res.json(await passports.live(user.id,pid));
  if(call==='POST passport-shares/stop')return res.json(await passports.stop(user.id,pid));
  if(call==='POST passport-requests/decline')return res.json(await passports.decline(user,pid));
  if(call==='POST tenancies/passport-request')return res.status(201).json(await passports.ask(user.id,pid));
 }
 const fix=req.path.match(/^\/(tenancies|repairs|repair-photos)\/([^/]+)\/(repairs|act|picture)$/);
 if(fix){const [,on,fid,action]=fix,call=req.method+' '+on+'/'+action;
  if(call==='GET tenancies/repairs')return res.json(await repairs.view(user.id,fid));
  if(call==='POST tenancies/repairs')return res.status(201).json(await repairs.report(user.id,fid,req.body));
  if(call==='POST repairs/act')return res.json(await repairs.act(user.id,fid,req.body));
  if(call==='GET repair-photos/picture'){const jpeg=await repairs.photo(user.id,fid);res.setHeader('Content-Type','image/jpeg');return res.send(jpeg)}
 }
 let hm=req.path.match(/^\/tenancies\/([^/]+)\/handovers$/);
 if(hm&&req.method==='GET')return res.json(await handover.list(user.id,hm[1]));
 if(hm&&req.method==='POST')return res.status(201).json(await handover.create(user.id,hm[1],req.body));
 hm=req.path.match(/^\/handovers\/([^/]+)\/respond$/);
 if(hm&&req.method==='POST')return res.json(await handover.respond(user.id,hm[1],req.body));
 hm=req.path.match(/^\/tenancies\/([^/]+)\/handover-export$/);
 if(hm&&req.method==='GET'){const pack=await handover.export(user.id,hm[1]);res.setHeader('Content-Disposition','attachment; filename="fictional-handover-record.json"');return res.json(pack);}
 let em=req.path.match(/^\/tenancies\/([^/]+)\/documents$/);
 if(em&&req.method==='GET')return res.json(await evidence.list(user.id,em[1]));
 if(em&&req.method==='POST')return res.status(201).json(await evidence.upload(user.id,em[1],req.body));
 em=req.path.match(/^\/documents\/([^/]+)\/download$/);
 if(em&&req.method==='GET'){const d=await evidence.download(user.id,em[1]);res.setHeader('Content-Type','text/plain; charset=utf-8');res.setHeader('Content-Disposition',`attachment; filename="${d.filename}"`);res.setHeader('Content-Security-Policy',"sandbox; default-src 'none'");return res.send(d.bytes);}
 em=req.path.match(/^\/documents\/([^/]+)\/respond$/);
 if(em&&req.method==='POST')return res.json(await evidence.respond(user.id,em[1],req.body));
 let m=req.path.match(/^\/tenancies\/([^/]+)\/invite$/);if(m&&req.method==='POST')return res.status(201).json(await service.invite(user.id,m[1],req.body));
 m=req.path.match(/^\/tenancies\/([^/]+)\/revoke$/);if(m&&req.method==='POST')return res.json(await service.revoke(user.id,m[1]));
 m=req.path.match(/^\/invitations\/([^/]+)\/respond$/);if(m&&req.method==='POST')return res.json(await service.respond(user,m[1],req.body));
 throw new DomainError(404,'Page not available');
 }catch(e){if(e instanceof DomainError)return res.status(e.status).json({message:e.message});if(e instanceof ZodError)return res.status(422).json({message:e.issues.map(i=>i.message).join('. ')});console.error('API operation failed',e instanceof Error?e.name:'error');res.status(500).json({message:'Unable to save. Please retry; no success has been assumed.'});}
});
server.use('/api/v1',(err:any,req:any,res:any,next:any)=>{if(err?.type==='entity.too.large')return res.status(413).json({message:'File request is too large. Use a file up to 2 MB.'});if(err?.type==='charset.unsupported'||err?.type==='encoding.unsupported')return res.status(415).json({message:'Unsupported request encoding. Use UTF-8 JSON.'});if(err instanceof SyntaxError||err?.type==='entity.parse.failed')return res.status(400).json({message:'Invalid request body'});console.error('API middleware failed',err instanceof Error?err.name:'error');return res.status(500).json({message:'Unable to process request'});});
}
