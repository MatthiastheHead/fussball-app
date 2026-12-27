import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { normal, bold } from './squadPdfFont.js';
import { POSITIONS } from './squadUtils.js';
import { drawPdfPortrait, portraitTableHook } from './pdfPortrait.js';
const clean = text => String(text || '').replace(/[\u0000-\u001f]/g, ' ');
const dateLabel = date => String(date).split('-').reverse().join('.');
export function createSquadPdf(game, { generatedBy, generatedAt, candidates = [], surface = 'grass' }) {
  const stamp = new Date(generatedAt);
  if (!generatedBy || Number.isNaN(stamp.getTime())) throw new Error('Benutzer oder Exportzeit fehlen.');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  for (const [style, data] of Object.entries({ normal, bold })) { doc.addFileToVFS(`Squad-${style}.ttf`, data); doc.addFont(`Squad-${style}.ttf`, 'Squad', style); }
  const navy = [15, 34, 49], green = [37, 102, 77];
  const leaders = game.viceCaptainIds || [];
  const roster = new Map(candidates.map(p => [p.id, p]));
  const portraitFor = p => roster.get(p.personId) || { name: p.name };
  const badge = p => game.captainId === p.personId ? 'C' : leaders.includes(p.personId) ? `V${leaders.indexOf(p.personId) + 1}` : '';
  const text = (value, x, y, size = 10, color = navy, weight = 'normal') => { doc.setFont('Squad', weight); doc.setFontSize(size); doc.setTextColor(...color); doc.text(clean(value), x, y); };
  text('SquadHQ | Spielkader', 14, 19, 20, navy, 'bold');
  doc.setFontSize(12);
  const heading = doc.splitTextToSize(clean(game.opponent), 180);
  doc.setFontSize(12); doc.text(heading, 14, 28);
  let y = 29 + heading.length * 5;
  text(`${dateLabel(game.date)} | ${game.time} Uhr | ${game.fieldPlayers}+1 | ${game.formation}`, 14, y, 10);
  y += 6; doc.setFontSize(10); const location = doc.splitTextToSize(`Spielort: ${clean(game.location) || 'Noch offen'}`, 180); doc.text(location, 14, y); y += location.length * 5 + 5;
  const hall = surface === 'hall';
  const px = 32, py = y, pw = 146, ph = Math.min(hall ? 140 : 175, 244 - py);
  doc.setFillColor(...(hall ? [231,190,133] : green)); doc.rect(px, py, pw, ph, 'F');
  if (hall) {
    doc.setDrawColor(209,160,103);doc.setLineWidth(.15);
    for(let i=1;i<13;i++)doc.line(px+pw*i/13,py,px+pw*i/13,py+ph);
    doc.setDrawColor(255,244,220);doc.setLineWidth(.65);doc.rect(px,py,pw,ph);
    doc.saveGraphicsState();doc.rect(px,py,pw,ph,null);doc.clip();doc.discardPath();doc.ellipse(px+pw/2,py,pw*.14,ph*.13,'S');doc.restoreGraphicsState();
    doc.setDrawColor(255,244,220);doc.roundedRect(px+pw*.25,py+ph*.76,pw*.5,ph*.24,15,15,'S');
    doc.setDrawColor(135,63,70);doc.rect(px+pw*.4,py+ph*.96,pw*.2,ph*.04,'S');
    text('ANGRIFF',px+3,py+5,7,navy);
  } else {
    doc.setDrawColor(215,236,218);doc.setLineWidth(.4);doc.rect(px,py,pw,ph);doc.line(px,py+ph/2,px+pw,py+ph/2);
    doc.circle(px+pw/2,py+ph/2,17);doc.rect(px+pw*.23,py,pw*.54,ph*.16);doc.rect(px+pw*.23,py+ph*.84,pw*.54,ph*.16);
    text('ANGRIFF',px+3,py+5,7,[226,239,228]);
  }
  const players = game.lineup.filter(p => p.role !== 'bench');
  players.forEach(p => {
    const x = px + Math.min(pw - 10, Math.max(10, pw * p.x / 100));
    const yy = py + Math.min(ph - 16, Math.max(10, ph * p.y / 100));
    const person = portraitFor(p);
    const color = p.role === 'keeper' ? [252, 188, 85] : [188, 242, 104];
    drawPdfPortrait(doc, person, x - 6, yy - 6, 12, color);
    const mark = badge(p);
    if (mark) {
      doc.setFillColor(...navy); doc.circle(x + 6, yy - 5, 3.2, 'F');
      doc.setFont('Squad', 'bold'); doc.setFontSize(7); doc.setTextColor(255,255,255);
      doc.text(mark,x+6,yy-4.1,{align:'center'});
    }
    const name = clean(p.name); 
    const short = name.length > 16 ? `${name.slice(0, 15)}.` : name;
    doc.setFont('Squad','bold'); doc.setFontSize(8); doc.setTextColor(...(hall?navy:[255,255,255]));
    doc.text(short, x, yy + 9.5, { align: 'center' });
    doc.setFontSize(7); doc.text(p.position || 'F', x, yy + 13, {align:'center'});
  });
  text(`Aufstellung: ${players.length}/${game.fieldPlayers + 1} | Ersatzbank: ${game.lineup.filter(p => p.role === 'bench').length}/${game.benchSize}`, 14, py + ph + 9, 10);
  text('C = Kapitänin | V1 / V2 = Vizekapitäninnen. Vollständiger Kader auf der Folgeseite.', 14, py + ph + 16, 8);
  doc.addPage(); text('Kader und Ersatzbank', 14, 20, 18, navy, 'bold');
  const sorted = [...game.lineup].sort((a,b) => ['keeper','field','bench'].indexOf(a.role) - ['keeper','field','bench'].indexOf(b.role));
  autoTable(doc, { rowPageBreak: 'avoid', startY: 29, margin: { top: 20, left: 14, right: 14, bottom: 24 }, theme: 'grid',
    head: [['Foto', 'Spielerin', 'Bereich', 'Position', 'Funktion']],
    body: sorted.map(p => ['', clean(p.name) + (p.guest ? ' (Gast)' : ''), {keeper:'Tor',field:'Feld',bench:'Ersatzbank'}[p.role], POSITIONS[p.position] || 'Offen', badge(p)]),
    styles: { font: 'Squad', fontSize: 10, cellPadding: 2, overflow: 'linebreak', valign: 'middle' },
    bodyStyles: {minCellHeight:14}, headStyles: { fillColor: navy },
    columnStyles: {0:{cellWidth:18},1:{cellWidth:58},2:{cellWidth:28},3:{cellWidth:51},4:{cellWidth:27}},
    didDrawCell: portraitTableHook(doc,sorted.map(portraitFor),11)
  });
  const pages = doc.getNumberOfPages();
  const footer = `${stamp.toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })} | ${clean(generatedBy)}`;
  for (let page = 1; page <= pages; page++) { doc.setPage(page); doc.setFont('Squad', 'normal'); doc.setFontSize(7); doc.setTextColor(...navy); doc.text(doc.splitTextToSize(footer, 163), 14, 282); text(`${page}/${pages}`, 184, 286, 8); }
  return doc;
}

