const test=require('node:test');
const assert=require('node:assert/strict');
const {defaultQuestions,grassQuestions,DEFAULT_HINT,questions,matchEvent,snapshot,windowFields,state,publicStatus,publicAttempt,statistics,digest,trainerCredential,loginParts,missingPhotoIds,withShowPhotos,eligibleShowPlayers}=require('./lineupShowUtils');
const Show=require('./models/LineupShow'),Attempt=require('./models/LineupAttempt');
const secret=Buffer.from('test-only'),showId='111111111111111111111111';
const samplePhoto='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRuQAAAAASUVORK5CYII=';
const players=Array.from({length:6},(_,i)=>({id:'p:'+i,name:'Test'+i,fullName:'Test'+i+' Example',birthDate:'2015-01-01',number:String(i+1),photo:i===0?samplePhoto:''}));
const event={title:'Testturnier',date:'2026-12-28',time:'13:30',status:'proposal',teams:[{formation:'2-2',fieldPlayers:4,captainId:'p:1',lineup:players.map((p,i)=>({personId:p.id,role:i===0?'keeper':i===5?'bench':'field',position:i===0?'TW':'LV',x:20+i*10,y:20+i*10}))}]};
const now=Date.now();
const show={_id:showId,eventId:'test',...snapshot(event,players,secret,showId),questions:questions(defaultQuestions),hint:DEFAULT_HINT,releaseAt:new Date(now-1000),closeAt:new Date(now+600000),expiresAt:new Date(now+30*86400000)};
test('Quiz enthält genau sieben auswertbare Fragen mit einer richtigen Antwort',()=>{
 assert.equal(questions(defaultQuestions).length,7);assert.equal(questions(grassQuestions).length,7);
 assert.throws(()=>questions(defaultQuestions.slice(1)));
 assert.throws(()=>questions(defaultQuestions.map((q,i)=>i===0?{...q,correct:3}:q)));
});
test('Freigabe ist serverseitig, vor Freigabe und bei Pause kein Kader oder Fragen',()=>{
 assert.equal(state(show,now),'open');
 const scheduled=publicStatus({...show,releaseAt:new Date(now+10000)},now);
 assert.equal(scheduled.status,'scheduled');assert.equal(scheduled.teams,undefined);assert.equal(scheduled.questions,undefined);assert.equal(scheduled.title,undefined);
 assert.equal(publicStatus({...show,paused:true}).status,'closed');
 assert.equal(publicStatus({...show,closeAt:new Date(now-1000)}).status,'closed');
 assert.throws(()=>windowFields({releaseAt:new Date(now+1000),closeAt:new Date(now-1000)}));
});
test('Startaufstellung vollständig, keine doppelten Codes und keine Roh-Geburtsdaten im Snapshot',()=>{
 assert.equal(show.teams[0].lineup.length,6);assert.equal(show.teams[0].lineup[0].photo,samplePhoto);assert.equal(snapshot(event,players,secret,showId,false).teams[0].lineup[0].photo,'');assert.equal(show.players[0].digest,digest(secret,showId,'TEST0','2015'));
 assert.equal(show.teams[0].lineup[0].name,'Test0');assert.equal(show.players[0].name,'Test0 Example');
 assert.equal(JSON.stringify(show).includes('2015-01-01'),false);
 assert.throws(()=>snapshot({...event,teams:[{...event.teams[0],lineup:event.teams[0].lineup.slice(1)}]},players,secret,showId));
 assert.throws(()=>snapshot(event,players.map((p,i)=>i===0?{...p,birthDate:''}:p),secret,showId));
 assert.throws(()=>snapshot(event,players.map((p,i)=>i===1?{...p,name:'Test0'}:p),secret,showId));
});
test('Quiz und Antworten werden getrennt, Teams nur nach Öffnung, keine Codes oder IDs im Spielerpayload',()=>{
 const empty=publicAttempt(show,{answers:[]});assert.equal(empty.hint,undefined);assert.equal(empty.teams,undefined);assert.equal(empty.questions[0].correct,undefined);assert.equal(empty.questions[0].explanation,undefined);assert.equal(empty.players,undefined);assert.equal(empty.rosters,undefined);assert.equal(JSON.stringify(empty).includes(samplePhoto),false);
 const completed=publicAttempt(show,{answers:show.questions.map(q=>q.correct)});assert.equal(completed.complete,true);assert.equal(completed.hint,DEFAULT_HINT);assert.equal(completed.teams,undefined);
 const stage1=publicAttempt(show,{answers:show.questions.map(q=>q.correct),teamsShownAt:new Date()});
 assert.equal(stage1.teams,undefined);assert.equal(stage1.rosters[0].players.length,6);assert.equal(stage1.rosters[0].players[0].photo,samplePhoto);
 assert.ok(stage1.rosters[0].players.every(p=>!Object.hasOwn(p,'position')&&!Object.hasOwn(p,'role')&&!Object.hasOwn(p,'x')&&!Object.hasOwn(p,'captain')));
 const opened=publicAttempt(show,{answers:show.questions.map(q=>q.correct),revealedAt:new Date()});assert.equal(opened.teams.length,1);assert.equal(JSON.stringify(opened).includes(show.players[0].digest),false);
});
test('Anmeldeprotokoll, Erstversuch pro Frage, Abschluss und Ansicht getrennt',()=>{
 const stat=statistics(show,[{playerId:'p:0',loggedInAt:new Date(now),answers:[1,2,0,1,2,0,1],revealedAt:new Date(now)},{playerId:'p:0',loggedInAt:new Date(now-1000),answers:[0]},{playerId:'p:1',loggedInAt:new Date(now),answers:[]}]);
 assert.equal(stat.participants,2);assert.equal(stat.completed,1);assert.equal(stat.revealed,1);assert.equal(stat.questionStats[0].answered,1);assert.equal(stat.questionStats[0].correct,0);assert.equal(stat.people[2].attempts.length,0);
});
test('Datenmodelle haben Ablaufindex und persistieren die Auswertung',async()=>{
 const model=new Show(show);await model.validate();assert.equal(model.players.length,6);assert.ok(Show.schema.indexes().some(([k,o])=>k.expiresAt===1&&o.expireAfterSeconds===0));
 const a=new Attempt({showId,playerId:'p:0',tokenHash:'test',loggedInAt:new Date(),expiresAt:new Date(now+30000)});await a.validate();assert.equal(a.answers.length,0);assert.ok(Attempt.schema.indexes().some(([k,o])=>k.expiresAt===1&&o.expireAfterSeconds===0));
});
test('HTTP handler protects admin, enforces order and only reveals after all seven, records repeat attempts',async()=>{
 const routes={},app={get:(p,...h)=>routes['GET '+p]=h,post:(p,...h)=>routes['POST '+p]=h};
 const records=[];
 const query=value=>({lean:async()=>value,sort(){return this;},select(){return this;},limit(){return this;}});
 const admin=(req,res,next)=>req.auth?.isAdmin?next():res.status(403).json({error:'Nur Admins'});
 const showMock=structuredClone(show);showMock.moodVotes={['a'.repeat(64)]:4,['b'.repeat(64)]:3};const legacyId='0123456789abcdef01234567',outsideId='abcdef0123456789abcdef01',inactiveId='abcdef0123456789abcdef02';showMock.players[1].id='p:'+legacyId;let photoQueries=0;
 const liveProfiles=[{playerId:outsideId,fullName:'TestOutside Example',birthDate:'2015-04-04'},{playerId:inactiveId,birthDate:'2015-04-04'}];
 const trainerRecords=[];
 const Trainer={
  find:()=>query(trainerRecords),
  findOne:f=>query(trainerRecords.find(t=>t.key===f.key&&t.enabled===f.enabled&&(!f.digest||t.digest===f.digest))),
  updateOne:async(f,u)=>{let t=trainerRecords.find(r=>r.key===f.key);if(!t){t={key:f.key};trainerRecords.push(t);}Object.assign(t,u.$set);},
 };
 const attempts={
  create:async d=>{const a={...d,_id:String(records.length+1)};records.push(a);return a;},
  findOne:f=>query(records.find(a=>a.showId===f.showId&&a.tokenHash===f.tokenHash)),
  findOneAndUpdate:(f,u)=>{const a=records.find(r=>r._id===f._id);if(!a)return query(null);if(u.$push){a.answers.push(u.$push.answers);a.answeredAt.push(u.$push.answeredAt);}if(u.$set)Object.assign(a,u.$set);return query(a);},
  findById:id=>query(records.find(a=>a._id===id)),
  find:()=>query([...records].reverse()),countDocuments:async f=>records.filter(r=>r.showId===f.showId).length,deleteMany:async()=>{records.length=0;},
 };
 require('./lineupShowRoutes')({app,Show:{findOne:()=>query(showMock),find:()=>query([showMock]),findById:()=>query(showMock),findOneAndUpdate:(f,u)=>{
  assert.equal(String(f._id),String(showMock._id));assert.deepEqual(f.paused,{$ne:true});assert.ok(f.releaseAt.$lte instanceof Date);assert.ok(f.closeAt.$gt instanceof Date);
  const [path]=Object.keys(u.$set);assert.match(path,/^(teamFeedback|lineupFeedback)\.[a-f0-9]{64}$/);const [field,key]=path.split('.');showMock[field]||={};showMock[field][key]=u.$set[path];return query(showMock);
 }},Attempt:attempts,Trainer,Squad:{findOne:()=>query({profiles:liveProfiles})},Player:{find:f=>{if(f._id){photoQueries++;assert.deepEqual(f._id.$in,[legacyId]);return query([{_id:legacyId,photo:samplePhoto}]);}assert.equal(f.inactive.$ne,true);return query([{_id:outsideId,name:'TestOutside',inactive:false},{_id:inactiveId,name:'TestInactive',inactive:true}]);}},requireAdmin:admin,secret});
 function invoke(method,path,body={},auth=null,params={}){return new Promise(resolve=>{const req={body,auth,params,ip:'example-test'},res={code:200,set(){return this;},status(c){this.code=c;return this;},json(data){resolve({code:this.code,data});}};const handlers=routes[method+' /lineup-show'+path];let pos=0;const next=()=>handlers[pos++](req,res,next);next();});}
 assert.equal((await invoke('GET','/admin')).code,403);
 assert.equal((await invoke('POST','/admin/trainers',{name:'Trainer',year:'1980'})).code,403);
 const setup=await invoke('POST','/admin/trainers',{name:'Trainer',year:'1980'},{isAdmin:true});
 assert.equal(setup.code,200);assert.deepEqual(setup.data.trainers,[{key:'trainer',name:'Trainer',enabled:true}]);
 assert.equal(JSON.stringify(setup.data).includes('1980'),false);
 assert.equal(JSON.stringify(trainerRecords).includes('1980'),false);
 assert.equal((await invoke('GET','/admin/statistics/:id',{},null,{id:showId})).code,403);
 assert.equal((await invoke('POST','/login',{name:'Test0',year:'2014'})).code,401);
 showMock.paused=true;assert.equal((await invoke('POST','/login',{name:'Test0',year:'2015'})).code,403);showMock.paused=false;
 const login=await invoke('POST','/login',{name:' Test0 ',year:'2015'});assert.equal(login.code,200);assert.equal(login.data.teams,undefined);const token=login.data.token;
 assert.equal((await invoke('POST','/reveal',{token})).code,400);
 assert.equal((await invoke('POST','/team-feedback',{token,rating:5})).code,403);
 assert.equal((await invoke('POST','/team-feedback',{token:'bad',rating:5})).code,401);
 assert.equal((await invoke('POST','/answer',{token,index:2,answer:0})).code,400);
 assert.equal((await invoke('POST','/answer',{token:'bad',index:0,answer:0})).code,401);
 for(let i=0;i<7;i++){const a=await invoke('POST','/answer',{token,index:i,answer:show.questions[i].correct});assert.equal(a.code,200);assert.equal(a.data.answers.length,i+1);assert.equal(a.data.teams,undefined);}
 assert.equal((await invoke('POST','/lineup',{token})).code,400);assert.equal(photoQueries,0);
 const reveal=await invoke('POST','/reveal',{token});assert.equal(reveal.code,200);assert.equal(reveal.data.teams,undefined);assert.equal(reveal.data.rosters.length,1);assert.equal(reveal.data.rosters[0].players.find(p=>p.name==='Test1').photo,samplePhoto);assert.equal(photoQueries,1);assert.ok(records[0].teamsShownAt);assert.equal(records[0].revealedAt,undefined);
 assert.equal(reveal.data.teamFeedback,null);assert.equal(reveal.data.lineupFeedback,undefined);assert.equal((await invoke('POST','/lineup-feedback',{token,rating:5})).code,403);
 for(const rating of [1,2,3])assert.equal((await invoke('POST','/team-feedback',{token,rating,comment:'  ',wish:'Wunsch'})).code,400);
 assert.equal((await invoke('POST','/team-feedback',{token,rating:6,comment:'Test'})).code,400);
 const savedFeedback=await invoke('POST','/team-feedback',{token,rating:3,comment:'  Test-Kommentar ',wish:'  Test-Wunsch '});assert.equal(savedFeedback.code,200);assert.deepEqual(savedFeedback.data,{teamFeedback:{rating:3,comment:'Test-Kommentar',wish:'Test-Wunsch'}});
 const publicStatus=await invoke('GET','/status');assert.ok(!JSON.stringify(publicStatus.data).includes('Test-Kommentar'));assert.equal(publicStatus.data.teamFeedback,undefined);
 const session=await invoke('POST','/session',{token});assert.deepEqual(session.data.teamFeedback,savedFeedback.data.teamFeedback);
 const finalReveal=await invoke('POST','/lineup',{token});assert.equal(finalReveal.code,200);assert.equal(finalReveal.data.teams.length,1);assert.ok(records[0].revealedAt);assert.deepEqual(finalReveal.data.teamFeedback,savedFeedback.data.teamFeedback);assert.equal(finalReveal.data.lineupFeedback,null);
 for(const rating of [1,2,3])assert.equal((await invoke('POST','/lineup-feedback',{token,rating,comment:'  '})).code,400);
 const savedLineupFeedback=await invoke('POST','/lineup-feedback',{token,rating:2,comment:'Startposition wäre anders besser',wish:'Andere Position'});assert.equal(savedLineupFeedback.code,200);assert.deepEqual(savedLineupFeedback.data,{lineupFeedback:{rating:2,comment:'Startposition wäre anders besser',wish:'Andere Position'}});
 const afterBoth=await invoke('POST','/session',{token});assert.deepEqual(afterBoth.data.teamFeedback,savedFeedback.data.teamFeedback);assert.deepEqual(afterBoth.data.lineupFeedback,savedLineupFeedback.data.lineupFeedback);
 const again=await invoke('POST','/login',{name:'Test0',year:'2015'});assert.equal(again.code,200);assert.notEqual(again.data.token,token);
 const coach=await invoke('POST','/login',{name:'Trainer1980'});assert.equal(coach.code,200);assert.equal(records.at(-1).trainer,true);
 const ca=await invoke('POST','/answer',{token:coach.data.token,index:0,answer:0});assert.equal(ca.code,200);
 const stat=await invoke('GET','/admin/statistics/:id',{}, {isAdmin:true},{id:showId});assert.deepEqual(stat.data.mood,{counts:[0,0,0,1,1],total:2});assert.ok(!JSON.stringify(stat.data).includes('a'.repeat(64)));assert.equal(stat.data.teamFeedback.total,1);assert.deepEqual(stat.data.teamFeedback.counts,[0,0,1,0,0]);assert.deepEqual(stat.data.teamFeedback.responses,[{rating:3,comment:'Test-Kommentar',wish:'Test-Wunsch'}]);assert.equal(stat.data.teamFeedback.commentCount,1);assert.equal(stat.data.teamFeedback.wishCount,1);assert.equal(stat.data.lineupFeedback.total,1);assert.deepEqual(stat.data.lineupFeedback.counts,[0,1,0,0,0]);assert.deepEqual(stat.data.lineupFeedback.responses,[{rating:2,comment:'Startposition wäre anders besser',wish:'Andere Position'}]);assert.equal(stat.data.people[0].attempts.length,2);assert.equal(stat.data.revealed,1);assert.equal(stat.data.questionStats[0].correct,1);assert.equal(stat.data.questionStats[0].answered,1);assert.equal(stat.data.participants,1);assert.equal(stat.data.trainers[0].name,'Trainer');assert.equal(stat.data.trainers[0].attempts.length,1);
 const outside=await invoke('POST','/login',{name:'TestOutside',year:'2015'});assert.equal(outside.code,200);assert.equal(outside.data.teams,undefined);assert.equal(outside.data.rosters,undefined);assert.equal(records.at(-1).playerName,'TestOutside Example');
 assert.equal((await invoke('POST','/login',{name:'TestInactive',year:'2015'})).code,401);
 for(let i=0;i<7;i++)assert.equal((await invoke('POST','/answer',{token:outside.data.token,index:i,answer:show.questions[i].correct})).code,200);
 const outsideTeams=await invoke('POST','/reveal',{token:outside.data.token});assert.equal(outsideTeams.code,200);assert.ok(outsideTeams.data.rosters[0].players.every(p=>p.name!=='TestOutside'));assert.equal(outsideTeams.data.teamFeedback,null);assert.ok(!JSON.stringify(outsideTeams.data).includes('Test-Kommentar'));
 assert.equal((await invoke('POST','/team-feedback',{token:outside.data.token,rating:5,wish:'Nächster Wunsch'})).code,200);
 const outsideLineup=await invoke('POST','/lineup',{token:outside.data.token});assert.equal(outsideLineup.code,200);assert.equal(outsideLineup.data.lineupFeedback,null);assert.ok(!JSON.stringify(outsideLineup.data).includes('Startposition wäre anders besser'));
 assert.equal((await invoke('POST','/lineup-feedback',{token:outside.data.token,rating:5})).code,200);
 const stat2=await invoke('GET','/admin/statistics/:id',{}, {isAdmin:true},{id:showId});const outsider=stat2.data.people.find(p=>p.id==='p:'+outsideId);assert.equal(outsider.inSquad,false);assert.equal(outsider.attempts[0].correct,7);assert.equal(stat2.data.completed,2);assert.equal(stat2.data.people.some(p=>p.id==='p:'+inactiveId),false);
 // A second login by the same participant changes only their own single entry.
 for(let i=0;i<7;i++)assert.equal((await invoke('POST','/answer',{token:again.data.token,index:i,answer:show.questions[i].correct})).code,200);
 const againTeams=await invoke('POST','/reveal',{token:again.data.token});assert.deepEqual(againTeams.data.teamFeedback,savedFeedback.data.teamFeedback);
 assert.equal((await invoke('POST','/team-feedback',{token:again.data.token,rating:4,comment:''})).code,200);
 for(let i=1;i<7;i++)assert.equal((await invoke('POST','/answer',{token:coach.data.token,index:i,answer:show.questions[i].correct})).code,200);
 assert.equal((await invoke('POST','/reveal',{token:coach.data.token})).code,200);
 assert.equal((await invoke('POST','/team-feedback',{token:coach.data.token,rating:1,comment:'Nur Trainer-Test'})).code,200);
 const finalStats=await invoke('GET','/admin/statistics/:id',{}, {isAdmin:true},{id:showId});assert.equal(finalStats.data.teamFeedback.total,2);assert.equal(finalStats.data.lineupFeedback.total,2);assert.deepEqual(finalStats.data.lineupFeedback.counts,[0,1,0,0,1]);assert.deepEqual(finalStats.data.teamFeedback.counts,[0,0,0,1,1]);assert.equal(finalStats.data.teamFeedback.trainerCount,1);assert.equal(finalStats.data.teamFeedback.trainerResponses[0].comment,'Nur Trainer-Test');assert.ok(!JSON.stringify(finalStats.data.teamFeedback.responses).includes('Nur Trainer-Test'));
 for(const key of [...Object.keys(showMock.teamFeedback),...Object.keys(showMock.lineupFeedback)])assert.ok(!JSON.stringify(finalStats.data).includes(key));
 const disabled=await invoke('POST','/admin/trainers/disable',{key:'trainer'},{isAdmin:true});assert.equal(disabled.code,200);
 assert.equal((await invoke('POST','/session',{token:coach.data.token})).code,401);
 assert.equal((await invoke('POST','/login',{name:'Trainer',year:'1980'})).code,401);
});

