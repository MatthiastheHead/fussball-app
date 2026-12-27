const { game, validDate } = require('./squadUtils');
const fail = message => { throw Object.assign(new Error(message), { status: 400 }); };
function validPhoto(value) {
  if (value === '') return true;
  if (typeof value !== 'string' || value.length > 180000) return false;
  const m = value.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!m || m[2].length % 4) return false;
  const b = Buffer.from(m[2], 'base64');
  return m[1] === 'jpeg' ? b.length > 4 && b[0] === 255 && b[1] === 216 && b.at(-2) === 255 && b.at(-1) === 217 : b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
}
function hallEvent(input, candidates) {
  const title = String(input.title || '').trim(), location = String(input.location || '').trim();
  if (!title || title.length > 100 || location.length > 200 || !validDate(input.date) || !(input.status === 'history' && !input.time) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time || '')) fail('Bitte Turniername, Termin und Uhrzeit prüfen.');
  if (!['proposal','confirmed','history'].includes(input.status)) fail('Ungültiger Turnierstatus.');
  if (input.status === 'history' && input.date > new Date().toISOString().slice(0,10)) fail('Ein zukünftiges Turnier kann nicht als Historie gespeichert werden.');
  if (!Array.isArray(input.teams) || input.teams.length < 1 || input.teams.length > 2) fail('Ein oder zwei Teams auswählen.');
  const seen = new Set();
  const teams = input.teams.map(t => {
    // Historical snapshots may contain previously active players; never invent their identities.
    if (!Array.isArray(t?.lineup)) fail('Ungültige Aufstellung.');
    const lineupIds = t.lineup.map(p => p?.personId);
    const eligible = input.status === 'history' ? candidates.map(p => ({...p, inactive:false})) : candidates;
    const result = game({...t, opponent:title, location, date:input.date, time:input.time || '00:00', from:t.from || input.date, to:t.to || input.date, availableIds:lineupIds, fussballGameId:'',fussballTeamId:'',opponentTeamUrl:''}, eligible);
    if (result.fieldPlayers !== 4 && result.fieldPlayers !== 5) fail('Halle: 4+1 oder 5+1 auswählen.');
    if (input.status === 'confirmed' && (result.lineup.filter(p=>p.role==='keeper').length !== 1 || result.lineup.filter(p=>p.role==='field').length !== result.fieldPlayers)) fail('Vor der Bestätigung müssen Tor und Feld vollständig besetzt sein.');
    if (result.benchSize > 5) fail('Höchstens fünf Wechselplätze pro Hallenteam.');
    for (const id of lineupIds) { if (seen.has(id)) fail('Eine Spielerin darf nicht in beiden Teams stehen.'); seen.add(id); }
    return result;
  });
  return {title,location,date:input.date,time:input.time || '',status:input.status,teams};
}
module.exports = { hallEvent, validPhoto };
