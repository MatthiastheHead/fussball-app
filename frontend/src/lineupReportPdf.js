import {jsPDF} from 'jspdf';
import autoTable from 'jspdf-autotable';
import {normal,bold} from './squadPdfFont.js';
import {createLineupReportModel,lineupReportFilename} from './lineupReportData.js';
export {lineupReportFilename};
const NAVY=[21,52,83],BLUE=[33,89,141],GRAY=[70,88,108],PALE=[236,244,251];
export function createLineupReportPdf(stats,mode='summary',reviewedTexts){
 const model=createLineupReportModel(stats,mode,reviewedTexts);
 const doc=new jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
 for(const [style,data] of Object.entries({normal,bold})){doc.addFileToVFS('Lineup-'+style+'.ttf',data);doc.addFont('Lineup-'+style+'.ttf','Lineup',style);}
 const width=doc.internal.pageSize.getWidth(),height=doc.internal.pageSize.getHeight(),margin=12;
 doc.setProperties({title:'SquadHQ - '+model.title,subject:'Kader-Show Auswertung',author:'SquadHQ',creator:'SquadHQ'});
 const addPage=()=>{doc.addPage();y=19;};
 const print=(s,x,y,size=10,color=NAVY,weight='normal')=>{doc.setFont('Lineup',weight);doc.setFontSize(size);doc.setTextColor(...color);doc.text(String(s),x,y);};
 doc.setFillColor(...NAVY);doc.rect(0,0,width,26,'F');
 print('SquadHQ | Kader-Show',margin,9,10,[225,238,251],'bold');
 print(model.title,margin,19,19,[255,255,255],'bold');
 let y=31;
 doc.setFont('Lineup','normal');doc.setFontSize(9);
 const subtitle=doc.splitTextToSize(model.subtitle,width-2*margin);
 doc.setTextColor(...GRAY);doc.text(subtitle,margin,y);y+=subtitle.length*4+3;
 const section=(title,rows,head,opts={})=>{
  if(y>height-36)addPage();
  print(title,margin,y,12,NAVY,'bold');y+=3;
  const body=rows.length?rows:[head.map((_,i)=>i===0?'Keine Daten vorhanden.':'–')];
  autoTable(doc,{startY:y,head:[head],body,theme:'grid',margin:{left:margin,right:margin,top:18,bottom:15},
    styles:{font:'Lineup',fontSize:8,cellPadding:1.55,overflow:'linebreak',valign:'middle',lineColor:[211,225,238],lineWidth:.12,textColor:NAVY},
    headStyles:{fillColor:BLUE,textColor:255,fontStyle:'bold'},alternateRowStyles:{fillColor:PALE},
    rowPageBreak:'avoid',...opts});
  y=doc.lastAutoTable.finalY+8;
 };
 section('Kennzahlen',model.statsRows,['Kennzahl','Ergebnis'],{columnStyles:{0:{cellWidth:135},1:{cellWidth:51}}});
 section('Spannung und Zufriedenheit',model.surveyRows,['Spannung im Wartezimmer','Stimmen','Zufriedenheit','Teams','Start'],{columnStyles:{0:{cellWidth:58},1:{cellWidth:23},2:{cellWidth:59},3:{cellWidth:23},4:{cellWidth:23}}});
 section('Quiz · jeweils erster Versuch',model.quizRows,['Frage / Thema','Beantwortet','Richtig','Anteil'],{columnStyles:{0:{cellWidth:105},1:{cellWidth:30},2:{cellWidth:25},3:{cellWidth:26}}});
 section('Freitext-Rückmeldungen',model.feedbackCounts,['Bereich','Kommentare','Wünsche'],{columnStyles:{0:{cellWidth:104},1:{cellWidth:41},2:{cellWidth:41}}});
 if(mode!=='summary'){
  addPage();
  section('Quiz · Antwortverteilung je Frage',model.distributions,['Frage / Thema','Antwortoption','Anzahl','Lösung'],{columnStyles:{0:{cellWidth:45},1:{cellWidth:99},2:{cellWidth:21},3:{cellWidth:21}}});
  section(mode==='anonymous'?'Geprüfte, anonymisierte Kommentare und Wünsche':'Kommentare und Wünsche · ohne Namensanzeige',model.feedbackTexts,['Bereich','Bewertung','Kommentar','Wunsch'],{columnStyles:{0:{cellWidth:29},1:{cellWidth:39},2:{cellWidth:59},3:{cellWidth:59}}});
  if(mode==='detail'){
   if(model.trainerFeedback.length)section('Trainer-Testfeedback · separat',model.trainerFeedback,['Bereich','Bewertung','Kommentar','Wunsch'],{columnStyles:{0:{cellWidth:29},1:{cellWidth:39},2:{cellWidth:59},3:{cellWidth:59}}});
   addPage();
   section('Anmeldeprotokoll der Spielerinnen',model.logs,['Spielerin','Spielkader','Versuch','Anmeldung','Teams gesehen','Start gesehen','Richtig'],{columnStyles:{0:{cellWidth:36},1:{cellWidth:29},2:{cellWidth:16},3:{cellWidth:30},4:{cellWidth:30},5:{cellWidth:30},6:{cellWidth:15}}});
   section('Quizantworten je Anmeldung',model.answers,['Spielerin','Versuch','Frage','Gewählte Antwort','Ergebnis','Zeit'],{columnStyles:{0:{cellWidth:35},1:{cellWidth:16},2:{cellWidth:13},3:{cellWidth:71},4:{cellWidth:20},5:{cellWidth:31}}});
   if(model.trainerLogs.length){
    section('Anmeldeprotokoll der Trainer-Tests',model.trainerLogs,['Trainer','Rolle','Versuch','Anmeldung','Teams gesehen','Start gesehen','Richtig'],{columnStyles:{0:{cellWidth:36},1:{cellWidth:29},2:{cellWidth:16},3:{cellWidth:30},4:{cellWidth:30},5:{cellWidth:30},6:{cellWidth:15}}});
    section('Quizantworten der Trainer-Tests',model.trainerAnswers,['Trainer','Versuch','Frage','Gewählte Antwort','Ergebnis','Zeit'],{columnStyles:{0:{cellWidth:35},1:{cellWidth:16},2:{cellWidth:13},3:{cellWidth:71},4:{cellWidth:20},5:{cellWidth:31}}});
   }
  }
 }
 const pages=doc.getNumberOfPages();
 for(let i=1;i<=pages;i++){doc.setPage(i);if(i>1){print('SquadHQ | '+model.title,margin,10,9,GRAY,'bold');doc.setDrawColor(192,210,226);doc.line(margin,12,width-margin,12);}
  doc.setDrawColor(192,210,226);doc.line(margin,height-11,width-margin,height-11);
  print(mode==='anonymous'?'Anonymisierte Fassung · Freitexte geprüft':'Trainer-Auswertung · intern',margin,height-6,8,GRAY);
  print(i+' / '+pages,width-margin-16,height-6,8,GRAY);
 }
 return doc;
}
