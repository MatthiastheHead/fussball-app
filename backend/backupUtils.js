const { createHash } = require('crypto');
const { validateReceipt, MAX_TOTAL } = require('./receiptUtils');
const { hasRosterAccess } = require('./securityUtils');
const FORMAT = 'fussball-app-backup';
const KEYS = ['players', 'trainings', 'checklists', 'settings', 'teamCash', 'tasks', 'receipts', 'squads'];
const LIMIT = 64 * 1024 * 1024;
const labels = { squads: 'Spielkader und Positionen', players: 'Spielerinnen und Trainer', trainings: 'Trainings', checklists: 'Checklisten', settings: 'Einstellungen', teamCash: 'Mannschaftskasse einschließlich Belegen', tasks: 'To-dos', receipts: 'Kassenbelege' };
const fail = message => { throw Object.assign(new Error(message), { status: 400 }); };
const canonical = value => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
};
const digest = value => createHash('sha256').update(JSON.stringify(canonical(JSON.parse(JSON.stringify(value))))).digest('hex');
const snapshotHash = data => digest(Object.fromEntries(Object.entries(data).map(([key, rows]) => [key, [...rows].sort((a, b) => String(a._id).localeCompare(String(b._id)))])));

function scopeFor(auth, importing = false) {
  const allowed = key => auth.isAdmin || auth.permissions?.[key] !== false;
  return KEYS.filter(key => {
    if (key === 'players') return hasRosterAccess(auth) && (!importing || auth.isAdmin);
    if (key === 'settings') return !importing || auth.isAdmin;
    if (key === 'trainings') return allowed('training');
    if (key === 'checklists') return allowed('checklists');
    if (key === 'squads') return allowed('squads') && (!importing || auth.isAdmin);
    if (key === 'tasks') return allowed('tasks');
    return allowed('teamCash') && (!importing || auth.isAdmin || auth.cashPermissions?.canDelete === true);
  });
}

function makeBackup(raw, auth, version) {
  const data = JSON.parse(JSON.stringify(raw));
  if (!auth.cashPermissions?.canViewDeleted && data.teamCash) {
    for (const cash of data.teamCash) cash.transactions = (cash.transactions || []).filter(t => !t.deletedAt);
  }
  if (data.receipts && !auth.fullRestore) {
    const visible = new Set((data.teamCash || []).flatMap(cash => cash.transactions || []).map(row => String(row._id)));
    data.receipts = data.receipts.filter(row => visible.has(row.transactionId));
  }
  const backup = {
    format: FORMAT, schemaVersion: 1, appVersion: version,
    exportedAt: new Date().toISOString(), exportedBy: auth.username,
    includesDeletedCash: !!auth.cashPermissions?.canViewDeleted,
    data, checksum: digest(data),
  };
  if (Buffer.byteLength(JSON.stringify(backup, null, 2)) > LIMIT) fail('Die Sicherung ist größer als 64 MB. Bitte weniger Bereiche auswählen.');
  return backup;
}

