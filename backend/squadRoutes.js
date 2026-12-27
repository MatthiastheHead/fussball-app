const { hallEvent, validPhoto } = require('./hallUtils');
const { settings, profile, game, validDate, captains, rosterMetadataRows } = require('./squadUtils');
const { teamUrl, fetchGames, fetchOpponentAnalysis } = require('./fussballSource');
module.exports = function registerSquadRoutes({ app, Squad, Player, Training, requireAccess, requireAdmin }) {
  const access = requireAccess('squads');
  const wrap = fn => async (req, res) => { try { await fn(req, res); } catch (e) { res.status((e.name === 'VersionError' || e.code === 11000) ? 409 : e.status || 500).json({ error: (e.name === 'VersionError' || e.code === 11000) ? 'Der Spielkader wurde inzwischen geändert. Bitte neu laden.' : e.status ? e.message : 'Spielkader konnte nicht gespeichert oder geladen werden.' }); } };
  const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
  async function read() { return await Squad.findOne({ key: 'squads' }) || new Squad({ key: 'squads' }); }
  async function candidates(doc) {
    const players = await Player.find({ isTrainer: { $ne: true } }).lean();
    return [...players.map(p => {
      const info = doc.profiles.find(row => row.playerId === String(p._id));
      return { ...(info?.toObject() || {}), id: `p:${p._id}`, playerId: String(p._id), name: p.name, guest: info?.guest === true, inactive: p.inactive === true, photo: p.photo || '' };
    }), ...doc.profiles.filter(p => !p.playerId).map(p => ({ ...p.toObject(), id: `g:${p._id}`, guest: true, legacyGuest: true }))];
  }
  async function output(doc) {
    const homeVenue = String(doc.homeVenue || '').trim().toLowerCase();
    const games = doc.games.map(row => {
      const item = row.toObject ? row.toObject() : row;
      const location = String(item.location || '').trim().toLowerCase();
      const inferredHome = item.home === true || (!!homeVenue && !!location && (location === homeVenue || location.includes(homeVenue) || homeVenue.includes(location)));
      return { ...item, home: inferredHome };
    });
    return { version: doc.__v || 0, fussballTeamUrl: doc.fussballTeamUrl, homeVenue: doc.homeVenue || '', fieldPlayers: doc.fieldPlayers, benchSize: doc.benchSize, formation: doc.formation, captainId: doc.captainId, viceCaptainIds: doc.viceCaptainIds, candidates: await candidates(doc), games, hallEvents: doc.hallEvents || [] };
  }
  function checkVersion(req, doc) { if (req.body?.version !== (doc.__v || 0)) fail('Der Bereich wurde inzwischen geändert. Bitte neu laden.', 409); }
  function removePersonFromUpcomingGames(doc, personId) {
    const today = new Date().toISOString().slice(0, 10);
    for (const row of [...doc.games, ...(doc.hallEvents || []).filter(event => event.status !== 'history').flatMap(event => event.teams)]) {
      if (!row.date || row.date < today) continue;
      if (Array.isArray(row.availableIds)) row.availableIds = row.availableIds.filter(id => id !== personId);
      if (Array.isArray(row.lineup)) row.lineup = row.lineup.filter(item => item.personId !== personId);
      if (row.captainId === personId) row.captainId = '';
      if (Array.isArray(row.viceCaptainIds)) row.viceCaptainIds = row.viceCaptainIds.filter(id => id !== personId);
    }
  }
  app.get('/squads', access, wrap(async (_req, res) => { res.set('Cache-Control', 'no-store'); res.json(await output(await read())); }));
  app.get('/squads/admin', requireAdmin, wrap(async (_req, res) => res.json(await output(await read()))));
  app.put('/squads/source', requireAdmin, wrap(async (req, res) => {
    const doc = await read(); checkVersion(req, doc); doc.fussballTeamUrl = teamUrl(req.body.fussballTeamUrl); await doc.save(); res.json(await output(doc));
  }));
  app.get('/squads/fixtures', access, wrap(async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const doc = await read();
      const result = await fetchGames(doc.fussballTeamUrl);
      result.games = result.games.map(game => ({
        ...game,
        location: game.location || (game.home ? String(doc.homeVenue || '').trim() : ''),
      }));
      res.json(result);
    }
    catch (error) { fail(error.status ? error.message : 'Der Spielabruf ist gerade nicht möglich. Bitte später erneut versuchen.', 502); }
  }));
  app.get('/squads/opponent-analysis', access, wrap(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const opponentSource = teamUrl(String(req.query?.url || ''));
    if (!opponentSource) fail('Für diesen Gegner ist kein FUSSBALL.DE-Mannschaftslink verfügbar.');
    try {
      const doc = await read();
      const ownSource = teamUrl(doc.fussballTeamUrl);
      const [opponent, own] = await Promise.all([
        fetchOpponentAnalysis(opponentSource),
        fetchOpponentAnalysis(ownSource),
      ]);
      const opponentScore = opponent.form?.score;
      const ownScore = own.form?.score;
      let comparison = { difference: null, label: 'Für einen Formvergleich fehlen noch ausreichende Ergebnisse.' };
      if (Number.isFinite(opponentScore) && Number.isFinite(ownScore)) {
        const difference = opponentScore - ownScore;
        const label = difference >= 20 ? 'Gegner aktuell deutlich stärker in Form'
          : difference >= 8 ? 'Gegner aktuell etwas stärker in Form'
          : difference <= -20 ? 'Wir sind aktuell deutlich stärker in Form'
          : difference <= -8 ? 'Wir sind aktuell etwas stärker in Form'
          : 'Form aktuell nahezu ausgeglichen';
        comparison = { difference, label };
      }
      res.json({ opponent, own, comparison });
    }
    catch (error) { fail(error.status ? error.message : 'Die Spielanalyse ist gerade nicht möglich. Bitte später erneut versuchen.', 502); }
  }));
  app.put('/squads/settings', requireAdmin, wrap(async (req, res) => {
    const doc = await read(); checkVersion(req, doc); Object.assign(doc, settings(req.body), captains(req.body, (await candidates(doc)).filter(p => !p.inactive).map(p => p.id))); await doc.save(); res.json(await output(doc));
  }));
  app.post('/squads/profiles', requireAdmin, wrap(async (req, res) => {
    const doc = await read(); checkVersion(req, doc);
    let playerId = String(req.body.playerId || '');
    if (playerId && !/^[a-f\d]{24}$/i.test(playerId)) fail('Ungültige Spielerin.');
    let player = playerId ? await Player.findOne({ _id: playerId, isTrainer: { $ne: true } }) : null;
    if (playerId && !player) fail('Spielerin nicht gefunden.');
    const fields = profile(req.body);
    if (!playerId) {
      const duplicate = await Player.findOne({ name: fields.name, isTrainer: { $ne: true } });
      if (duplicate) fail('Eine Spielerin mit diesem Namen besteht bereits.');
      player = await Player.create({ name: fields.name, inactive: fields.inactive === true });
      playerId = String(player._id);
    }
    let row = doc.profiles.find(p => p.playerId === playerId);
    const guest = row?.guest === true || !req.body.playerId;
    if (guest) {
      player.name = fields.name;
      player.inactive = fields.inactive === true;
      await player.save();
    }
    if (row) Object.assign(row, fields, { guest }); else doc.profiles.push({ ...fields, playerId, guest });
    await doc.save(); res.json(await output(doc));
  }));
  // Private roster metadata, linked by stable ID; does not rename players or rewrite history.
  app.post('/squads/roster-metadata', requireAdmin, wrap(async (req, res) => {
    const doc = await read(); checkVersion(req, doc);
    const changes = rosterMetadataRows(req.body.rows, await candidates(doc));
    for (const { candidate, fields } of changes) {
      const row = candidate.playerId
        ? doc.profiles.find(p => p.playerId === candidate.playerId)
        : doc.profiles.find(p => !p.playerId && `g:${p._id}` === candidate.id);
      if (row) Object.assign(row, fields);
      else doc.profiles.push({ playerId: candidate.playerId, name: candidate.name, guest: candidate.guest, ...fields });
    }
    await doc.save(); res.json(await output(doc));
  }));
  app.delete('/squads/people/:personId', requireAdmin, wrap(async (req, res) => {
    const personId = String(req.params.personId || '');
    if (!/^[pg]:[a-f\d]{24}$/i.test(personId)) fail('Ungültiges Kader-Mitglied.');
    const doc = await read();
    if (personId.startsWith('p:')) {
      const playerId = personId.slice(2);
      const player = await Player.findById(playerId);
      if (!player) fail('Kader-Mitglied nicht gefunden.', 404);
      doc.profiles = doc.profiles.filter(p => p.playerId !== playerId);
      if (doc.captainId === personId) doc.captainId = '';
      doc.viceCaptainIds = (doc.viceCaptainIds || []).filter(id => id !== personId);
      removePersonFromUpcomingGames(doc, personId);
      await doc.save();
      await Player.deleteOne({ _id: playerId });
      return res.json(await output(doc));
    }
    const profileId = personId.slice(2);
    const legacy = doc.profiles.find(p => !p.playerId && String(p._id) === profileId);
    if (!legacy) fail('Gastspielerin nicht gefunden.', 404);
    doc.profiles = doc.profiles.filter(p => String(p._id) !== profileId);
    if (doc.captainId === personId) doc.captainId = '';
    doc.viceCaptainIds = (doc.viceCaptainIds || []).filter(id => id !== personId);
    removePersonFromUpcomingGames(doc, personId);
    await doc.save();
    res.json(await output(doc));
  }));
  app.delete('/squads/guests/:playerId', requireAdmin, wrap(async (req, res) => {
    const playerId = String(req.params.playerId || '');
    if (!/^[a-f\d]{24}$/i.test(playerId)) fail('Ungültige Gastspielerin.');
    const doc = await read();
    const row = doc.profiles.find(p => p.playerId === playerId && p.guest === true);
    if (!row) fail('Gastspielerin nicht gefunden.', 404);
    const personId = `p:${playerId}`;
    doc.profiles = doc.profiles.filter(p => p.playerId !== playerId);
    if (doc.captainId === personId) doc.captainId = '';
    doc.viceCaptainIds = (doc.viceCaptainIds || []).filter(id => id !== personId);
    removePersonFromUpcomingGames(doc, personId);
    await doc.save();
    await Player.deleteOne({ _id: playerId, isTrainer: { $ne: true } });
    res.json(await output(doc));
  }));
  app.post('/squads/hall', access, wrap(async (req, res) => {
    const doc = await read(); checkVersion(req, doc);
    const row = req.body.id ? doc.hallEvents.id(req.body.id) : null;
    if (req.body.id && !row) fail('Hallenturnier nicht gefunden.', 404);
    const fields = hallEvent(req.body, await candidates(doc));
    if (doc.hallEvents.some(e => e.date === fields.date && e.title.toLocaleLowerCase('de-DE') === fields.title.toLocaleLowerCase('de-DE') && String(e._id) !== String(row?._id))) fail('Dieses Hallenturnier wurde bereits angelegt.', 409);
    const now = new Date();
    if (row) Object.assign(row, fields, { updatedBy: req.auth.username, updatedAt: now });
    else doc.hallEvents.push({ ...fields, createdBy: req.auth.username, createdAt: now, updatedBy: req.auth.username, updatedAt: now });
    await doc.save(); res.json(await output(doc));
  }));
  app.post('/squads/hall/:id/delete', access, wrap(async (req, res) => {
    const doc = await read(); checkVersion(req, doc);
    const row = doc.hallEvents.id(req.params.id);
    if (!row) fail('Hallenturnier nicht gefunden.', 404);
    row.deleteOne(); await doc.save(); res.json(await output(doc));
  }));
  app.post('/squads/photos', requireAdmin, wrap(async (req, res) => {
    const photos = req.body?.photos;
    if (!Array.isArray(photos) || !photos.length || photos.length > 100 || new Set(photos.map(p => p.playerId)).size !== photos.length || photos.some(p => !/^[a-f\d]{24}$/i.test(p.playerId || '') || typeof p.photo !== 'string' || !validPhoto(p.photo))) fail('Ungültige Fotodaten. Bitte JPG oder PNG in kleiner Auflösung verwenden.');
    const ids = photos.map(p => p.playerId);
    const players = await Player.find({ _id: { $in: ids }, isTrainer: { $ne: true } }).lean();
    if (players.length !== ids.length) fail('Eine oder mehrere Spielerinnen sind nicht im Kader.');
    await Player.bulkWrite(photos.map(p => ({updateOne:{filter:{_id:p.playerId,isTrainer:{$ne:true}},update:{$set:{photo:p.photo}}}})));
    res.json(await output(await read()));
  }));
  app.post('/squads/games/:id/delete', access, wrap(async (req, res) => {
    const doc = await read(); checkVersion(req, doc);
    const row = doc.games.id(req.params.id);
    if (!row) fail('Spiel nicht gefunden.', 404);
    row.deleteOne();
    await doc.save();
    res.json(await output(doc));
  }));

  app.post('/squads/games', access, wrap(async (req, res) => {
    const doc = await read(); checkVersion(req, doc);
    const row = req.body.id ? doc.games.id(req.body.id) : null;
    if (req.body.id && !row) fail('Spiel nicht gefunden.', 404);
    const fields = game(req.body, await candidates(doc)); const now = new Date();
    if (fields.fussballGameId && doc.games.some(g => g.fussballGameId === fields.fussballGameId && g.fussballTeamId === fields.fussballTeamId && String(g._id) !== String(row?._id))) fail('Dieses FUSSBALL.DE-Spiel ist bereits angelegt.', 409);
    if (row) Object.assign(row, fields, { updatedBy: req.auth.username, updatedAt: now });
    else doc.games.push({ ...fields, createdBy: req.auth.username, createdAt: now, updatedBy: req.auth.username, updatedAt: now });
    await doc.save(); res.json(await output(doc));
  }));
  app.get('/squads/statistics', access, wrap(async (req, res) => {
    const { from, to } = req.query;
    if (!validDate(from) || !validDate(to) || from > to) fail('Ungültiger Auswertungszeitraum.');
    const doc = await read(), people = await candidates(doc), trainings = await Training.find({}).lean();
    const rows = trainings.filter(t => { const m = t.date?.match(/(\d{2})\.(\d{2})\.(\d{4})$/); const date = m ? `${m[3]}-${m[2]}-${m[1]}` : ''; return date && date >= from && date <= to; });
    const stats = people.map(p => {
      let total = 0, attended = 0, rated = 0, stars = 0;
      for (const t of rows) {
        const name = p.name;
        if (![t.participants, t.ratings, t.inactiveReasons].some(map => Object.hasOwn(map || {}, name)) || String(t.inactiveReasons?.[name] || '').trim()) continue;
        total++;
        if (t.participants?.[name] === '✅') { attended++; const rating = t.ratings?.[name]; if (Number.isInteger(rating) && rating >= 0 && rating <= 3) { stars += rating; rated++; } }
      }
      return { id: p.id, total, attended, rated, average: rated ? stars / rated : null, attendance: total ? attended / total : null };
    });
    res.json(stats);
  }));
};