test('Trainer-Codes funktionieren getrennt oder zusammen und werden ausschließlich gehasht',()=>{
 assert.deepEqual(loginParts({name:'Trainer1980'}),{name:'Trainer',year:'1980',key:'trainer'});
 assert.equal(trainerCredential({name:'Trainer',year:'1980'},secret).digest,trainerCredential({name:'Trainer1980'},secret).digest);
 assert.throws(()=>trainerCredential({name:'Trainer',year:'0000'},secret));
});

test('Freigabe für draußen verwendet das gespeicherte Spiel und nur dessen Kader',()=>{
 const game={...event.teams[0],_id:'outdoor',opponent:'Testverein',date:event.date,time:event.time};
 const doc={games:[game],hallEvents:[{...event,_id:'indoor'}]};
 const grass=matchEvent(doc,'grass','outdoor');assert.equal(grass.title,'Spiel gegen Testverein');assert.equal(grass.teams.length,1);assert.equal(snapshot(grass,players,secret,showId).teams[0].lineup.length,6);assert.equal(matchEvent(doc,'hall','outdoor'),null);assert.equal(matchEvent(doc,'hall','indoor').title,event.title);
});

 test('Legacy snapshot: backfill only exact saved IDs and never alter formations or disabled photo settings',()=>{
 const old=structuredClone(show);old.teams[0].lineup.forEach(p=>delete p.photo);delete old.showPhotos;
 const map=new Map([[old.players[1].id,samplePhoto]]);
 assert.equal(missingPhotoIds(old).length,6);const retro=withShowPhotos(old,map);
 assert.equal(retro.teams[0].lineup[1].photo,samplePhoto);assert.equal(retro.teams[0].lineup[0].photo,'');assert.equal(retro.teams[0].lineup[1].position,old.teams[0].lineup[1].position);assert.equal(old.teams[0].lineup[1].photo,undefined);
 assert.equal(withShowPhotos({...retro,showPhotos:false},map).teams[0].lineup[1].photo,'');assert.deepEqual(missingPhotoIds({...old,showPhotos:false}),[]);
 const invalid=structuredClone(old);invalid.players.reverse();assert.deepEqual(missingPhotoIds(invalid),[]);assert.ok(withShowPhotos(invalid,map).teams[0].lineup.every(p=>!p.photo));
 assert.equal(publicAttempt(retro,{answers:[]}).teams,undefined);
 });

