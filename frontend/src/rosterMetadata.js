const isoDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
export function parseRosterMetadata(text, candidates) {
  const rows = [], seen = new Set();
  for (const line of String(text).split(/\r?\n/).filter(s=>s.trim())) {
    const cols = line.split(';').map(s=>s.trim());
    if (cols[0].toLowerCase() === 'kurzname') continue;
    if (cols.length < 3 || cols.length > 4) throw Error('Format: Kurzname;Vollständiger Name;Rückennummer;Geburtsdatum (JJJJ-MM-TT, optional)');
    const [alias,fullName,number,birthDate=''] = cols;
    const matches = candidates.filter(p => p.name.trim().toLocaleLowerCase('de-DE') === alias.toLocaleLowerCase('de-DE'));
    if (matches.length !== 1 || seen.has(matches[0].id)) throw Error('Unbekannter oder doppelter Kurzname: ' + alias);
    if (!fullName || fullName.length > 100 || (number && !/^\d{1,2}$/.test(number)) || (birthDate && !isoDate(birthDate))) throw Error('Bitte Stammdaten prüfen: '+alias);
    const candidate=matches[0]; seen.add(candidate.id);
    rows.push({id:candidate.id,fullName,...(number?{number}:{}),...(birthDate?{birthDate}:{})});
  }
  if (!rows.length) throw Error('Keine Stammdaten gefunden.');
  return rows;
}
