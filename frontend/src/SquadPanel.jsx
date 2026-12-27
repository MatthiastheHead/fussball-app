import React, { useEffect, useState } from 'react';
import {historyPositions} from './hallPlanner.js';
import HallSquadPanel from './HallSquadPanel.jsx';
import PlayerAvatar from './PlayerAvatar.jsx';
import SquadPitch from './SquadPitch.jsx';
import RosterPdfExport from './RosterPdfExport.jsx';
import SquadModuleBrand from './SquadModuleBrand.jsx';
import {navigateSafely,backDestination,scrollToTop} from './navigation.js';
import SquadConfigFields from './SquadConfigFields.jsx';
import SquadFixturePicker from './SquadFixturePicker.jsx';
import { POSITIONS, slots, suggest, transferPlayer, score, leadership, reconfigure } from './squadUtils.js';
const dateInput = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export default function SquadPanel({ request, onBack, username, onRosterChange, trainers=[], initialSelection, onPresentation }) {
  const [data, setData] = useState(null), [draft, setDraft] = useState(null), [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [stats, setStats] = useState([]), [selected, setSelected] = useState('');
  const [opponentAnalysis, setOpponentAnalysis] = useState(null), [analysisLoading, setAnalysisLoading] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [surface,setSurface]=useState('grass');
  async function call(path, body) {
    const res = await request(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
    const json = await res.json(); if (!res.ok) throw new Error(json.error || 'Spielkader konnte nicht geladen werden.'); return json;
  }
  async function run(fn) { if (busy) return; setBusy(true); setError(''); setNotice(''); try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(false); } }
  useEffect(() => { run(async () => {const result=await call('squads');setData(result);if(initialSelection?.surface==='hall'){setSurface('hall');}else if(initialSelection?.surface==='grass'){const game=result.games.find(g=>g._id===initialSelection.eventId);if(game)open(game);}}); }, []);
  useEffect(() => { const warn = e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);
  const leave = () => !dirty || window.confirm('Ungespeicherte Änderungen verwerfen?');
  function open(game, fixture) { if (!leave()) return; const now = new Date(), from = new Date(); from.setDate(from.getDate() - 56);
    if (!game && fixture?.date) { const end = fixture.date < dateInput(now) ? fixture.date : dateInput(now); from.setTime(new Date(`${end}T12:00:00`).getTime()); from.setDate(from.getDate() - 56); }
    setDraft(game ? { ...structuredClone(game), availableIds: game.availableIds || game.lineup.map(p => p.personId), viceCaptainIds: game.viceCaptainIds || [] } : { opponent: '', location: '', date: dateInput(now), time: '10:00', from: dateInput(from), to: fixture?.date && fixture.date < dateInput(now) ? fixture.date : dateInput(now), fieldPlayers: data.fieldPlayers, benchSize: data.benchSize, formation: data.formation, lineup: [], captainId: '', viceCaptainIds: [], availableIds: [], ...(fixture || {}) });
    setDetailsOpen(!game); setDirty(!game && !!fixture); setStats([]); setSelected(''); setOpponentAnalysis(null); setError(''); setNotice(!game && fixture ? (fixture.location ? 'Termin und Spielort als Entwurf übernommen. Bitte kurz prüfen und speichern.' : 'Termin als Entwurf übernommen. Spielort konnte nicht sicher gelesen werden, bitte ergänzen.') : '');
  }
  function leadersFor(lineup) {
    const captainId = draft.captainId || data.captainId;
    const deputies = [...new Set([...(draft.viceCaptainIds || []), data.captainId, ...(data.viceCaptainIds || [])])].filter(id => id && id !== captainId);
    return leadership(lineup, captainId, deputies);
  }
  function configure(values) {
    if (values.benchSize === '') { change(values); return; }
    const config = { ...draft, ...values };
    try {
      const repositioned = reconfigure(draft.lineup, config);
      const lineup = values.formation !== undefined || values.fieldPlayers !== undefined ? repositioned : draft.lineup;
      change({ ...values, lineup }); setError('');
    } catch (e) { setError(e.message); }
  }
  function availability(personId, present) {
    const lineup = present ? draft.lineup : draft.lineup.filter(p => p.personId !== personId);
    change({ availableIds: present ? [...draft.availableIds, personId] : draft.availableIds.filter(id => id !== personId), lineup, ...leadersFor(lineup) });
    if (!present && selected === personId) setSelected('');
  }
  function change(values) { setDraft(d => ({ ...d, ...values })); setDirty(true); }
  async function loadOpponentAnalysis() {
    if (!draft?.opponentTeamUrl || analysisLoading) return;
    setAnalysisLoading(true); setError('');
    try {
      const result = await call(`squads/opponent-analysis?url=${encodeURIComponent(draft.opponentTeamUrl)}`);
      setOpponentAnalysis(result);
    } catch (e) { setError(e.message); }
    finally { setAnalysisLoading(false); }
  }
  const count = role => draft.lineup.filter(p => p.role === role).length;
  function add(p, role) {
    const availableIds = draft.availableIds.includes(p.id) ? draft.availableIds : [...draft.availableIds, p.id];
    const limit = role === 'keeper' ? 1 : role === 'field' ? draft.fieldPlayers : draft.benchSize;
    if (count(role) >= limit) { setError('Für diesen Bereich sind alle Plätze belegt.'); return; }
    const spots = slots(draft.formation).filter(s => s.role === role);
    const spot = spots.find(s => !draft.lineup.some(p => p.role !== 'bench' && Math.hypot(p.x - s.x, p.y - s.y) < 10)) || spots[count(role)] || { x: 50, y: 50, position: p.mainPosition || '' };
    const lineup = [...draft.lineup, { ...spot, personId: p.id, name: p.name, guest: p.guest, role }];
    change({ availableIds, lineup, ...leadersFor(lineup) }); setError('');
  }
  function roleChange(row, role) {
    try { change({ lineup: transferPlayer(draft.lineup, row.personId, { role }, draft) }); setError(''); }
    catch (e) { setError(e.message); }
  }
  const closeDraft=()=>{setDraft(null);setDirty(false);setStats([]);setSelected('');setOpponentAnalysis(null);setError('');setNotice('');scrollToTop();};
  const goHome=()=>navigateSafely({busy,dirty},onBack);
  const goBack=()=>navigateSafely({busy,dirty},backDestination({section:'squads',hasDraft:!!draft})==='list'?closeDraft:onBack);
  if(surface==='hall'&&data)return <HallSquadPanel trainers={trainers} data={data} setData={setData} request={request} username={username} onRosterChange={onRosterChange} initialEventId={initialSelection?.surface==='hall'?initialSelection.eventId:null} onPresentation={onPresentation} onHome={onBack} onBack={()=>{setSurface('grass');scrollToTop();}}/>;
  return <div className="App squad-panel"><SquadModuleBrand onHome={goHome} onBack={goBack} disabled={busy} backLabel={draft?'Zurück zur Spielliste':'Zurück zum Startmenü'}/><div className="squad-heading"><h1>Spielkader</h1></div>
    <div className="surface-tabs"><button className="btn-save-players" aria-pressed="true">Rasenplatz</button><button className="btn-edit" disabled={!data||busy} onClick={()=>{if(leave()){setDraft(null);setDirty(false);setSurface('hall');scrollToTop();}}}>Halle</button></div>
    {error && <p className="login-error" role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    <div className="task-toolbar"><button className="btn-save-players" disabled={busy || !data} onClick={() => open(null)}>＋ Spiel anlegen</button><button className="btn-edit" disabled={busy} onClick={() => { if (leave()) run(async () => { setData(await call('squads')); setDraft(null); setDirty(false); }); }}>Neu laden</button></div>
    {!data && <p>Lädt …</p>}
    {data && <details className="squad-disclosure"><summary>Spieltermine importieren</summary><SquadFixturePicker request={request} source={data.fussballTeamUrl} games={data.games} disabled={busy} onSelect={(game, fixture) => open(game, fixture)} /></details>}
    {data && <><div className="squad-games">{[...data.games].sort((a, b) => b.date.localeCompare(a.date)).map(g => <article key={g._id} className={`squad-game-card ${draft?._id === g._id ? 'active' : ''}`}>
      <button type="button" disabled={busy} className="squad-game-main" onClick={() => open(g)}>
        <span className={`game-home-badge ${g.home ? 'home' : 'away'}`}>{g.home ? 'HEIMSPIEL' : 'AUSWÄRTS'}</span>
        <strong>{g.opponent}</strong>
        <span>{new Date(g.date + 'T12:00:00').toLocaleDateString('de-DE')} · {g.time}</span>
        <small>{g.lineup.length} im Kader · {g.fieldPlayers}+1{g.date<dateInput(new Date())?' · Historie':''}</small>
      </button>
      {g.location && <a className="game-location-link" href={`https://maps.apple.com/?q=${encodeURIComponent(g.location)}`} target="_blank" rel="noopener noreferrer" title="Spielort in Karten öffnen">📍 {g.location}</a>}
      <button type="button" className="game-delete-button" disabled={busy} onClick={() => {
        if (!window.confirm(`Spiel gegen ${g.opponent} wirklich löschen?`)) return;
        run(async () => {
          const result = await call(`squads/games/${g._id}/delete`, { version: data.version });
          setData(result);
          if (draft?._id === g._id) { setDraft(null); setDirty(false); setOpponentAnalysis(null); }
          setNotice('Spiel gelöscht.');
        });
      }}>Löschen</button>
    </article>)}{!data.games.length && <p>Noch kein Spiel angelegt.</p>}</div>
    {draft && <section className="squad-editor">
      <div className="squad-editor-title"><h2>{draft.opponent || 'Neues Spiel'}</h2><span>{draft.fieldPlayers}+1 · {draft.lineup.length} im Kader</span></div>
      <section className="squad-export-actions" aria-label="Export und Präsentation">
        <div className="task-toolbar"><button type="button" className="btn-edit" disabled={busy||dirty||!draft._id} onClick={()=>run(async()=>{const {createSquadPdf}=await import('./squadPdf.js');createSquadPdf(draft,{generatedBy:username,generatedAt:new Date().toISOString(),candidates:data.candidates,surface:'grass'}).save(`Spielkader-${draft.date}.pdf`);})}>Aufstellung als PDF</button>
          {onPresentation&&<button type="button" className="btn-save-players" disabled={busy||dirty||!draft._id} onClick={()=>onPresentation({surface:'grass',eventId:draft._id})}>Kader-Präsentation planen</button>}</div>
        {draft._id&&<RosterPdfExport key={draft._id} trainers={trainers} teams={[draft]} candidates={data.candidates} date={draft.date} title={draft.opponent} disabled={busy||dirty} onError={setError}/>}
        {(dirty||!draft._id)&&<small>Vor Export und Präsentation bitte das Spiel speichern.</small>}
      </section>
      <details className="squad-disclosure" open={detailsOpen} onToggle={e => setDetailsOpen(e.currentTarget.open)}><summary>Spielangaben und Spielmodus</summary>
      <form id="squad-game-form" className="squad-fields" onSubmit={e => { e.preventDefault(); run(async () => { const result = await call('squads/games', { ...draft, id: draft._id, version: data.version }); setData(result); setDraft(result.games.find(g => g._id === draft._id) || result.games.at(-1)); setDirty(false); setNotice('Spiel und Aufstellung gespeichert.'); }); }}>
        <label>Gegner<input required maxLength={100} disabled={busy} value={draft.opponent} onChange={e => change({ opponent: e.target.value })} /></label>
        <label>Spieltag<input type="date" required disabled={busy} value={draft.date} onChange={e => change({ date: e.target.value })} /></label>
        <label>Anstoß<input type="time" required disabled={busy} value={draft.time} onChange={e => change({ time: e.target.value })} /></label>
        <label>Spielort<input maxLength={200} disabled={busy} value={draft.location} onChange={e => change({ location: e.target.value })} /></label>
        <SquadConfigFields value={draft} disabled={busy} onChange={configure} />
        <p className="squad-wide">Änderungen gelten nur für dieses Spiel. Bei einer neuen Formation werden die Feldpositionen neu verteilt. Überzählige Spielerinnen bitte vorher entfernen.</p>
        <label>Trainingsauswertung ab<input type="date" required max={draft.to} value={draft.from} disabled={busy} onChange={e => { change({ from: e.target.value }); setStats([]); }} /></label>
        <label>Trainingsauswertung bis<input type="date" required min={draft.from} max={draft.date} value={draft.to} disabled={busy} onChange={e => { change({ to: e.target.value }); setStats([]); }} /></label>
        <label>Kapitänin<select disabled={busy} value={draft.captainId} onChange={e => change({ captainId: e.target.value })}><option value="">Noch offen</option>{draft.lineup.map(p => <option key={p.personId} value={p.personId} disabled={(draft.viceCaptainIds || []).includes(p.personId)}>{p.name}</option>)}</select></label>
        {[0, 1].map(index => <label key={index}>{index + 1}. Vizekapitänin<select disabled={busy} value={draft.viceCaptainIds?.[index] || ''} onChange={e => { const ids = [...draft.viceCaptainIds]; ids[index] = e.target.value; change({ viceCaptainIds: ids.filter(Boolean) }); }}><option value="">Noch offen</option>{draft.lineup.map(p => <option key={p.personId} value={p.personId} disabled={p.personId === draft.captainId || (draft.viceCaptainIds.includes(p.personId) && draft.viceCaptainIds[index] !== p.personId)}>{p.name}</option>)}</select></label>)}

      </form></details>
      <div className="squad-availability-priority"><details className="squad-disclosure" key={draft._id || 'new'} open={draft._id ? undefined : true}><summary>Spielerinnen auswählen · {draft.availableIds.length} verfügbar</summary>{draft.availableIds.some(id => !data.candidates.some(p => p.id === id && !p.inactive)) && <button disabled={busy} className="btn-edit" onClick={() => { const availableIds = draft.availableIds.filter(id => data.candidates.some(p => p.id === id && !p.inactive)); const lineup = draft.lineup.filter(p => availableIds.includes(p.personId)); change({ availableIds, lineup, ...leadersFor(lineup) }); }}>Inaktive oder entfernte Spielerinnen aus Auswahl nehmen</button>}<p>Anhaken markiert eine Spielerin als verfügbar. Über „+ Tor“, „+ Feld“ oder „+ Bank“ wird sie automatisch ebenfalls als verfügbar gesetzt und direkt in den Kader übernommen.</p>{data.candidates.filter(p => !p.inactive).map(p => { const s = stats.find(s => s.id === p.id), inTeam = draft.lineup.some(row => row.personId === p.id); return <article className="squad-candidate" key={p.id}><strong className="squad-person-with-photo"><PlayerAvatar player={p}/>{p.name}</strong><small>{POSITIONS[p.mainPosition] || 'Stammposition offen'} · Fuß: {p.foot || 'unbekannt'}{p.positions?.length ? ` · Auch: ${p.positions.join(', ')}` : ''}{p.club ? ` · ${p.club}` : ''}</small>{p.note && <small>{p.note}</small>}<label><input type="checkbox" disabled={busy} checked={draft.availableIds.includes(p.id)} onChange={e => availability(p.id, e.target.checked)} />Ist verfügbar</label>{s && <small>{s.total ? `${s.attended}/${s.total} Trainings · ${Math.round(s.attendance * 100)} % · Sterne: ${s.average === null ? 'unbewertet' : s.average.toFixed(1)} · Wert ${score(s)}/100` : 'Keine Trainingsdaten im Zeitraum'}</small>}<div className="task-toolbar">{inTeam ? <span>Im Kader</span> : [['keeper', 'Tor'], ['field', 'Feld'], ['bench', 'Bank']].map(([role, title]) => <button className="btn-edit" key={role} disabled={busy} onClick={() => add(p, role)}>＋ {title}</button>)}</div></article>; })}</details></div>
      <div className="task-toolbar squad-save-bar"><button type="submit" form="squad-game-form" className="btn-save-players" disabled={busy} onClick={() => { const form = document.getElementById('squad-game-form'); if (form && !form.checkValidity()) setDetailsOpen(true); }}>{busy ? 'Bitte warten …' : dirty ? 'Änderungen speichern *' : 'Spiel speichern'}</button></div>

      {draft.opponentTeamUrl && <details className="squad-disclosure opponent-analysis" open>
        <summary>Gegneranalyse · {draft.opponent}</summary>
        <div className="task-toolbar"><button type="button" className="btn-edit" disabled={analysisLoading || busy} onClick={loadOpponentAnalysis}>{analysisLoading ? 'Analyse läuft …' : opponentAnalysis ? 'Analyse aktualisieren' : 'Gegner analysieren'}</button></div>
        {!opponentAnalysis && <p className="squad-help">Die letzten Spiele beider Mannschaften werden miteinander verglichen. Saisonbilanz und Vorjahresplatzierung des Gegners werden zusätzlich berücksichtigt, soweit FUSSBALL.DE lesbare Daten liefert.</p>}
        {opponentAnalysis && <>
          <div className="opponent-danger">
            <div className="opponent-danger-head"><strong>{(() => {
              const score = opponentAnalysis.opponent?.form?.score;
              if (score == null) return 'Nicht bewertet';
              if (score >= 82) return 'Topform';
              if (score >= 68) return 'Sehr gute Form';
              if (score >= 54) return 'Gute Form';
              if (score >= 40) return 'Ordentliche Form';
              if (score >= 25) return 'Ausbaufähige Form';
              return 'Schwierige Form';
            })()}</strong><span>{opponentAnalysis.opponent?.form?.score == null ? 'Keine ausreichenden Daten' : `${opponentAnalysis.opponent?.form.score}/100`}</span></div>
            <div className="opponent-bars" aria-label="Aktuelle Form des Gegners">
              {[20,40,60,80,100].map(limit => <span key={limit} className={(opponentAnalysis.opponent?.form?.score ?? -1) >= limit - 19 ? 'filled' : ''} />)}
            </div>
            <div className="opponent-bar-labels"><span>Schwierige Form</span><span>Gute Form</span><span>Topform</span></div>
          </div>
          <div className="form-comparison">
            <h3>Formvergleich</h3>
            <div className="form-team-row">
              <span>VfB Werther</span>
              <div className="form-track"><div className="form-fill own" style={{ width: `${opponentAnalysis.own?.form?.score ?? 0}%` }} /></div>
              <strong>{opponentAnalysis.own?.form?.score == null ? '–' : `${opponentAnalysis.own.form.score}`}</strong>
            </div>
            <div className="form-team-row">
              <span>{draft.opponent}</span>
              <div className="form-track"><div className="form-fill opponent" style={{ width: `${opponentAnalysis.opponent?.form?.score ?? 0}%` }} /></div>
              <strong>{opponentAnalysis.opponent?.form?.score == null ? '–' : `${opponentAnalysis.opponent.form.score}`}</strong>
            </div>
            <p className="form-comparison-label">{opponentAnalysis.comparison?.label}</p>
            {opponentAnalysis.own?.form?.played > 0 && <p className="squad-help">Unsere Form: {opponentAnalysis.own.form.wins} S · {opponentAnalysis.own.form.draws} U · {opponentAnalysis.own.form.losses} N · {opponentAnalysis.own.form.goalsFor}:{opponentAnalysis.own.form.goalsAgainst} Tore · {opponentAnalysis.own.form.label}</p>}
          </div>
          <div className="opponent-analysis-grid">
            <article><small>Aktuelle Form Gegner</small><strong>{opponentAnalysis.opponent?.form?.label || 'Keine Daten'}</strong><span>{opponentAnalysis.opponent?.form?.score == null ? 'Keine Wertung' : `${opponentAnalysis.opponent?.form.score}/100`}</span></article>
            <article><small>Letzte Spiele Gegner</small><strong>{opponentAnalysis.opponent?.form?.wins || 0} S · {opponentAnalysis.opponent?.form?.draws || 0} U · {opponentAnalysis.opponent?.form?.losses || 0} N</strong><span>{opponentAnalysis.opponent?.form?.goalsFor || 0}:{opponentAnalysis.opponent?.form?.goalsAgainst || 0} Tore · Diff. {opponentAnalysis.opponent?.form?.goalDifference > 0 ? '+' : ''}{opponentAnalysis.opponent?.form?.goalDifference ?? 0}</span></article>
            <article><small>Saison bisher</small><strong>{opponentAnalysis.opponent?.season?.wins || 0} S · {opponentAnalysis.opponent?.season?.draws || 0} U · {opponentAnalysis.opponent?.season?.losses || 0} N</strong><span>{opponentAnalysis.opponent?.season?.played || 0} ausgewertete Spiele</span></article>
            <article><small>Letzte Saison</small><strong>{opponentAnalysis.opponent?.previousSeason?.position ? `${opponentAnalysis.opponent?.previousSeason.position}. Platz` : 'Keine Platzierung gefunden'}</strong><span>{opponentAnalysis.opponent?.previousSeason?.season || ''}</span></article>
          </div>
          {!!opponentAnalysis.opponent?.lastGames?.length && <div className="opponent-last-games">{opponentAnalysis.opponent?.lastGames.map(game => <span key={game.id} className={`opponent-result result-${game.result}`} title={`${game.date} · ${game.opponent}`}>{game.result} {game.goalsFor}:{game.goalsAgainst}</span>)}</div>}
        </>}
      </details>}
      <details className="squad-disclosure squad-suggestion"><summary>Aufstellung vorschlagen lassen</summary><p>Vorschlag: 60 % Anwesenheit und 40 % Sterne-Durchschnitt, passend zu den hinterlegten Positionen. Ohne Sterne zählt die Anwesenheit. Spielerinnen ohne Trainingsdaten ergänzt du von Hand.</p><button className="btn-edit" disabled={busy || !draft.from || !draft.to || draft.from > draft.to || draft.to > draft.date} onClick={() => { if (draft.lineup.length && !window.confirm('Aktuelle Aufstellung durch einen neuen Vorschlag ersetzen?')) return; run(async () => { const values = await call(`squads/statistics?from=${encodeURIComponent(draft.from)}&to=${encodeURIComponent(draft.to)}`); setStats(values); const hist=historyPositions(data.games,data.hallEvents,draft.date); const eligible=data.candidates.filter(p=>draft.availableIds.includes(p.id)).map(p=>({...p,positions:[...new Set([...(p.positions||[]),...Object.keys(hist[p.id]||{})])]})); const lineup = suggest(eligible, values, draft.formation, draft.benchSize); change({ lineup, ...leadership(lineup, data.captainId, data.viceCaptainIds) }); setSelected(''); setNotice('Vorschlag erstellt. Freie Plätze kannst du manuell besetzen. Bitte anschließend speichern.'); }); }}>Vorschlag generieren</button></details>
      <div className="squad-layout"><section><h2>Aufstellung · {count('field') + count('keeper')}/{draft.fieldPlayers + 1}</h2><SquadPitch key={draft._id || 'new'} draft={draft} candidates={data.candidates} busy={busy} onChange={lineup => change({ lineup })} onError={setError} />
        <details className="squad-disclosure"><summary>Positionen und Kader bearbeiten</summary>
        <div className="squad-roster">{draft.lineup.map(p => <div key={p.personId} className="squad-roster-row"><strong className="squad-person-with-photo"><PlayerAvatar player={data.candidates.find(c => c.id === p.personId) || p}/><span>{p.name}</span></strong><label>Bereich<select disabled={busy} value={p.role} onChange={e => roleChange(p, e.target.value)}><option value="keeper">Tor</option><option value="field">Feld</option><option value="bench">Ersatzbank</option></select></label><label>Position<select disabled={busy || p.role === 'keeper'} value={p.position} onChange={e => change({ lineup: draft.lineup.map(row => row.personId === p.personId ? { ...row, position: e.target.value } : row) })}><option value="">Offen</option>{Object.entries(POSITIONS).map(([id, name]) => <option key={id} value={id}>{id} · {name}</option>)}</select></label><button className="btn-edit" disabled={busy} onClick={() => { const lineup = draft.lineup.filter(row => row.personId !== p.personId); change({ lineup, ...leadersFor(lineup) }); if (selected === p.personId) setSelected(''); }}>Entfernen</button></div>)}</div></details>
      </section></div>
      {draft.updatedBy && <p className="squad-help">Zuletzt gespeichert von {draft.updatedBy} · {new Date(draft.updatedAt).toLocaleString('de-DE')}</p>}
    </section>}</>}
  </div>;
}

