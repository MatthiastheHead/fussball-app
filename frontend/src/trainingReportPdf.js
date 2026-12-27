import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { RATING_VALUES } from './trainingUtils.js';
import { drawPdfPortrait, portraitTableHook } from './pdfPortrait.js';
const formatInputDate = value => String(value || '').replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3.$2.$1');
const lookup = players => { const map = new Map(players.map(p => [p.name,p])); return name => map.get(name) || {name}; };
const drawPdfStar = (doc, centerX, centerY, radius, filled) => {
  const points = Array.from({ length: 10 }, (_, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    const pointRadius = index % 2 === 0 ? radius : radius * 0.44;
    return {
      x: centerX + Math.cos(angle) * pointRadius,
      y: centerY + Math.sin(angle) * pointRadius,
    };
  });
  const segments = points.slice(1).map((point, index) => [
    point.x - points[index].x,
    point.y - points[index].y,
  ]);
  segments.push([
    points[0].x - points[points.length - 1].x,
    points[0].y - points[points.length - 1].y,
  ]);
  doc.setDrawColor(199, 151, 24);
  doc.setFillColor(...(filled ? [255, 207, 51] : [218, 226, 238]));
  doc.lines(segments, points[0].x, points[0].y, [1, 1], 'FD', true);
};

export function createTrainingReportPdf(reportData,{players=[],version='12.7.2',currentYear=new Date().getFullYear()}={}) {
    const playerForName=lookup(players);
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(18);
    doc.text('Auswertung', 14, 18);
    doc.setFontSize(11);
    doc.text(
      `Saison ${reportData.season} | Zeitraum: ${formatInputDate(reportData.fromDate)} bis ${formatInputDate(reportData.toDate)} | ${reportData.totalTrainings} Trainings`,
      14,
      27
    );
    doc.text(`SquadHQ Version ${version}`, 230, 18);
    const tableColumn = [
      'Foto',
      'Spielerin',
      'Hinweis',
      'Notiz',
      'Teilnahme',
      'Dabei',
      'Abgemeldet',
      'Nicht abgemeldet',
      'Inaktiv',
      'Ø Sterne',
      'Punkte',
    ];
    const tableRows = reportData.data.map((r) => [
      '',
      r.name,
      r.memberSince,
      r.note,
      r.percent + ' %',
      r.attendCount,
      r.excusedCount,
      r.unexcusedCount,
      r.inactiveCount,
      r.averageRating === '–' ? '–' : `${r.averageRating} / 3`,
      r.pointsTotal,
    ]);
    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 34,
      theme: 'grid',
      headStyles: { fillColor: [15, 34, 49], textColor: 255 },
      bodyStyles: { fillColor: [255, 255, 255], textColor: [15, 34, 49], minCellHeight: 14 },
      alternateRowStyles: { fillColor: [239, 244, 249] },
      styles: { fontSize: 8, cellPadding: 1.5, valign:'middle', overflow:'linebreak' },
      rowPageBreak: 'avoid', margin: {left:14,right:14,top:15,bottom:15},
      columnStyles: {0:{cellWidth:15},1:{cellWidth:39},2:{cellWidth:23},3:{cellWidth:53},4:{cellWidth:21},5:{cellWidth:15},6:{cellWidth:21},7:{cellWidth:28},8:{cellWidth:15},9:{cellWidth:19},10:{cellWidth:20}},
      didDrawCell: portraitTableHook(doc,reportData.data.map(r => playerForName(r.name)),11),
    });
    for (let page=1; page<=doc.getNumberOfPages(); page++) {
      doc.setPage(page);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(80);
      doc.text(`SquadHQ ${version} | Seite ${page} von ${doc.getNumberOfPages()}`, 14, doc.internal.pageSize.height - 6);
    }
    return doc;
}

