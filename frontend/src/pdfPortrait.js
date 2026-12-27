// Portraits come exclusively from the authenticated roster. No requests or resampling.
export function drawPdfPortrait(doc, player, x, y, size, border = [170, 192, 212]) {
  const photo = player?.photo;
  let embedded = false;
  doc.saveGraphicsState();
  try {
    if (typeof photo === 'string' && /^data:image\/(jpeg|png);base64,/i.test(photo)) {
      const props = doc.getImageProperties(photo);
      if (props.width > 0 && props.height > 0) {
        const scale = size / Math.max(props.width, props.height);
        const w = props.width * scale, h = props.height * scale;
        doc.setFillColor(232, 240, 248);
        doc.circle(x + size / 2, y + size / 2, size / 2, 'F');
        doc.saveGraphicsState();
        try {
          doc.circle(x + size / 2, y + size / 2, size / 2, null);
          doc.clip();
          doc.discardPath();
          doc.addImage(photo, props.fileType, x + (size-w)/2, y + (size-h)/2, w, h);
          embedded = true;
        } finally { doc.restoreGraphicsState(); }
      }
    }
  } catch {
    // A missing or unreadable image must never prevent an export.
  } finally { doc.restoreGraphicsState(); }
  doc.saveGraphicsState();
  try {
    if (!embedded) {
      doc.setFillColor(232, 240, 248);
      doc.circle(x + size/2, y + size/2, size/2, 'F');
      const initials = String(player?.name || '').trim().split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase() || '?';
      doc.setFont('helvetica', 'bold'); doc.setFontSize(size * .68);
      doc.setTextColor(25, 55, 87);
      doc.text(initials, x + size / 2, y + size * .6, {align:'center'});
    }
    doc.setDrawColor(...border); doc.setLineWidth(.3);
    doc.circle(x + size/2, y + size/2, size/2, 'S');
  } finally { doc.restoreGraphicsState(); }
  return embedded;
}

export function portraitTableHook(doc, people, size=11) {
  return ({section, column, row, cell}) => {
    if (section !== 'body' || column.index !== 0) return;
    drawPdfPortrait(doc, people[row.index], cell.x + (cell.width-size)/2, cell.y + (cell.height-size)/2, size);
  };
}