function validateBackup(backup, selected, auth, models) {
  if (!backup || backup.format !== FORMAT || backup.schemaVersion !== 1) fail('Keine unterstützte Fußball-App-Sicherung (Formatversion 1).');
  if (Buffer.byteLength(JSON.stringify(backup)) > LIMIT) fail('Die Sicherungsdatei darf höchstens 64 MB groß sein.');
  if (!backup.data || typeof backup.data !== 'object' || Array.isArray(backup.data)) fail('Die Sicherung enthält keine gültigen Daten.');
  if (Object.keys(backup.data).some(key => !KEYS.includes(key))) fail('Die Sicherung enthält unbekannte Bereiche.');
  if (backup.checksum !== digest(backup.data)) fail('Die Prüfsumme stimmt nicht. Die Sicherung ist beschädigt oder wurde verändert.');
  if (!Array.isArray(selected) || !selected.length || new Set(selected).size !== selected.length) fail('Bitte Bereiche für den Import auswählen.');
  const permitted = scopeFor(auth, true);
  if (selected.includes('receipts') && !selected.includes('teamCash')) fail('Belege müssen zusammen mit der Kasse importiert werden.');
  let receiptBytes = 0;
  const data = {};
  const inspect = value => {
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      if (key.startsWith('$') || ['__proto__', 'prototype', 'constructor'].includes(key)) fail('Die Sicherung enthält unzulässige Datenfelder.');
      inspect(item);
    }
  };
  for (const key of selected) {
    if (!KEYS.includes(key) || !permitted.includes(key)) throw Object.assign(new Error('Für einen ausgewählten Bereich fehlt dir die Importberechtigung.'), { status: 403 });
    const rows = backup.data[key];
    if (!Array.isArray(rows) || rows.length > 20000) fail(`Ungültige Daten in ${labels[key]}.`);
    if (['settings', 'teamCash', 'squads'].includes(key) && rows.length > 1) fail('Einstellungen und Kasse dürfen jeweils nur einen Datensatz enthalten.');
    const ids = new Set();
    const unique = new Set();
    data[key] = rows.map(row => {
      if (!row || Array.isArray(row) || typeof row !== 'object') fail(`Ungültiger Datensatz in ${labels[key]}.`);
      inspect(row);
      if (key === 'receipts') {
        const checked = validateReceipt(row);
        receiptBytes += checked.size;
        if (receiptBytes > MAX_TOTAL || checked.size !== row.size || checked.sha256 !== row.sha256) fail('Ungültige Beleggröße oder Prüfsumme.');
        const transaction = (backup.data.teamCash || []).flatMap(cash => cash.transactions || []).find(t => String(t._id) === row.transactionId);
        if ((!transaction && !auth.fullRestore) || (transaction?.deletedAt && !auth.cashPermissions?.canViewDeleted)) fail('Beleg gehört nicht zu einer erlaubten Buchung.');
      }
      if (!/^[a-f\d]{24}$/i.test(row._id || '') || ids.has(String(row._id))) fail(`Fehlende oder doppelte Datensatz-ID in ${labels[key]}.`);
      ids.add(String(row._id));
      const field = key === 'players' ? 'name' : key === 'trainings' ? 'date' : null;
      if (field) {
        const value = String(row[field] || '').trim();
        if (!value || unique.has(value)) fail(`Leere oder doppelte ${field === 'name' ? 'Namen' : 'Trainingsdaten'}.`);
        unique.add(value);
      }
      const maps = key === 'trainings' ? ['participants', 'ratings', 'trainerStatus', 'playerNotes', 'inactiveReasons'] : key === 'checklists' ? ['items', 'remarks'] : [];
      for (const map of maps) if (row[map] !== undefined && (!row[map] || typeof row[map] !== 'object' || Array.isArray(row[map]))) fail(`Ungültige Zuordnung in ${labels[key]}.`);
      if (key === 'trainings') {
        const match = String(row.date).match(/(\d{2})\.(\d{2})\.(\d{4})$/);
        const iso = match && `${match[3]}-${match[2]}-${match[1]}`;
        const date = new Date(`${iso}T00:00:00Z`);
        if (!iso || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) fail('Ungültiges Trainingsdatum.');
        if (Object.values(row.ratings || {}).some(value => !Number.isInteger(value) || value < 0 || value > 3)) fail('Ungültige Trainingsbewertung.');
      }
      if (key === 'squads') {
        const utils = require('./squadUtils');
        if (row.key !== 'squads') fail('Ungültiger Spielkader-Schlüssel.');
        if (row.fussballTeamUrl !== undefined) require('./fussballSource').teamUrl(row.fussballTeamUrl);
        utils.settings(row);
        utils.captains(row, [row.captainId, ...(row.viceCaptainIds || [])].filter(Boolean));
        if (!Array.isArray(row.profiles) || !Array.isArray(row.games)) fail('Ungültige Spielkader-Daten.');
        const playerIds = new Set(), guestNames = new Set();
        const profileIds = new Set();
        for (const p of row.profiles || []) { utils.profile(p);
          if (p.playerId) {
            if (!/^[a-f\d]{24}$/i.test(p.playerId) || playerIds.has(p.playerId)) fail('Ungültige oder doppelte Spielerinnen-Zuordnung.');
            playerIds.add(p.playerId);
          } else {
            const name = p.name.trim().toLocaleLowerCase('de');
            if (guestNames.has(name)) fail('Doppelte Spielerin.');
            guestNames.add(name);
          } if (!/^[a-f\d]{24}$/i.test(p._id || '') || profileIds.has(p._id)) fail('Ungültige Profil-ID.'); profileIds.add(p._id); }
        const gameIds = new Set();
        for (const g of row.games || []) {
          if (!/^[a-f\d]{24}$/i.test(g._id || '') || gameIds.has(g._id)) fail('Ungültige Spiel-ID.'); gameIds.add(g._id);
          utils.game(g, [...(g.lineup || []).map(t => ({ id: t.personId, name: t.name, guest: t.guest })), ...(g.availableIds || []).filter(id => !g.lineup.some(t => t.personId === id)).map(id => ({ id, name: 'Archiv', guest: id.startsWith('g:') }))]);
        }
        const hallIds = new Set();
        for (const e of row.hallEvents || []) {
          if (!/^[a-f\d]{24}$/i.test(e._id || '') || hallIds.has(e._id)) fail('Ungültige Hallenturnier-ID.');
          hallIds.add(e._id);
          const people = [...new Map((e.teams || []).flatMap(t => t.lineup || []).map(p => [p.personId, {id:p.personId, name:p.name, guest:p.guest}])).values()];
          require('./hallUtils').hallEvent(e, people);
        }
      }
      if (key === 'settings' && row.key !== 'app') fail('Ungültiger Einstellungsschlüssel.');
      if (key === 'teamCash') {
        if (row.key !== 'team-cash' || !Number.isSafeInteger(row.openingBalanceCents) || row.openingBalanceCents < 0 || row.openingBalanceCents > 100_000_000) fail('Ungültiger Kassenstartbestand.');
        if (!Array.isArray(row.transactions)) fail('Ungültige Kassenbuchungen.');
        const transactionIds = new Set();
        for (const t of row.transactions) {
          if (!t || !/^[a-f\d]{24}$/i.test(t._id || '') || transactionIds.has(t._id)) fail('Fehlende oder doppelte Buchungs-ID.');
          transactionIds.add(t._id);
          if (t.deletedAt && !auth.cashPermissions?.canViewDeleted) throw Object.assign(new Error('Diese Kasse enthält gelöschte Buchungen. Dafür fehlt dir die Berechtigung.'), { status: 403 });
          const date = new Date(`${t.date}T00:00:00Z`);
          if (!Number.isSafeInteger(t.amountCents) || t.amountCents < 1 || t.amountCents > 100_000_000 || !/^\d{4}-\d{2}-\d{2}$/.test(t.date) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== t.date) fail('Ungültiges Datum oder Betrag einer Kassenbuchung.');
        }
      }
      try {
        const doc = new models[key](row, undefined, { strict: 'throw' });
        const error = doc.validateSync();
        if (error) fail(`Ungültiger Datensatz in ${labels[key]}.`);
        return doc.toObject();
      } catch { fail(`Ungültiger Datensatz in ${labels[key]}.`); }
    });
  }
  return data;
}

function prepareCashImport(imported, current, auth) {
  const previous = current?.[0];
  const next = imported?.[0];
  if (!auth.isAdmin && (next?.openingBalanceCents || 0) !== (previous?.openingBalanceCents || 0)) {
    throw Object.assign(new Error('Nur allgemeine Admins dürfen einen abweichenden Kassenstartbestand importieren.'), { status: 403 });
  }
  const deleted = (previous?.transactions || []).filter(t => t.deletedAt);
  if (!next && !deleted.length) return [];
  const cash = next || { ...previous, transactions: [], openingBalanceCents: 0 };
  const preservedIds = new Set(deleted.map(t => String(t._id)));
  return [{ ...cash, transactions: [...(cash.transactions || []).filter(t => !preservedIds.has(String(t._id))), ...deleted] }];
}

module.exports = { FORMAT, KEYS, LIMIT, labels, digest, snapshotHash, scopeFor, makeBackup, validateBackup, prepareCashImport };

