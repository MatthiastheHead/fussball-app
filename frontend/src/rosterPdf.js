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
export function createRosterPdf({teams,candidates,date,title='',trainer='Matthias Kopf',trainersByTeam,teamLabels,includeBirthDate=true,includePhotos=true,logos=[]}) {
  if(!teams?.length||teams.length>2)throw Error('Bitte einen oder zwei Spielkader auswählen.');
  const groups=rosterRows(teams,candidates,{includeBirthDate});
  const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
  for(const [style,data] of Object.entries({normal,bold})) {doc.addFileToVFS('Squad-'+style+'.ttf',data);doc.addFont('Squad-'+style+'.ttf','Squad',style);}
  function text(value,x,y,size=10,weight='normal',color=navy){doc.setFont('Squad',weight);doc.setFontSize(size);doc.setTextColor(...color);doc.text(clean(value),x,y);}
  function header(label){
    text('VfB Werther 1920 e.V. | D-Juniorinnen',14,17,11,'bold');
    text('Mannschaftsliste',14,29,23,'bold');
    text(dateLabel(date)+'  ·  Ballerinas',14,38,11);
    if(title){doc.setFontSize(9.5);doc.text(doc.splitTextToSize(clean(title),113).slice(0,2),14,44);}
    // Equal-height, aspect-ratio-preserving logo boxes; keep original transparency.
    logos.forEach((logo,i)=>{
      const props=doc.getImageProperties(logo), maxW=29,maxH=34;
      const scale=Math.min(maxW/props.width,maxH/props.height);
      const w=props.width*scale,h=props.height*scale;
      doc.addImage(logo,'PNG',133+i*34+(maxW-w)/2,10+(maxH-h)/2,w,h);
    });
    doc.setDrawColor(...navy);doc.setLineWidth(.45);doc.line(14,51,196,51);
    text(label,14,61,15,'bold');
  }
  groups.forEach((group,i)=>{
    if(i>0)doc.addPage();
    const label=teamLabels?.[i]||'VfB Werther'+(teams.length>1?' '+(i+1):'');
    header(label);
    // Keep the requested spare rows on each team sheet.
    const blankCount=label==='VfB Werther 2'?2:1;
    const displayed=[...group,...Array(blankCount).fill(null)];
    const body=displayed.map(p=>[...(includePhotos?['']:[]),p?String(p.number??''):'',p?p.fullName:'',...(includeBirthDate?[p?p.birthDate:'']:[])]);
    const startY=65, headHeight=8, tableLimit=261, available=tableLimit-startY-headHeight;
    const numberIndex=includePhotos?1:0,nameIndex=numberIndex+1;
    const nameWidth=182-(includePhotos?19:0)-35-(includeBirthDate?38:0);
    const columns={...(includePhotos?{0:{cellWidth:19}}:{}),[numberIndex]:{cellWidth:35,halign:'center',fontStyle:'bold'},[nameIndex]:{cellWidth:nameWidth},...(includeBirthDate?{[nameIndex+1]:{cellWidth:38}}:{})};
    let fontSize=displayed.length>19?8.2:displayed.length>13?9.5:11;
    let cellPadding=displayed.length>19?0.8:1.6;
    let rowHeight;
    // A compact layout for large field-squads, while keeping normal indoor lists large and clear.
    for(let attempt=0;attempt<8;attempt++){
      doc.setFont('Squad','normal');doc.setFontSize(fontSize);
      const lineH=fontSize*1.15*25.4/72;
      const natural=body.map(row=>Math.max(1,doc.splitTextToSize(row[nameIndex],nameWidth-cellPadding*2-1).length)*lineH+cellPadding*2);
      rowHeight=Math.min(15,available/Math.max(1,displayed.length));
      if(natural.reduce((sum,h)=>sum+Math.max(rowHeight,h),0)<=available+.01)break;
      rowHeight=Math.max(4.5, (available-natural.reduce((sum,h)=>sum+Math.max(0,h-rowHeight),0))/Math.max(1,displayed.length));
      if(natural.reduce((sum,h)=>sum+Math.max(rowHeight,h),0)<=available+.01)break;
      fontSize=Math.max(6.5,fontSize-.7);cellPadding=Math.max(.5,cellPadding-.2);
    }
    const portraitSize=Math.min(12.5,rowHeight-1.6,18);
    autoTable(doc,{
      head:[[...(includePhotos?['Foto']:[]),'Rückennummer','Vor- und Nachname',...(includeBirthDate?['Geburtsdatum']:[])]],
      body, startY, theme:'grid',margin:{left:14,right:14,top:15,bottom:29},rowPageBreak:'avoid',
      styles:{font:'Squad',fontSize,cellPadding,valign:'middle',overflow:'linebreak',lineColor:[208,219,232],lineWidth:.12},
      headStyles:{fillColor:navy,textColor:255,fontSize:fontSize>9?8.7:8,fontStyle:'bold',minCellHeight:headHeight},
      bodyStyles:{minCellHeight:rowHeight,textColor:navy,fillColor:[255,255,255]},
      alternateRowStyles:{fillColor:pale},
      columnStyles:columns,
      didDrawCell({section,column,row,cell}){const person=displayed[row.index];if(includePhotos&&section==='body'&&column.index===0&&person)drawPdfPortrait(doc,person,cell.x+(cell.width-portraitSize)/2,cell.y+(cell.height-portraitSize)/2,portraitSize);}
    });
    if(doc.getNumberOfPages()!==i+1||doc.lastAutoTable.finalY>tableLimit+.2)throw Error('Der Kader ist zu groß für ein A4-Blatt. Bitte die Namenslängen prüfen.');
    const selected=Array.isArray(trainersByTeam)?clean(trainersByTeam[i]):clean(trainer);
    doc.setDrawColor(...navy);doc.setLineWidth(.2);doc.line(14,267,196,267);
    text('TW = Torhüterin | K = Kapitänin',14,272,8);
    if(selected){
      doc.setFont('Squad','bold');doc.setFontSize(13.5);
      const lines=doc.splitTextToSize('Trainer: '+selected,182);
      if(lines.length>2){doc.setFontSize(11);doc.text(doc.splitTextToSize('Trainer: '+selected,182).slice(0,2),14,280);}
      else{doc.text(lines,14,281);}
    }
  });
  return doc;
}
