const { randomBytes } = require('crypto');
const { createRateLimiter, clientIp } = require('./securityUtils');
const {fieldFor,keyFor,feedbackInput,feedbackFor,feedbackSummary}=require('./lineupTeamFeedback');
const {MAX_MOOD_VOTES,moodPollId,moodVoterKey,moodSummary,moodSnapshot}=require('./lineupMood');
const { defaultQuestions,grassQuestions,DEFAULT_HINT,DEFAULT_GRASS_HINT,matchEvent,digest,tokenHash,loginParts,trainerCredential,questions,snapshot,windowFields,state,publicStatus,publicAttempt,missingPhotoIds,withShowPhotos,eligibleShowPlayers,statistics,fail } = require('./lineupShowUtils');
module.exports=function register({app,Show,Attempt,Trainer,Squad,Player,requireAdmin,secret}) {
 const wrap=fn=>async(req,res)=>{res.set('Cache-Control','no-store');try{await fn(req,res);}catch(e){res.status(e.status||500).json({error:e.status?e.message:'Mannschaftskader konnte nicht verarbeitet werden. Bitte erneut versuchen.'});}};
 const latest=()=>Show.findOne({}).sort({createdAt:-1,_id:-1}).lean();
 const adminView=s=>s?{id:String(s._id),eventId:s.eventId,surface:s.surface||'hall',showPhotos:s.showPhotos!==false,title:s.title,date:s.date,releaseAt:s.releaseAt,closeAt:s.closeAt,paused:s.paused,hint:s.hint,questions:s.questions,teams:s.teams,registered:s.players.length+(s.accessPlayers?.length||0)}:null;
 const publicPath='/lineup-show', adminPath='/lineup-show/admin';
 const trainerList=async()=> (await Trainer.find({}).sort({name:1}).select('key name enabled').lean()).map(({key,name,enabled})=>({key,name,enabled}));
 const activeTrainer=(parts)=>Trainer.findOne({key:parts.key,enabled:true,digest:digest(secret,'lineup-trainer',parts.name,parts.year)}).select('key name').lean();
 const failures=new Map();
 const identityLimit=createRateLimiter(8,15*60*1000);
 const publicLimit=createRateLimiter(400,60*1000);
 function limitPublic(req){if(!publicLimit.take(clientIp(req)))fail('Zu viele Anfragen. Bitte versuche es gleich noch einmal.',429);}
 function limit(req){
  const key=req.ip||'unknown',now=Date.now();
  for(const [k,v] of failures) if(v.end<now) failures.delete(k);
  let row=failures.get(key);if(!row){if(failures.size>=10000)fail('Bitte später erneut versuchen.',429);row={end:now+10*60*1000,count:0,total:0};failures.set(key,row);}
  if(row.count>=12||row.total>=40) fail('Zu viele Anmeldeversuche. Bitte warte einige Minuten.',429);
  row.total++;return row;
 }
 async function active(req){
  limitPublic(req);
  const show=await latest();if(state(show)!=='open')fail('Die Mannschaftskader-Show ist nicht freigeschaltet.',403);return show;
 }
 async function attemptFor(req,show) {
  const token=String(req.body?.token||'');if(!/^[a-f0-9]{64}$/.test(token))fail('Bitte erneut anmelden.',401);
  const a=await Attempt.findOne({showId:String(show._id),tokenHash:tokenHash(token),expiresAt:{$gt:new Date()}}).lean();
  if(!a)fail('Bitte erneut anmelden.',401);if(a.trainer===true){const t=await Trainer.findOne({key:a.playerId.slice(8),enabled:true}).select('updatedAt').lean();if(!t||+new Date(t.updatedAt)>+new Date(a.loggedInAt))fail('Bitte erneut anmelden.',401);}return a;
 }
 // Resolve only the saved participants, after the quiz. No roster or photo lookup
 // occurs on the public status page or before the two-step reveal.
 async function showWithPhotos(show){
  const needed=missingPhotoIds(show),ids=needed.filter(id=>/^p:[a-f0-9]{24}$/i.test(id)).map(id=>id.slice(2)),guestIds=new Set(needed.filter(id=>id.startsWith('g:')).map(id=>id.slice(2))),photos=new Map();
  if(ids.length){const rows=await Player.find({_id:{$in:ids},isTrainer:{$ne:true}}).select('photo').lean();for(const p of rows)photos.set('p:'+p._id,p.photo||'');}
  if(guestIds.size){const doc=await Squad.findOne({key:'squads'}).select('profiles').lean();for(const p of doc?.profiles||[])if(!p.playerId&&guestIds.has(String(p._id)))photos.set('g:'+p._id,p.photo||'');}
  return withShowPhotos(show,photos);
 }
 async function responseFor(show,attempt){
  if(attempt.answers.length===show.questions.length&&(attempt.teamsShownAt||attempt.revealedAt)){
   const own={teamFeedback:feedbackFor(secret,show,attempt),...(attempt.revealedAt?{lineupFeedback:feedbackFor(secret,show,attempt,'lineup')}:{})};
   try{return {...publicAttempt(await showWithPhotos(show),attempt),...own};}catch{return {...publicAttempt(withShowPhotos(show),attempt),...own};}
  }
  return publicAttempt(show,attempt);
 }
 async function currentAccess(show){
  const [doc,people]=await Promise.all([Squad.findOne({key:'squads'}).select('profiles').lean(),Player.find({isTrainer:{$ne:true},inactive:{$ne:true}}).select('name inactive').lean()]);
  const profiles=doc?.profiles||[];
  return eligibleShowPlayers(show,people.map(p=>({...profiles.find(c=>c.playerId===String(p._id)),id:'p:'+p._id,name:p.name,inactive:p.inactive})),secret);
 }
 // The waiting-room poll is anonymous, scoped to this publication and separate
 // from the player/trainer login and quiz logs. Only aggregate counts go public.
 const moodLimits=new Map();
 function limitMood(req){
  const key=req.ip||'unknown',now=Date.now();
  for(const [k,v] of moodLimits)if(v.until<=now)moodLimits.delete(k);
  let row=moodLimits.get(key);
  if(!row){if(moodLimits.size>=10000)fail('Bitte versuche es gleich noch einmal.',429);row={until:now+60000,count:0};moodLimits.set(key,row);}
  if(++row.count>120)fail('Bitte versuche es in einer Minute erneut.',429);
 }
 app.get(publicPath+'/status',wrap(async(req,res)=>{
  limitPublic(req);
  const show=await latest(),result=publicStatus(show);
  res.json({...result,...(result.status==='scheduled'?{mood:moodSnapshot(secret,show)}:{})});
 }));
 app.post(publicPath+'/mood',wrap(async(req,res)=>{
  const {pollId,voter,level}=req.body||{};
  if(typeof voter!=='string'||!/^[a-f0-9]{32}$/.test(voter)||typeof pollId!=='string'||!/^[a-f0-9]{64}$/.test(pollId)||!Number.isInteger(level)||level<0||level>4)fail('Bitte einen Smiley auswählen.');
  limitMood(req);
  const show=await latest();
  if(state(show)!=='scheduled'||moodPollId(secret,show)!==pollId)fail('Diese Abstimmung ist nicht mehr geöffnet. Bitte neu laden.',409);
  const key=moodVoterKey(secret,show,voter),path='moodVotes.'+key;
  const voteValue=s=>s.moodVotes instanceof Map?s.moodVotes.get(key):s.moodVotes?.[key];
  function existingVote(s){
   const selectedLevel=voteValue(s);
   if(!Number.isInteger(selectedLevel)||selectedLevel<0||selectedLevel>4)return false;
   const result={...moodSnapshot(secret,s),selectedLevel};
   if(level===selectedLevel)res.json(result);
   else res.status(409).json({...result,error:'Du hast bereits abgestimmt. Deine erste Stimme bleibt bestehen.'});
   return true;
  }
  if(existingVote(show))return;
  // A conditional atomic write ensures the very first vote wins permanently,
  // even when a device submits two different choices concurrently.
  const updated=await Show.findOneAndUpdate({_id:show._id,paused:{$ne:true},releaseAt:{$gt:new Date()},[path]:{$exists:false},$expr:{$lt:[{$size:{$objectToArray:{$ifNull:['$moodVotes',{}]}}},MAX_MOOD_VOTES]}},{$set:{[path]:level},$inc:{moodRevision:1}},{new:true,runValidators:true}).select('moodVotes moodRevision releaseAt paused').lean();
  if(updated)return res.json({...moodSnapshot(secret,updated),selectedLevel:level});
  // A duplicate or retried submission may have won the race. Return only that
  // browser's existing selection alongside the aggregate, never any voter keys.
  const current=await latest();
  if(state(current)==='scheduled'&&moodPollId(secret,current)===pollId&&existingVote(current))return;
  fail('Abstimmung nicht mehr verfügbar. Bitte aktualisieren.',409);
 }));
 app.post(publicPath+'/login',wrap(async(req,res)=>{
  const row=limit(req),parts=loginParts(req.body);
  if(parts&&!identityLimit.take(parts.key))fail('Zu viele Anmeldeversuche. Bitte warte einige Minuten.',429);
  const show=await active(req);
  const eligible=parts?await currentAccess(show):[];
  const matches=parts?eligible.filter(p=>p.digest===digest(secret,show._id,parts.name,parts.year)):[];
  if(matches.length>1){row.count++;fail('Anmeldecode ist nicht eindeutig. Bitte den Trainer kontaktieren.',401);}
  const player=matches[0];
  const trainer=!player&&parts?await activeTrainer(parts):null;
  if(!player&&!trainer){row.count++;fail('Vorname oder Geburtsjahr stimmt nicht.',401);}
  const token=randomBytes(32).toString('hex'), now=new Date();
  const a=await Attempt.create({showId:String(show._id),playerId:player?player.id:'trainer:'+trainer.key,trainer:!!trainer,trainerName:trainer?.name||'',playerName:player?.name||'',tokenHash:tokenHash(token),loggedInAt:now,answers:[],answeredAt:[],expiresAt:new Date(+new Date(show.closeAt)+30*86400000)});
  const current=await latest();
  if(String(current?._id)!==String(show._id)||state(current)!=='open'){await Attempt.deleteOne({_id:a._id});fail('Die Mannschaftskader-Show ist nicht mehr freigeschaltet.',403);}
  res.json({token,...publicAttempt(show,a)});
 }));
 app.post(publicPath+'/session',wrap(async(req,res)=>{const show=await active(req),a=await attemptFor(req,show);res.json(await responseFor(show,a));}));
 app.post(publicPath+'/answer',wrap(async(req,res)=>{
  const show=await active(req),a=await attemptFor(req,show),{index,answer}=req.body||{};
  if(!Number.isInteger(index)||index<0||index>=show.questions.length||!Number.isInteger(answer)||answer<0||answer>2)fail('Ungültige Antwort.');
  if(index<a.answers.length)return res.json(await responseFor(show,a));
  if(index!==a.answers.length)fail('Bitte die Fragen der Reihe nach beantworten.');
  const saved=await Attempt.findOneAndUpdate({_id:a._id,['answers.'+index]:{$exists:false}},{$push:{answers:answer,answeredAt:new Date()}},{new:true}).lean();
  if(!saved)fail('Antwort wurde bereits gespeichert. Bitte neu laden.',409);
  res.json(publicAttempt(show,saved));
 }));
 app.post(publicPath+'/reveal',wrap(async(req,res)=>{
  const show=await active(req),a=await attemptFor(req,show);
  if(a.answers.length!==show.questions.length)fail('Bitte zuerst alle sieben Fragen beantworten.');
  const saved=a.teamsShownAt||a.revealedAt?a:await Attempt.findOneAndUpdate({_id:a._id,teamsShownAt:{$exists:false}},{$set:{teamsShownAt:new Date()}},{new:true}).lean();
  res.json(await responseFor(show,saved||await Attempt.findById(a._id).lean()));
 }));
 app.post(publicPath+'/lineup',wrap(async(req,res)=>{
  const show=await active(req),a=await attemptFor(req,show);
  if(a.answers.length!==show.questions.length||!a.teamsShownAt&&!a.revealedAt)fail('Bitte zuerst die Teams enthüllen.');
  const saved=a.revealedAt?a:await Attempt.findOneAndUpdate({_id:a._id,revealedAt:{$exists:false}},{$set:{revealedAt:new Date()}},{new:true}).lean();
  res.json(await responseFor(show,saved||await Attempt.findById(a._id).lean()));
 }));
 // Feedback requires a valid session and actual team reveal. A player has one
 // entry per publication, even after re-login; no names or login codes are stored.
 function saveFeedback(kind){return wrap(async(req,res)=>{
  const show=await active(req),a=await attemptFor(req,show);
  const seen=kind==='lineup'?!!a.revealedAt:!!(a.teamsShownAt||a.revealedAt);
  if(a.answers.length!==show.questions.length||!seen)fail(kind==='lineup'?'Bitte zuerst die Startaufstellung ansehen.':'Bitte zuerst die Teams ansehen.',403);
  const fields=feedbackInput(req.body,a.trainer),key=keyFor(secret,show,a,kind),field=fieldFor(kind),now=new Date();
  const updated=await Show.findOneAndUpdate({_id:show._id,paused:{$ne:true},releaseAt:{$lte:now},closeAt:{$gt:now}},{$set:{[field+'.'+key]:fields}},{new:true,runValidators:true}).select(field).lean();
  if(!updated)fail('Die Rückmeldung kann nicht mehr gespeichert werden.',409);
  const own=feedbackFor(secret,updated,a,kind);
  if(!own)fail('Rückmeldung konnte nicht gespeichert werden. Bitte erneut versuchen.',503);
  res.json({[field]:own});
 });}
 app.post(publicPath+'/team-feedback',saveFeedback('team'));
 app.post(publicPath+'/lineup-feedback',saveFeedback('lineup'));
 // Delete exactly the requested publication IDs. Confirm the result in MongoDB,
 // including expired attempts which could still be waiting for the TTL cleanup.
 const validShowId=id=>typeof id==='string'&&/^[a-f0-9]{24}$/i.test(id);
 async function clearAttempts(ids){
  if(!ids.length)return 0;
  const filter={showId:{$in:ids}},result=await Attempt.deleteMany(filter);
  if(result?.acknowledged===false||await Attempt.countDocuments(filter)!==0)fail('Protokoll konnte nicht vollständig gelöscht werden. Bitte erneut versuchen.',503);
  return result?.deletedCount||0;
 }
 async function deleteOldPublications(ids){
  if(!ids.length)return {ok:true,deletedShows:0,deletedAttempts:0};
  const initial=await clearAttempts(ids),filter={_id:{$in:ids}};
  const result=await Show.deleteMany(filter);
  if(result?.acknowledged===false||await Show.countDocuments(filter)!==0)fail('Alte Veröffentlichung konnte nicht vollständig entfernt werden. Bitte erneut versuchen.',503);
  // Idempotent second pass also cleans up a request that completed just before removal.
  const extra=await clearAttempts(ids);
  return {ok:true,deletedShows:result?.deletedCount||0,deletedAttempts:initial+extra};
 }
 app.get(adminPath,requireAdmin,wrap(async(_req,res)=>{
  const [show,history,trainers]=await Promise.all([latest(),Show.find({}).sort({createdAt:-1,_id:-1}).select('title date releaseAt closeAt paused surface moodVotes teamFeedback lineupFeedback').lean(),trainerList()]);
  const ids=history.map(x=>String(x._id));
  const counts=ids.length?await Attempt.aggregate([{$match:{showId:{$in:ids}}},{$group:{_id:'$showId',count:{$sum:1}}}]):[];
  const byId=new Map(counts.map(x=>[String(x._id),x.count]));
  res.json({active:adminView(show?await showWithPhotos(show).catch(()=>withShowPhotos(show)):null),history:history.map(x=>({id:String(x._id),title:x.title,date:x.date,surface:x.surface||'hall',releaseAt:x.releaseAt,closeAt:x.closeAt,paused:x.paused,isCurrent:String(x._id)===String(show?._id),attemptCount:byId.get(String(x._id))||0,mood:moodSummary(x),teamFeedback:feedbackSummary(x),lineupFeedback:feedbackSummary(x,false,'lineup'),canClear:String(x._id)!==String(show?._id)||state(x)!=='open'})),defaults:defaultQuestions,grassDefaults:grassQuestions,defaultHint:DEFAULT_HINT,grassHint:DEFAULT_GRASS_HINT,trainers});
 }));
 app.post(adminPath+'/trainers',requireAdmin,wrap(async(req,res)=>{
  const fields=trainerCredential(req.body,secret);
  // Only an authenticated admin can register a new trainer credential; never return the digest.
  await Trainer.updateOne({key:fields.key},{$set:fields},{upsert:true});
  res.json({trainers:await trainerList()});
 }));
 app.post(adminPath+'/trainers/disable',requireAdmin,wrap(async(req,res)=>{
  const key=String(req.body?.key||'');
  if(!key||key.length>50)fail('Ungültiger Trainerzugang.');
  await Trainer.updateOne({key},{$set:{enabled:false,updatedAt:new Date()}});
  res.json({trainers:await trainerList()});
 }));
 app.post(adminPath+'/publish',requireAdmin,wrap(async(req,res)=>{
  const input=req.body||{}, current=await latest();
  if(String(current?._id||'')!==String(input.expectedId||''))fail('Die Veröffentlichung wurde inzwischen geändert. Bitte neu laden.',409);
  const time=windowFields(input),quiz=questions(input.questions);
  const hint=String(input.hint||'').trim();if(!hint||hint.length>1000)fail('Bitte einen Hinweis eintragen.');
  const surface=input.surface==='grass'?'grass':'hall';if(input.surface&&!['grass','hall'].includes(input.surface))fail('Ungültiger Spieltyp.');
  const doc=await Squad.findOne({key:'squads'}).lean(),event=matchEvent(doc,surface,input.eventId);
  if(!event)fail('Spiel oder Turnier nicht gefunden.',404);
  const people=await Player.find({isTrainer:{$ne:true}}).select('name inactive photo').lean();
  const profiles=doc.profiles||[];
  const candidates=[...people.map(p=>({...profiles.find(c=>c.playerId===String(p._id)),id:'p:'+p._id,name:p.name,inactive:p.inactive,photo:p.photo||''})),...profiles.filter(p=>!p.playerId).map(p=>({...p,id:'g:'+p._id}))];
  const show=new Show({eventId:String(input.eventId),surface,showPhotos:input.showPhotos!==false,...time,expiresAt:new Date(+time.closeAt+30*86400000),hint,questions:quiz,createdBy:req.auth.username});
  Object.assign(show,snapshot(event,candidates,secret,show._id,input.showPhotos!==false));
  // Publish creates an immutable quiz/lineup version; previous logs remain available.
  await show.save();if(current)await Show.findByIdAndUpdate(current._id,{$set:{paused:true}});res.json({active:adminView(show.toObject())});
 }));
 app.post(adminPath+'/settings',requireAdmin,wrap(async(req,res)=>{
  const s=await latest();if(!s||String(s._id)!==String(req.body?.id))fail('Bitte neu laden.',409);
  const fields={paused:req.body.paused===true};
  if(req.body.releaseAt||req.body.closeAt){Object.assign(fields,windowFields(req.body));fields.expiresAt=new Date(+fields.closeAt+30*86400000);}
  const updated=await Show.findByIdAndUpdate(s._id,{$set:fields},{new:true}).lean();if(fields.expiresAt)await Attempt.updateMany({showId:String(s._id)},{$set:{expiresAt:fields.expiresAt}});res.json({active:adminView(updated)});
 }));
 app.get(adminPath+'/statistics/:id',requireAdmin,wrap(async(req,res)=>{
  if(!/^[a-f0-9]{24}$/i.test(req.params.id))fail('Ungültige Veröffentlichung.');
  const s=await Show.findById(req.params.id).lean();if(!s)fail('Veröffentlichung nicht gefunden.',404);
  const attempts=await Attempt.find({showId:String(s._id),expiresAt:{$gt:new Date()}}).sort({loggedInAt:-1,_id:-1}).select('playerId playerName trainer trainerName loggedInAt answers answeredAt teamsShownAt revealedAt').lean();
  const current=await latest();const eligible=String(current?._id)===String(s._id)?await currentAccess(s):[];
  res.json({show:adminView(s),mood:moodSummary(s),teamFeedback:feedbackSummary(s,true),lineupFeedback:feedbackSummary(s,true,'lineup'),attemptCount:await Attempt.countDocuments({showId:String(s._id)}),...statistics(s,attempts,eligible)});
 }));
 app.post(adminPath+'/clear/:id',requireAdmin,wrap(async(req,res)=>{
  if(!validShowId(req.params.id)||req.body?.confirm!==true)fail('Bitte Löschung bestätigen.');
  const id=req.params.id.toLowerCase();
  const [current,selected]=await Promise.all([latest(),Show.findById(id).lean()]);
  if(!selected)fail('Veröffentlichung nicht gefunden. Bitte die Liste neu laden.',404);
  if(String(current?._id)===id&&state(current)==='open')fail('Bitte die aktuelle Show zuerst pausieren, damit laufende Anmeldungen nicht verloren gehen.',409);
  const deletedAttempts=await clearAttempts([id]);res.json({ok:true,deletedAttempts,remaining:0});
 }));
 app.post(adminPath+'/delete/:id',requireAdmin,wrap(async(req,res)=>{
  if(!validShowId(req.params.id)||req.body?.confirm!==true)fail('Bitte Löschung bestätigen.');
  const id=req.params.id.toLowerCase();
  const current=await latest();if(String(current?._id)===id)fail('Die aktuelle Veröffentlichung darf nicht gelöscht werden. Das Protokoll kann separat geleert werden.',409);
  res.json(await deleteOldPublications([id]));
 }));
 app.post(adminPath+'/delete-old',requireAdmin,wrap(async(req,res)=>{
  if(req.body?.confirm!==true)fail('Bitte Löschung bestätigen.');
  // One fixed list protects the current publication and any newer concurrent publication.
  const history=await Show.find({}).sort({createdAt:-1,_id:-1}).select('_id').lean();
  const currentId=history.length?String(history[0]._id):'';
  if(String(req.body?.expectedCurrentId||'')!==currentId)fail('Die aktuelle Veröffentlichung wurde geändert. Bitte neu laden.',409);
  res.json(await deleteOldPublications(history.slice(1).map(s=>String(s._id))));
 }));
};
