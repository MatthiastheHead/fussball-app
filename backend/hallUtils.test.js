const test = require('node:test');
const assert = require('node:assert/strict');
const {hallEvent,validPhoto}=require('./hallUtils');
const Squad=require('./models/Squad');
const ids=Array.from({length:10},(_,i)=>'p:'+String(i+1).padStart(24,'0'));
const candidates=ids.map((id,i)=>({id,name:'Spielerin '+i}));
const row=(i,role='field',position='IV')=>({personId:ids[i],role,position,x:50,y:50});
const team=lineup=>({fieldPlayers:4,benchSize:5,formation:'2-2',lineup,captainId:'',viceCaptainIds:[]});
const event={title:'Testturnier',location:'Halle',date:'2026-12-28',time:'13:30',status:'proposal',teams:[team([row(0,'keeper','TW'),row(1)]),team([row(2),row(3)])]};
test('Hallenturnier erlaubt zwei getrennte Teams und speichert Vorschläge mit offenem Tor',()=>{
 const result=hallEvent(event,candidates);
 assert.equal(result.teams.length,2);
 assert.equal(result.teams[0].lineup[0].name,'Spielerin 0');
 assert.equal(result.teams[1].lineup.length,2);
 const doc=new Squad({key:'squads',hallEvents:[result]});
 assert.equal(doc.validateSync(),undefined);
});
test('Doppelte Spielerinnen, ungültige Formation, zu große Kader, unvollständige Bestätigung werden abgelehnt',()=>{
 assert.throws(()=>hallEvent({...event,teams:[team([row(0)]),team([row(0)])]},candidates),/beiden Teams/);
 assert.throws(()=>hallEvent({...event,teams:[{...event.teams[0],formation:'3-3-2'}]},candidates));
 assert.throws(()=>hallEvent({...event,teams:[{...event.teams[0],benchSize:6}]},candidates));
 assert.throws(()=>hallEvent({...event,status:'confirmed'},candidates),/vollständig/);
});
test('Historie ist ohne unbekannte Uhrzeit möglich und bleibt bei inaktiven Spielerinnen erhalten',()=>{
 const history=hallEvent({...event,date:'2025-12-20',time:'',status:'history'},candidates.map(p=>({...p,inactive:true})));
 assert.equal(history.time,'');assert.equal(history.teams[0].lineup.length,2);
 assert.equal(new Squad({hallEvents:[history]}).validateSync(),undefined);
});
test('Nur begrenzte JPEG- und PNG-Bilddaten zugelassen',()=>{
 assert.ok(validPhoto(''));
 assert.ok(validPhoto('data:image/jpeg;base64,'+Buffer.from([255,216,1,2,255,217]).toString('base64')));
 assert.ok(!validPhoto('data:image/svg+xml;base64,AAAA'));
 assert.ok(!validPhoto('https://example.org/photo.jpg'));
 assert.ok(!validPhoto('data:image/jpeg;base64,AAAA'));
});
test('Hallen- und Foto-Endpunkte sind geschützt, Versionskonflikte verhindern Überschreiben',async()=>{
 const app={},routes={};
 for(const m of ['get','post','put','delete'])app[m]=(path,access,handler)=>routes[m+' '+path]={access,handler};
 const doc=new Squad({key:'squads',__v:0});
 doc.save=async()=>{await doc.validate();doc.__v++;return doc;};
 const gate=admin=>(req,res,next)=>!req.auth?res.status(401).json({}):admin&&!req.auth.isAdmin?res.status(403).json({}):next();
 require('./squadRoutes')({app,Squad:{findOne:async()=>doc},Player:{find:()=>({lean:async()=>candidates.map(p=>({_id:p.id.slice(2),name:p.name}))})},Training:{},requireAdmin:gate(true),requireAccess:()=>gate(false)});
 async function invoke(path,body,auth){return new Promise(resolve=>{const r=routes['post '+path];const res={code:200,status(c){this.code=c;return this;},json(data){resolve({code:this.code,data});}};const req={body,auth};r.access(req,res,()=>r.handler(req,res));});}
 assert.equal((await invoke('/squads/hall',{...event,version:0},null)).code,401);
 assert.equal((await invoke('/squads/photos',{photos:[]},{username:'coach'})).code,403);
 assert.equal((await invoke('/squads/hall',{...event,version:0},{username:'coach'})).code,200);
 assert.equal((await invoke('/squads/hall',{...event,version:0},{username:'coach'})).code,409);
 assert.equal(doc.hallEvents.length,1);
});
