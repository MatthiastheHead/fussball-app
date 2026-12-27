import test from 'node:test';
import assert from 'node:assert/strict';
import {hallConfig,suggestHall,historyPositions,prepareHallImport,matchPlayer} from './hallPlanner.js';
const people=Array.from({length:15},(_,i)=>({id:'p:'+i,name:'Test '+i,mainPosition:i<2?'TW':i<7?'IV':'ST'}));
test('15 Zusagen auf zwei Teams ohne Duplikate, 8/7 und je eine Torhüterin',()=>{
 const teams=suggestHall(people,[],[hallConfig(),hallConfig()],{});
 assert.deepEqual(teams.map(t=>t.lineup.length).sort(),[7,8]);
 assert.equal(new Set(teams.flatMap(t=>t.lineup.map(p=>p.personId))).size,15);
 assert.ok(teams.every(t=>t.lineup.filter(p=>p.role==='keeper').length===1));
 assert.ok(teams.every(t=>t.lineup.filter(p=>p.role==='field').length===4));
});
test('Historische Torposition berücksichtigt, kein unbekannter Keeper erfunden',()=>{
 const p=[{id:'p:1',name:'A',mainPosition:'IV'},{id:'p:2',name:'B',mainPosition:'ST'}];
 const h=historyPositions([{date:'2025-01-01',lineup:[{personId:'p:1',position:'TW',role:'keeper'}]}],[],'2025-02-01');
 const teams=suggestHall(p,[],[hallConfig(),hallConfig()],h);
 assert.ok(teams.flatMap(t=>t.lineup).some(p=>p.personId==='p:1'&&p.role==='keeper'));
 assert.equal(teams.flatMap(t=>t.lineup).filter(p=>p.role==='keeper').length,1);
});
test('Import gleicht Namen eindeutig ab und zeigt fehlende Spielerinnen an',()=>{
 const candidates=[{id:'p:x',playerId:'x',name:'Alex Beispiel'},{id:'p:y',playerId:'y',name:'Alex Andere'}];
 assert.equal(matchPlayer('Alex',candidates),null);
 assert.equal(matchPlayer('Alex Beispiel',candidates).id,'p:x');
 const f={format:'squadhq-hall-import-v1',people:[{key:'a',name:'Alex Beispiel',photo:'data:image/png;base64,example'},{key:'b',name:'Nicht vorhanden'}],events:[{teams:[{fieldPlayers:4,lineup:[{key:'a',role:'field'},{key:'b',role:'field'}]}]}]};
 const r=prepareHallImport(f,candidates);
 assert.deepEqual(r.blocking,['b']);assert.equal(r.photos.length,1);
});
