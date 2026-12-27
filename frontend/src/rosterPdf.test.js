import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRosterPdf,rosterRows } from './rosterPdf.js';
import { parseRosterMetadata } from './rosterMetadata.js';
import {createSquadPdf} from './squadPdf.js';
import {slots} from './squadUtils.js';
const people=Array.from({length:15},(_,i)=>({id:'id'+i,name:'Test '+i,fullName:'Testspielerin Beispiel '+i,number:String(i+1),birthDate:'2015-03-04'}));
const team=(list)=>({lineup:list.map((p,i)=>({...((i<5)?slots('1-2-1')[i]:{role:'bench',position:'',x:50,y:50}),personId:p.id,name:p.name})), captainId:list[2].id,viceCaptainIds:[],fieldPlayers:4,formation:'1-2-1',benchSize:5});
const teams=[team(people.slice(0,8)),team(people.slice(8))];
const logos=['vfb-werther.png','ballerinas.png'].map(f=>new Uint8Array(fs.readFileSync(new URL('../public/brand/'+f,import.meta.url))));
test('Hattorf-Format: pro Team eine A4-Seite mit Freizeilen und festen Stammdaten',()=>{
 const doc=createRosterPdf({teams,candidates:people,date:'2026-12-28',title:'Hallencup',logos});
 assert.equal(doc.getNumberOfPages(),2);
 assert.ok(doc.output().includes('/Subtype /Image'));
 const rows=rosterRows(teams,people);
 assert.equal(rows[0][0].fullName,'Testspielerin Beispiel 0 (TW)');
 assert.equal(rows[1][2].number,'11');
 assert.equal(rosterRows(teams,people.map((p,i)=>i===0?{...p,number:'',birthDate:''}:p))[0][0].number,'');
 assert.equal(rosterRows(teams,people.map((p,i)=>i===0?{...p,number:'',birthDate:''}:p))[0][0].birthDate,'');
 assert.throws(()=>rosterRows(teams,people.map((p,i)=>i===0?{...p,number:'x'}:p)),/Rückennummer/);
 assert.throws(()=>rosterRows(teams,people.map((p,i)=>i===0?{...p,fullName:''}:p)),/vollständiger Name/);
});
test('Stammdaten-Import ordnet eindeutig zu und lässt fehlende Nummern unverändert',()=>{
 assert.deepEqual(parseRosterMetadata('Test 0;Test Vorname;19;2015-03-04\nTest 1;Anderes Kind;;',people),[{id:'id0',fullName:'Test Vorname',number:'19',birthDate:'2015-03-04'},{id:'id1',fullName:'Anderes Kind'}]);
 assert.throws(()=>parseRosterMetadata('Unbekannt;Test;10;',people),/Unbekannter/);
 assert.throws(()=>parseRosterMetadata('Test 0;Test;10;2026-02-31',people),/prüfen/);
});
test('Hallentaktik-PDF wird mit Halbfeld erstellt',()=>{
 const doc=createSquadPdf({...teams[0],opponent:'Halle',date:'2026-12-28',location:'Sporthalle',time:'13:30'},{generatedBy:'Test',generatedAt:'2026-12-27T09:00:00Z',candidates:people,surface:'hall'});
 assert.equal(doc.getNumberOfPages(),2);
});
test('einzelnes Team behält Teamnummer, Logos und optionale Trainerzeile',()=>{
 const first=createRosterPdf({teams:[teams[1]],teamLabels:['VfB Werther 2'],candidates:people,date:'2026-12-28',trainersByTeam:[''],logos});
 const second=createRosterPdf({teams,candidates:people,date:'2026-12-28',trainersByTeam:['Trainer Alpha','Trainer Beta'],logos});
 assert.equal(first.getNumberOfPages(),1);
 assert.equal(second.getNumberOfPages(),2);
 assert.ok(first.output().includes('/Subtype /Image'));
});
test('maximaler Rasenkader bleibt auf einer A4-Seite',()=>{
 const candidates=Array.from({length:26},(_,i)=>({id:'big'+i,name:'Test '+i,fullName:'Testspielerin Beispiel '+i,number:String(i+1),birthDate:'2015-03-04'}));
 const doc=createRosterPdf({teams:[team(candidates)],candidates,date:'2026-12-28',logos,trainersByTeam:['']});
 assert.equal(doc.getNumberOfPages(),1);
});
export {people,teams,logos};

 test('Spielerliste ohne Fotos entfernt die komplette Fotospalte und bettet keine Porträts ein',()=>{
 const photo='data:image/png;base64,'+Buffer.from(logos[0]).toString('base64');
 const candidates=people.map((p,i)=>i===0?{...p,photo}:p);
 const props={teams:[teams[0]],candidates,date:'2026-12-28',trainersByTeam:['Testtrainer']};
 const withPhotos=createRosterPdf(props);
 assert.equal(withPhotos.lastAutoTable.columns.length,4);
 assert.ok(withPhotos.output().includes('/Subtype /Image'));
 for(const includeBirthDate of [true,false]){
  const without=createRosterPdf({...props,includePhotos:false,includeBirthDate});
  assert.equal(without.getNumberOfPages(),1);assert.equal(without.lastAutoTable.columns.length,includeBirthDate?3:2);
  assert.equal(without.lastAutoTable.columns[0].width,35);assert.equal(without.lastAutoTable.columns[1].width,includeBirthDate?109:147);
  assert.ok(!without.output().includes('/Subtype /Image'));
  assert.equal(without.lastAutoTable.head[0].cells[0].text[0],'Rückennummer');
  const logoOnly=createRosterPdf({...props,includePhotos:false,includeBirthDate,logos});
  const noPhotoCandidates=createRosterPdf({...props,candidates:people,includePhotos:false,includeBirthDate,logos});
  const count=doc=>(doc.output().match(/\/Subtype \/Image/g)||[]).length;
  assert.equal(count(logoOnly),count(noPhotoCandidates));assert.ok(count(logoOnly)>0);
 }
 });
