const test=require('node:test');
const assert=require('node:assert/strict');
const register=require('./lineupShowRoutes');
const IDs=['aaaaaaaaaaaaaaaaaaaaaaaa','bbbbbbbbbbbbbbbbbbbbbbbb','cccccccccccccccccccccccc'];
function fixture(){
 const now=Date.now();
 const shows=IDs.map((_id,i)=>({_id,title:'Show '+i,players:[],teams:[],questions:[],releaseAt:new Date(now-100000),closeAt:new Date(now+100000),paused:i!==0,createdAt:new Date(now-i*1000)}));
 let attempts=[IDs[0],IDs[1],IDs[1],IDs[2]].map((showId,i)=>({showId,_id:String(i),answers:[1],expiresAt:new Date(now+(i===2?-1000:10000))}));
 const routes={},app={get:(p,...h)=>routes['GET '+p]=h,post:(p,...h)=>routes['POST '+p]=h};
 const query=v=>({lean:async()=>structuredClone(v),sort(){return this;},select(){return this;}});
 const match=(row,filter)=>Object.entries(filter).every(([k,v])=>v?.$in?v.$in.includes(row[k]):row[k]===v);
 let faulty=false;
 const Show={findOne:()=>query(shows[0]||null),find:()=>query(shows),findById:id=>query(shows.find(s=>s._id===id)||null),countDocuments:async f=>shows.filter(s=>match(s,f)).length,deleteMany:async f=>{let count=0;for(let i=shows.length-1;i>=0;i--)if(match(shows[i],f)){shows.splice(i,1);count++;}return {acknowledged:true,deletedCount:count};}};
 const Attempt={countDocuments:async f=>attempts.filter(a=>match(a,f)).length,deleteMany:async f=>{const before=attempts.length;if(!faulty)attempts=attempts.filter(a=>!match(a,f));return {acknowledged:true,deletedCount:before-attempts.length};},aggregate:async ([m])=>IDs.map(_id=>({_id,count:attempts.filter(a=>a.showId===_id&&match(a,m.$match)).length}))};
 const requireAdmin=(req,res,next)=>req.auth?.isAdmin?next():res.status(403).json({error:'Nur Admins'});
 register({app,Show,Attempt,Trainer:{find:()=>query([])},requireAdmin,secret:Buffer.from('test')});
 const invoke=(method,path,body={},id,admin=true)=>new Promise(resolve=>{const req={body,params:{id},auth:{isAdmin:admin}},res={code:200,set(){return this;},status(c){this.code=c;return this;},json(data){resolve({code:this.code,data});}};const h=routes[method+' /lineup-show/admin'+path];let p=0;const next=()=>h[p++](req,res,next);next();});
 return {shows,get attempts(){return attempts;},fault(){faulty=true;},post:(path,body={confirm:true},id,admin=true)=>invoke('POST',path,body,id,admin),history:()=>invoke('GET','')};
}
test('Protokoll-Löschungen strikt admin- und bestätigungspflichtig',async()=>{
 const f=fixture();
 for(const path of ['/clear/:id','/delete/:id','/delete-old']){
  assert.equal((await f.post(path,{confirm:true,expectedCurrentId:IDs[0]},IDs[1],false)).code,403);
  assert.equal((await f.post(path,{},IDs[1])).code,400);
 }
 assert.equal((await f.post('/delete/:id',{confirm:true},'invalid')).code,400);
 assert.equal(f.attempts.length,4);assert.equal(f.shows.length,3);
});
test('Altes Protokoll vollständig und wiederholbar leeren, einschließlich abgelaufener Datensätze',async()=>{
 const f=fixture();
 const r=await f.post('/clear/:id',{confirm:true},IDs[1]);
 assert.equal(r.code,200);assert.deepEqual(r.data,{ok:true,deletedAttempts:2,remaining:0});
 assert.deepEqual(f.attempts.map(a=>a.showId),[IDs[0],IDs[2]]);assert.equal(f.shows.length,3);
 assert.equal((await f.post('/clear/:id',{confirm:true},IDs[1])).data.deletedAttempts,0);
 const h=await f.history();assert.equal(h.code,200);assert.equal(h.data.history[1].attemptCount,0);assert.equal(h.data.history[0].isCurrent,true);
});
test('Einzelne alte Veröffentlichung samt Protokoll entfernen und aktuelle schützen',async()=>{
 const f=fixture();
 assert.equal((await f.post('/delete/:id',{confirm:true},IDs[0].toUpperCase())).code,409);
 assert.equal((await f.post('/clear/:id',{confirm:true},IDs[0])).code,409);
 const r=await f.post('/delete/:id',{confirm:true},IDs[1]);assert.equal(r.code,200);assert.deepEqual(r.data,{ok:true,deletedShows:1,deletedAttempts:2});
 assert.deepEqual(f.shows.map(s=>s._id),[IDs[0],IDs[2]]);assert.deepEqual(f.attempts.map(a=>a.showId),[IDs[0],IDs[2]]);
 assert.equal((await f.post('/delete/:id',{confirm:true},IDs[1])).data.deletedShows,0);
 const h=await f.history();assert.deepEqual(h.data.history.map(s=>s.id),[IDs[0],IDs[2]]);
 f.shows[0].paused=true;
 assert.equal((await f.post('/delete/:id',{confirm:true},IDs[0])).code,409);
 const time=f.shows[0].releaseAt.getTime();
 assert.equal((await f.post('/clear/:id',{confirm:true},IDs[0])).data.deletedAttempts,1);
 assert.equal(f.shows[0].releaseAt.getTime(),time);assert.equal(f.shows[0]._id,IDs[0]);
 assert.deepEqual(f.attempts.map(a=>a.showId),[IDs[2]]);
});
test('Sammellöschung schützt aktuelle Veröffentlichung und prüft veraltete Auswahl',async()=>{
 const f=fixture();
 assert.equal((await f.post('/delete-old',{confirm:true,expectedCurrentId:IDs[1]})).code,409);
 assert.equal(f.shows.length,3);assert.equal(f.attempts.length,4);
 const r=await f.post('/delete-old',{confirm:true,expectedCurrentId:IDs[0]});
 assert.equal(r.code,200);assert.deepEqual(r.data,{ok:true,deletedShows:2,deletedAttempts:3});
 assert.deepEqual(f.shows.map(s=>s._id),[IDs[0]]);assert.deepEqual(f.attempts.map(a=>a.showId),[IDs[0]]);
 assert.equal((await f.post('/delete-old',{confirm:true,expectedCurrentId:IDs[0]})).data.deletedShows,0);
});
test('Historische Spannungs-Auswertung bleibt nach Protokollleeren verfügbar und verschwindet mit Veröffentlichung',async()=>{
 const f=fixture(),voter='a'.repeat(64),voter2='b'.repeat(64);
 f.shows[1].moodVotes={[voter]:4,[voter2]:3};f.shows[1].moodRevision=3;
 const h=await f.history();const old=h.data.history.find(x=>x.id===IDs[1]);
 assert.deepEqual(old.mood,{counts:[0,0,0,1,1],total:2});
 assert.ok(!JSON.stringify(h.data).includes(voter));assert.ok(!JSON.stringify(h.data).includes(voter2));
 assert.deepEqual(h.data.history[0].mood,{counts:[0,0,0,0,0],total:0});
 assert.equal((await f.post('/clear/:id',{confirm:true},IDs[1])).code,200);
 const remaining=await f.history();assert.deepEqual(remaining.data.history.find(x=>x.id===IDs[1]).mood,old.mood);
 assert.equal((await f.post('/delete/:id',{confirm:true},IDs[1])).code,200);
 assert.equal((await f.history()).data.history.some(x=>x.id===IDs[1]),false);
});
test('Teameinteilungsfeedback bleibt in der alten Auswertung und wird mit der Veröffentlichung entfernt',async()=>{
 const f=fixture(),key='c'.repeat(64);
 f.shows[1].teamFeedback={[key]:{rating:3,comment:'Privater Kommentar',wish:'Privater Wunsch',trainer:false}};
 f.shows[1].lineupFeedback={['d'.repeat(64)]:{rating:2,comment:'Startaufstellung Kommentar',wish:'Startaufstellung Wunsch',trainer:false}};
 const h=await f.history();const old=h.data.history.find(x=>x.id===IDs[1]);
 assert.deepEqual(old.teamFeedback,{counts:[0,0,1,0,0],total:1,commentCount:1,wishCount:1,trainerCount:0});assert.deepEqual(old.lineupFeedback,{counts:[0,1,0,0,0],total:1,commentCount:1,wishCount:1,trainerCount:0});
 assert.ok(!JSON.stringify(h.data).includes(key));assert.ok(!JSON.stringify(h.data).includes('Privater Kommentar'));
 assert.equal((await f.post('/clear/:id',{confirm:true},IDs[1])).code,200);
 assert.equal((await f.history()).data.history.find(x=>x.id===IDs[1]).teamFeedback.total,1);assert.equal((await f.history()).data.history.find(x=>x.id===IDs[1]).lineupFeedback.total,1);
 assert.equal((await f.post('/delete/:id',{confirm:true},IDs[1])).code,200);
 assert.equal((await f.history()).data.history.some(x=>x.id===IDs[1]),false);
});
test('Unvollständige Löschung meldet Serverfehler statt Erfolg',async()=>{
 const f=fixture();f.fault();
 assert.equal((await f.post('/clear/:id',{confirm:true},IDs[1])).code,503);
 assert.equal((await f.post('/delete/:id',{confirm:true},IDs[1])).code,503);
 assert.equal(f.shows.length,3);assert.equal(f.attempts.length,4);
});
