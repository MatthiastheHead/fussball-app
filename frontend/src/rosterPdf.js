import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { normal, bold } from './squadPdfFont.js';
import { drawPdfPortrait } from './pdfPortrait.js';
const navy=[18,42,76], pale=[238,244,251];
const clean=s=>String(s||'').replace(/[\u0000-\u001f]/g,' ').trim();
const dateLabel=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')?s.split('-').reverse().join('.'):'';
const roles={keeper:0,field:1,bench:2};
export function rosterRows(teams,candidates,{includeBirthDate=true}={}) {
  const people=new Map(candidates.map(p=>[p.id,p]));
  const missing=[];
  const result=teams.map(t=>[...t.lineup].sort((a,b)=>roles[a.role]-roles[b.role]).map(p=>{
    const person=people.get(p.personId);
    if (!person?.fullName?.trim()) missing.push(p.name+': vollständiger Name');
    if (String(person?.number??'').trim() && !/^\d{1,2}$/.test(String(person.number))) missing.push(p.name+': Rückennummer prüfen');
    if (includeBirthDate && person?.birthDate && !dateLabel(person.birthDate)) missing.push(p.name+': Geburtsdatum prüfen');
    const marks=[p.role==='keeper'?'TW':'',t.captainId===p.personId?'K':''].filter(Boolean);
    return {...person,fullName:clean(person?.fullName)+(marks.length?' ('+marks.join(', ')+')':''),birthDate:dateLabel(person?.birthDate)};
  }));
  if(missing.length) throw Error('Bitte Stammdaten in der Kaderverwaltung ergänzen: '+missing.join('; ')+'.');
  return result;
}
export async function rosterLogos() {
  const paths=['/brand/vfb-werther.png','/brand/ballerinas.png'];
  return Promise.all(paths.map(async path=>{
    const response=await fetch(path,{cache:'force-cache'});
    if(!response.ok)throw Error('Das Vereins- oder Mannschaftslogo konnte nicht geladen werden.');
    return new Uint8Array(await response.arrayBuffer());
  }));
}
export function createRosterPdf({teams,candidates,date,title='',trainer='Matthias Kopf',includeBirthDate=true,logos=[]}) {
  if(!teams?.length||teams.length>2)throw Error('Bitte einen oder zwei Spielkader auswählen.');
  const groups=rosterRows(teams,candidates,{includeBirthDate});
  const doc=new jsPDF({unit:'mm',format:'a4'});
  for(const [style,data] of Object.entries({normal,bold})) {doc.addFileToVFS('Squad-'+style+'.ttf',data);doc.addFont('Squad-'+style+'.ttf','Squad',style);}
  function text(value,x,y,size=10,weight='normal',color=navy){doc.setFont('Squad',weight);doc.setFontSize(size);doc.setTextColor(...color);doc.text(clean(value),x,y);}
  function header(){
    text('VfB Werther 1920 e.V. | D-Juniorinnen',14,17,11,'bold');
    text('Mannschaftsliste',14,28,21,'bold');
    text(dateLabel(date)+'  ·  Ballerinas',14,37,11);
    if(title){doc.setFontSize(9);doc.text(doc.splitTextToSize(clean(title),123).slice(0,2),14,43);}
    logos.forEach((logo,i)=>{const props=doc.getImageProperties(logo);const maxW=25,maxH=29,scale=Math.min(maxW/props.width,maxH/props.height);const w=props.width*scale,h=props.height*scale;doc.addImage(logo,'PNG',143+i*28+(maxW-w)/2,11+(maxH-h)/2,w,h);});
    doc.setDrawColor(...navy);doc.setLineWidth(.45);doc.line(14,49,196,49);
  }
  header();
  const totalRows=groups.reduce((n,g,i)=>n+g.length+(teams.length===2?(i===0?1:2):1),0);
  const together=teams.length===1||totalRows<=18;
  let y=55;
  groups.forEach((group,i)=>{
    if(i>0 && (!together||y>190)){doc.addPage();header();y=55;}
    text('VfB Werther'+(teams.length>1?' '+(i+1):''),14,y,13,'bold');
    const blankCount=teams.length===2?(i===0?1:2):1;
    const displayed=[...group,...Array(blankCount).fill(null)];
    const body=displayed.map(p=>p?['',String(p.number??''),p.fullName,...(includeBirthDate?[p.birthDate]:[])]:['','','',...(includeBirthDate?['']:[])]);
    autoTable(doc,{
      head:[['Foto','Rückennummer','Vor- und Nachname',...(includeBirthDate?['Geburtsdatum']:[])]],
      body, startY:y+3, theme:'grid',margin:{left:14,right:14,top:15,bottom:29},rowPageBreak:'avoid',
      styles:{font:'Squad',fontSize:9,cellPadding:1.5,valign:'middle',overflow:'linebreak',lineColor:[208,219,232],lineWidth:.12},
      headStyles:{fillColor:navy,textColor:255,fontSize:8.6,fontStyle:'bold',minCellHeight:7},
      bodyStyles:{minCellHeight:9.8,textColor:navy,fillColor:[255,255,255]},
      alternateRowStyles:{fillColor:pale},
      columnStyles:includeBirthDate?{0:{cellWidth:14},1:{cellWidth:31,halign:'center',fontStyle:'bold'},2:{cellWidth:99},3:{cellWidth:38}}:{0:{cellWidth:14},1:{cellWidth:31,halign:'center',fontStyle:'bold'},2:{cellWidth:137}},
      didDrawCell({section,column,row,cell}){const person=displayed[row.index];if(section==='body'&&column.index===0&&person)drawPdfPortrait(doc,person,cell.x+(cell.width-8.6)/2,cell.y+(cell.height-8.6)/2,8.6);}
    });
    y=doc.lastAutoTable.finalY+8;
  });
  const n=doc.getNumberOfPages();
  for(let page=1; page<=n;page++){doc.setPage(page);if(page===n){text('TW = Torhüterin | K = Kapitänin',14,272,8);text('Trainer: '+trainer,14,284,14,'bold');}if(n>1)text(page+'/'+n,187,284,9);}
  return doc;
}
