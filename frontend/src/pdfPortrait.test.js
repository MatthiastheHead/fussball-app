import test from 'node:test';
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import { drawPdfPortrait } from './pdfPortrait.js';
import { createSquadPdf } from './squadPdf.js';
import { createTrainingReportPdf, createChildReportPdf } from './trainingReportPdf.js';
import { slots } from './squadUtils.js';
// Synthetic 16x16 PNG and JPEG; no real roster photos in source control.
const photo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAMklEQVR4nGPUyFvFQApgIkk1ORpYMIWuR+1C5mouc6Ovk+jsaTTvIgvCvT4I/TAcNAAANogJT98EtUgAAAAASUVORK5CYII=';
const jpeg='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwChoVhFqes29nOzrHJuyUIB4UnuD6VZ8TaRb6NqUdtbPKyNCJCZCCckkdgPSt34e/8AMR/7Zf8As9XfHv8AyAoP+vlf/QWq6uY1I5sqC+HRW82r3/Gxy08FB5c632t/u0sf/9k=';
const people=Array.from({length:15},(_,i)=>({id:'id'+i,name:'Testspielerin '+(i+1),photo:i===14?'':i%2===0?photo:jpeg}));
const report={season:'2026/27',fromDate:'2026-07-01',toDate:'2026-12-27',totalTrainings:10,data:people.map((p,i)=>({name:p.name,memberSince:'Seit Saisonbeginn',note:'Beispielnotiz',percent:80,attendCount:8,consideredCount:10,excusedCount:1,unexcusedCount:1,inactiveCount:0,averageRating:'2,5',averageRatingValue:2.5,pointsTotal:20}))};
const game={opponent:'Testteam',date:'2026-12-28',time:'13:30',location:'Sporthalle',fieldPlayers:5,formation:'2-2-1',benchSize:9,captainId:'id1',viceCaptainIds:['id2'],lineup:[...slots('2-2-1').map((p,i)=>({...p,personId:people[i].id,name:people[i].name})),...people.slice(6).map(p=>({personId:p.id,name:p.name,role:'bench',position:'ST',x:50,y:50}))]};
test('original PNG is embedded; missing, corrupt and remote photos fall back safely',()=>{
 const doc=new jsPDF();
 assert.equal(drawPdfPortrait(doc,people[0],14,14,12),true);
 assert.equal(drawPdfPortrait(doc,people[1],14,30,12),true);
 assert.equal(drawPdfPortrait(doc,people[14],30,14,12),false);
 assert.equal(drawPdfPortrait(doc,{name:'Test',photo:'data:image/png;base64,AAAA'},45,14,12),false);
 assert.equal(drawPdfPortrait(doc,{name:'Test',photo:'https://example.invalid/photo.png'},60,14,12),false);
 assert.ok(doc.output().includes('/Subtype /Image'));
});
test('all player PDF types embed central roster photos and retain pagination',()=>{
 const squad=createSquadPdf(game,{generatedBy:'Test',generatedAt:'2026-12-27T09:00:00Z',candidates:people});
 const table=createTrainingReportPdf(report,{players:people});
 const cards=createChildReportPdf(report,{players:people});
 for (const doc of [squad,table,cards]) {
   assert.ok(doc.output().includes('/Subtype /Image'));
   assert.ok(doc.getNumberOfPages()>=2);
 }
 assert.equal(cards.getNumberOfPages(),4);
});
export {people,report,game};
