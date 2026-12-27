import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLineupReportModel,prepareAnonymousTexts,lineupReportFilename,redactFeedbackText} from './lineupReportData.js';
import {createLineupReportPdf} from './lineupReportPdf.js';
const secretName='Anna Beispiel',coach='Robert Muster',date='2026-12-27T15:15:00Z';
const attempt={loggedInAt:date,teamsShownAt:date,revealedAt:date,answeredAt:[date],answers:[1],correct:1};
const stats={
 show:{title:'Testturnier Beispiel',date:'2026-12-28',surface:'hall',questions:[{topic:'Grundordnung mit Anna',options:['Falsch','Richtig','Auch falsch'],correct:1}],teams:[{lineup:[{name:'Anna',photo:'SECRET-PHOTO'}]}]},
 people:[{name:secretName,inSquad:true,attempts:[attempt]},{name:'Lea Test',inSquad:false,attempts:[]}],trainers:[{name:coach,attempts:[attempt]}],
 participants:1,completed:0,revealed:1,questionStats:[{topic:'Grundordnung mit Anna',prompt:'Anna spielt?',answered:1,correct:1,options:[0,1,0]}],
 mood:{total:3,counts:[0,0,1,0,2]},teamFeedback:{total:1,counts:[0,0,1,0,0],commentCount:1,wishCount:1,responses:[{rating:3,comment:'Anna Beispiel spielte mit Lea. Gute Pässe.',wish:'Mit Anna zusammen. Nr. 15'}],trainerResponses:[{rating:5,comment:'Trainer-Test'}]},lineupFeedback:{total:1,counts:[0,0,0,1,0],commentCount:0,wishCount:1,responses:[{rating:4,comment:'',wish:'Mehr Mittelfeld.'}]}
};
test('Compact report includes aggregated quiz, mood, team and lineup results; named detail includes logs',()=>{
 const summary=createLineupReportModel(stats,'summary');assert.equal(summary.surveyRows.length,5);assert.equal(summary.feedbackCounts.length,2);assert.equal(summary.logs,undefined);assert.equal(summary.feedbackTexts,undefined);assert.ok(!JSON.stringify(summary).includes(secretName));
 const detail=createLineupReportModel(stats,'detail');assert.ok(JSON.stringify(detail.logs).includes(secretName));assert.ok(JSON.stringify(detail.trainerLogs).includes(coach));assert.ok(JSON.stringify(detail.feedbackTexts).includes('Gute Pässe.'));assert.ok(JSON.stringify(detail.feedbackTexts).includes('Mehr Mittelfeld.'));assert.ok(!JSON.stringify(detail).includes('SECRET-PHOTO'));
});
test('Anonymous report requires reviewed free texts and excludes all personal log data',()=>{
 const draft=prepareAnonymousTexts(stats);assert.equal(draft.length,2);assert.ok(draft[0].comment.includes('Gute Pässe.'));assert.ok(!JSON.stringify(draft).includes('Anna'));assert.ok(!JSON.stringify(draft).includes('Lea'));assert.ok(!JSON.stringify(draft).includes('Nr. 15'));
 assert.throws(()=>createLineupReportModel(stats,'anonymous'),/prüfen/);
 draft[0].wish='Näher zusammenspielen.';const m=createLineupReportModel(stats,'anonymous',draft);const str=JSON.stringify(m);
 for(const privateText of [secretName,'Anna','Lea',coach,'2026-12-28','Testturnier','15:15','SECRET-PHOTO','Grundordnung mit'])assert.ok(!str.includes(privateText),privateText);
 assert.ok(str.includes('Gute Pässe.'));assert.ok(str.includes('Näher zusammenspielen.'));assert.ok(str.includes('Mehr Mittelfeld.'));assert.equal(m.logs,undefined);assert.equal(m.trainerFeedback,undefined);
 assert.ok(!redactFeedbackText('anna@example.com, 015123456789, 2015, 01.01.2015',stats).includes('@'));
});
test('All three PDF exports render valid PDF pages',()=>{
 const draft=prepareAnonymousTexts(stats);
 for(const mode of ['summary','detail','anonymous']){
  const pdf=createLineupReportPdf(stats,mode,mode==='anonymous'?draft:undefined);
  assert.ok(pdf.getNumberOfPages()>=1);
  assert.ok(pdf.output('arraybuffer').byteLength>1000);
  assert.match(lineupReportFilename(mode),/\.pdf$/);
 }
});