test('Access outside selected lineup is separate, restricted to active registered players and preserves historical attempts',()=>{
 const extra={id:'p:abcdef0123456789abcdef01',name:'Extra',fullName:'Extra Example',birthDate:'2015-01-02'},inactive={...extra,id:'p:abcdef0123456789abcdef02',inactive:true},guest={...extra,id:'g:abcdef0123456789abcdef03'},missing={...extra,id:'p:abcdef0123456789abcdef04',birthDate:''};
 const snap=snapshot(event,[...players,extra,inactive,guest,missing],secret,showId);assert.equal(snap.players.length,6);assert.equal(snap.teams[0].lineup.length,6);assert.deepEqual(snap.accessPlayers.map(x=>x.id),[extra.id]);assert.equal(snap.accessPlayers[0].digest,digest(secret,showId,'Extra','2015'));assert.equal(JSON.stringify(snap).includes('2015-01-02'),false);
 const eligible=eligibleShowPlayers({...show,accessPlayers:[]},[extra,inactive,guest,missing],secret);assert.equal(eligible.length,7);assert.equal(eligible.at(-1).inSquad,false);
 const oldAttempt={playerId:'p:former',playerName:'Former Example',answers:[1],loggedInAt:new Date()};const stats=statistics(show,[oldAttempt],eligible);assert.equal(stats.people.find(x=>x.id==='p:former').inSquad,false);assert.equal(stats.people.find(x=>x.id===extra.id).attempts.length,0);assert.equal(stats.participants,1);
});
