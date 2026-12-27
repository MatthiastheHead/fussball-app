const test=require('node:test');
const assert=require('node:assert/strict');
const register=require('./lineupShowRoutes');
const {MAX_MOOD_VOTES,moodSnapshot,moodPollId,moodVoterKey}=require('./lineupMood');
const ShowModel=require('./models/LineupShow');
const secret=Buffer.from('test mood-only'),voters=['a'.repeat(32),'b'.repeat(32)],ids=['111111111111111111111111','222222222222222222222222'];
const makeShow=(id=ids[0])=>({_id:id,title:'Testteam',releaseAt:new Date(Date.now()+60000),closeAt:new Date(Date.now()+3600000),paused:false,moodVotes:{},moodRevision:0,players:[{name:'Private player'}],teams:[{name:'Private team'}]});
function harness(){
 let show=makeShow(),writes=0;
 const query=value=>({sort(){return this;},select(){return this;},lean:async()=>structuredClone(value)});
 const Show={findOne:()=>query(show),findOneAndUpdate:(f,u)=>{
  assert.deepEqual(f.paused,{$ne:true});assert.ok(f.releaseAt.$gt instanceof Date);
  assert.equal(f.$expr.$lt[1],MAX_MOOD_VOTES);
  const [path]=Object.keys(u.$set),key=path.slice('moodVotes.'.length);
  assert.deepEqual(f[path],{$exists:false});assert.match(key,/^[a-f0-9]{64}$/);
  if(!show||f._id!==show._id||show.paused||show.releaseAt<=f.releaseAt.$gt||Object.hasOwn(show.moodVotes,key)||Object.keys(show.moodVotes).length>=MAX_MOOD_VOTES)return query(null);
  writes++;show.moodVotes[key]=u.$set[path];show.moodRevision+=u.$inc.moodRevision;
  return query({_id:show._id,moodVotes:show.moodVotes,moodRevision:show.moodRevision});
 }};
 const routes={},app={get:(p,...h)=>routes['GET '+p]=h,post:(p,...h)=>routes['POST '+p]=h};
 register({app,Show,requireAdmin:()=>{},secret});
 const invoke=(method,path,body={})=>new Promise(resolve=>{const req={body,ip:'test'},res={code:200,set(k,v){assert.equal(k,'Cache-Control');assert.equal(v,'no-store');return this;},status(c){this.code=c;return this;},json(data){resolve({code:this.code,data});}};routes[method+' /lineup-show/'+path][0](req,res);});
 return {get show(){return show;},set show(value){show=value;},get writes(){return writes;},status:()=>invoke('GET','status'),vote:(voter,level,pollId=moodPollId(secret,show))=>invoke('POST','mood',{pollId,voter,level})};
}
test('Anonyme Wartezimmer-Skala zählt genau eine endgültige Stimme pro Gerätekennung und liefert nur aggregierte Daten',async()=>{
 const h=harness(),before=await h.status();
 assert.equal(before.code,200);assert.equal(before.data.status,'scheduled');assert.deepEqual(before.data.mood.counts,[0,0,0,0,0]);assert.equal(before.data.title,undefined);assert.equal(before.data.teams,undefined);
 const first=await h.vote(voters[0],4);assert.equal(first.code,200);assert.deepEqual(first.data.counts,[0,0,0,0,1]);assert.equal(first.data.total,1);
 const second=await h.vote(voters[1],2);assert.equal(second.code,200);assert.deepEqual(second.data.counts,[0,0,1,0,1]);assert.equal(second.data.total,2);
 const changed=await h.vote(voters[0],3);assert.equal(changed.code,409);assert.equal(changed.data.selectedLevel,4);assert.deepEqual(changed.data.counts,[0,0,1,0,1]);assert.equal(changed.data.total,2);
 const repeat=await h.vote(voters[0],4);assert.equal(repeat.code,200);assert.equal(repeat.data.selectedLevel,4);assert.equal(repeat.data.total,2);assert.equal(repeat.data.revision,2);assert.equal(h.writes,2);
 const refreshed=await h.status();const {selectedLevel,...publicResult}=repeat.data;assert.deepEqual(refreshed.data.mood,publicResult);assert.deepEqual(Object.keys(refreshed.data.mood).sort(),['counts','pollId','revision','total']);
 const serialized=JSON.stringify(refreshed.data);assert.ok(!serialized.includes(h.show._id));assert.ok(!serialized.includes(voters[0]));assert.ok(!serialized.includes('Private'));assert.ok(!serialized.includes(moodVoterKey(secret,h.show,voters[0])));
});
test('Stimmabgabe nur für aktuelle geplante Veröffentlichung, Eingaben validiert und kein Zugang zum Kader',async()=>{
 const h=harness(),old=moodPollId(secret,h.show);
 for(const level of [-1,5,1.2,'3',null])assert.equal((await h.vote(voters[0],level)).code,400);
 assert.equal((await h.vote('bad',2)).code,400);assert.equal(h.writes,0);
 h.show=makeShow(ids[1]);assert.notEqual(moodPollId(secret,h.show),old);
 assert.equal((await h.vote(voters[0],2,old)).code,409);assert.equal(h.writes,0);
 assert.equal((await h.vote(voters[0],2)).code,200);
 h.show.paused=true;assert.equal((await h.vote(voters[1],4)).code,409);assert.equal((await h.status()).data.mood,undefined);
 h.show.paused=false;h.show.releaseAt=new Date(Date.now()-1000);
 assert.equal((await h.vote(voters[1],4)).code,409);assert.equal((await h.status()).data.mood,undefined);
 assert.equal(h.writes,1);
});
test('Anonyme Umfrage begrenzt, bereits abgegebene Stimmen bleiben endgültig',async()=>{
 const h=harness();
 for(let i=0;i<MAX_MOOD_VOTES;i++)h.show.moodVotes[i===0?moodVoterKey(secret,h.show,voters[0]):String(i).padStart(64,'0')]=1;
 assert.equal((await h.vote(voters[1],4)).code,409);
 const changed=await h.vote(voters[0],4);assert.equal(changed.code,409);assert.equal(changed.data.selectedLevel,1);assert.equal(changed.data.total,MAX_MOOD_VOTES);assert.equal(changed.data.counts[4],0);
});
test('Gleichzeitige unterschiedliche Auswahl und Wiederholung: nur die erste Stimme wird gespeichert',async()=>{
 const h=harness();
 const [first,second]=await Promise.all([h.vote(voters[0],2),h.vote(voters[0],4)]);
 assert.deepEqual([first.code,second.code].sort(),[200,409]);
 assert.equal(first.data.selectedLevel,second.data.selectedLevel);
 assert.equal(h.writes,1);
 const result=await h.status();assert.equal(result.data.mood.total,1);assert.equal(result.data.mood.revision,1);
});
test('Mongoose-Map erlaubt atomare gültige Stimmwerte, auch in älteren Dokumenten',async()=>{
 const show=new ShowModel({eventId:'test',releaseAt:new Date(),closeAt:new Date(),expiresAt:new Date(),moodVotes:new Map([['a'.repeat(64),4]])});
 await show.validate();assert.equal(moodSnapshot(secret,show).counts[4],1);
 show.moodVotes.set('b'.repeat(64),7);await assert.rejects(show.validate());
 const q=ShowModel.findOneAndUpdate({_id:ids[0],['moodVotes.'+'a'.repeat(64)]:{$exists:true}},{$set:{['moodVotes.'+'a'.repeat(64)]:2},$inc:{moodRevision:1}});
 assert.doesNotThrow(()=>q.cast(ShowModel));assert.equal(q.getUpdate().$set['moodVotes.'+'a'.repeat(64)],2);
});