export function createChildReportPdf(reportData,{players=[],version='12.7.2',currentYear=new Date().getFullYear()}={}) {
    const playerForName=lookup(players);
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 12;
    const gap = 8;
    const cardWidth = (pageWidth - margin * 2 - gap) / 2;
    const cardHeight = 70;
    const cardsPerPage = 4;

    const drawHeader = () => {
      doc.setFillColor(24, 108, 190);
      doc.rect(0, 0, pageWidth, 29, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text('Auswertung', margin, 13);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(
        `Saison ${reportData.season} | ${formatInputDate(reportData.fromDate)} bis ${formatInputDate(reportData.toDate)} | ${reportData.totalTrainings} Trainings`,
        margin,
        22
      );
    };

    if (reportData.data.length === 0) {
      drawHeader();
      doc.setTextColor(45, 62, 82);
      doc.setFontSize(14);
      doc.text('Für diesen Zeitraum sind keine Spielerinnen auswertbar.', margin, 48);
    }

    reportData.data.forEach((row, index) => {
      if (index % cardsPerPage === 0) {
        if (index > 0) doc.addPage();
        drawHeader();
      }

      const pageIndex = index % cardsPerPage;
      const column = pageIndex % 2;
      const line = Math.floor(pageIndex / 2);
      const x = margin + column * (cardWidth + gap);
      const y = 35 + line * (cardHeight + gap);
      const innerX = x + 8;

      doc.setDrawColor(154, 193, 226);
      doc.setFillColor(241, 248, 255);
      doc.roundedRect(x, y, cardWidth, cardHeight, 4, 4, 'FD');

      doc.setTextColor(25, 76, 126);
      doc.setFont('helvetica', 'bold');
      drawPdfPortrait(doc,playerForName(row.name),innerX,y+4,15);
      doc.setTextColor(25, 76, 126);doc.setFont('helvetica','bold');doc.setFontSize(12);
      const nameLines = doc.splitTextToSize(String(row.name || ''), cardWidth - 37).slice(0,2);
      doc.text(nameLines, innerX + 19, y + 10);

      if (row.memberSince) {
        doc.setTextColor(78, 103, 129);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        const hint = doc.splitTextToSize(`Hinweis: ${row.memberSince}`, cardWidth - 37)[0];
        doc.text(hint, innerX + 19, y + 19);
      }

      const attendanceY = y + 24;
      const barWidth = cardWidth - 50;
      doc.setTextColor(44, 66, 89);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('Teilnahme', innerX, attendanceY);
      doc.text(`${row.percent}%`, x + cardWidth - 8, attendanceY, { align: 'right' });
      doc.setFillColor(215, 226, 237);
      doc.roundedRect(innerX, attendanceY + 3, barWidth, 6, 3, 3, 'F');
      if (row.percent > 0) {
        const attendanceColor =
          row.percent >= 75 ? [52, 181, 108] : row.percent >= 50 ? [244, 178, 45] : [229, 100, 90];
        doc.setFillColor(...attendanceColor);
        doc.roundedRect(
          innerX,
          attendanceY + 3,
          Math.max(3, (barWidth * row.percent) / 100),
          6,
          3,
          3,
          'F'
        );
      }
      doc.setTextColor(75, 92, 109);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `${row.attendCount} von ${row.consideredCount} gewerteten Trainings dabei`,
        innerX,
        attendanceY + 14
      );

      const ratingY = y + 49;
      doc.setTextColor(44, 66, 89);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('Sterne', innerX, ratingY);
      const filledStars =
        row.averageRatingValue === null
          ? 0
          : Math.max(0, Math.min(3, Math.round(row.averageRatingValue)));
      RATING_VALUES.forEach((star) => {
        drawPdfStar(doc, innerX + 31 + (star - 1) * 11, ratingY - 1.3, 4.5, star <= filledStars);
      });
      doc.setTextColor(44, 66, 89);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(
        row.averageRatingValue === null ? 'Noch keine Bewertung' : `${row.averageRating} von 3`,
        x + cardWidth - 8,
        ratingY,
        { align: 'right' }
      );

      doc.setTextColor(83, 99, 116);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.text(
        `Abgemeldet: ${row.excusedCount}   Nicht abgemeldet: ${row.unexcusedCount}   Inaktiv: ${row.inactiveCount}`,
        innerX,
        y + 63
      );
    });

    const pageCount = doc.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      doc.setPage(page);
      doc.setTextColor(101, 116, 132);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(`SquadHQ ${version} | Seite ${page} von ${pageCount}`, margin, pageHeight - 5);
      doc.text(`© ${currentYear} Matthias Kopf`, pageWidth - margin, pageHeight - 5, {
        align: 'right',
      });
    }

    return doc;
}
