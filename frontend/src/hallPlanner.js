import { slots, score } from './squadUtils.js';
export const hallConfig = (fieldPlayers = 4) => ({ fieldPlayers, formation: fieldPlayers === 5 ? '2-1-2' : '2-2', benchSize: 5, lineup: [], captainId: '', viceCaptainIds: [] });
const family = pos => pos === 'TW' ? 'keeper' : ['LV','IV','RV','LWB','RWB','DM'].includes(pos) ? 'defense' : ['ST','LA','RA','OM','LM','RM'].includes(pos) ? 'attack' : 'midfield';
export function historyPositions(games, events, date) {
  const sources = [...(games || []).filter(g => g.date < date), ...(events || []).filter(e => e.date < date && e.status !== 'proposal').flatMap(e => e.teams.map(t => ({...t,date:e.date})))];
  const result = {};
  for (const g of sources) for (const p of g.lineup || []) if (p.role !== 'bench' && p.position) {
    const row = result[p.personId] ||= {};
    row[p.position] = (row[p.position] || 0) + 1;
  }
  return result;
}
const positions = (p, history) => [...new Set([p.mainPosition, ...(p.positions || []), ...Object.keys(history[p.id] || {})].filter(Boolean))];
function suitability(p, slot, history) {
  const pos = positions(p,history), hist = history[p.id] || {};
  if (slot.role === 'keeper') return pos.includes('TW') ? 30 + (p.mainPosition === 'TW' ? 8 : 0) + Math.min(hist.TW || 0, 5) : -Infinity;
  if (pos.length && pos.every(p => p === 'TW')) return -Infinity;
  return (p.mainPosition === slot.position ? 12 : 0) + (pos.includes(slot.position) ? 10 : 0) + (pos.some(p => family(p) === family(slot.position)) ? 7 : 0) + Math.min(hist[slot.position] || 0, 5);
}
function row(p, slot) { return {...slot,personId:p.id,name:p.name,guest:!!p.guest}; }
export function suggestHall(people, stats, teams, history = {}) {
  const pool = people.filter(p => !p.inactive).slice();
  const values = p => score(stats.find(s => s.id === p.id)) ?? 50;
  if (pool.length > teams.reduce((n,t) => n+t.fieldPlayers+1+t.benchSize,0)) throw new Error('Mehr Spielerinnen als freie Kaderplätze. Bitte die Auswahl verkleinern.');
  const result = teams.map(t => ({...t,lineup:[],captainId:'',viceCaptainIds:[]}));
  const sums = result.map(() => 0);
  const target = result.map((_,i) => Math.floor(pool.length/result.length)+(i < pool.length % result.length ? 1:0));
  const assign = (p,slot,i) => { result[i].lineup.push(row(p,slot)); sums[i]+=values(p); pool.splice(pool.indexOf(p),1); };
  // Fill the scarce goalkeeper places before other roles. Unknown keepers remain open.
  const teamSlots = result.map(t => slots(t.formation));
  for (let i=0;i<result.length;i++) {
    const slot = teamSlots[i][0];
    const keeper = pool.filter(p=>Number.isFinite(suitability(p,slot,history))).sort((a,b)=>suitability(b,slot,history)-suitability(a,slot,history)||values(b)-values(a))[0];
    if(keeper && target[i]>0) assign(keeper,slot,i);
  }
  for (let k=1;k<Math.max(...teamSlots.map(a=>a.length));k++) {
    const order = result.map((_,i)=>i).sort((a,b)=>sums[a]-sums[b]);
    for (const i of order) {
      const slot = teamSlots[i][k];
      if (!slot || result[i].lineup.length >= target[i]) continue;
      const best = pool.filter(p=>Number.isFinite(suitability(p,slot,history))).sort((a,b)=>(suitability(b,slot,history)+values(b)/10)-(suitability(a,slot,history)+values(a)/10)||a.name.localeCompare(b.name,'de'))[0];
      if(best) assign(best,slot,i);
    }
  }
  while(pool.length) {
    const i = result.map((_,i)=>i).filter(i=>result[i].lineup.filter(p=>p.role==='bench').length<result[i].benchSize).sort((a,b)=>(result[a].lineup.length-target[a])-(result[b].lineup.length-target[b])||sums[a]-sums[b])[0];
    if(i===undefined) throw new Error('Nicht alle Spielerinnen konnten auf Wechselplätze verteilt werden. Fehlende Torpositionen zuerst prüfen.');
    const p = pool.slice().sort((a,b)=>values(b)-values(a))[0];
    assign(p,{role:'bench',position:p.mainPosition||'',x:50,y:50},i);
  }
  return result;
}
export function normalizeName(value) { return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim(); }
export function matchPlayer(name, candidates, aliases=[]) {
  const keys=[name,...aliases].map(normalizeName).filter(Boolean);
  for(const key of keys) {
    const exact=candidates.filter(p=>normalizeName(p.name)===key);
    if(exact.length===1)return exact[0];
  }
  for(const key of keys) {
    const matching=candidates.filter(p=>{const n=normalizeName(p.name);return n && (key.startsWith(n+' ')||n.startsWith(key+' '));});
    if(matching.length===1)return matching[0];
  }
  return null;
}
export function prepareHallImport(file, candidates, mapping={}) {
  if(file?.format!=='squadhq-hall-import-v1'||!Array.isArray(file.events)||!Array.isArray(file.people))throw new Error('Keine gültige SquadHQ-Importdatei.');
  const lookup = new Map(file.people.map(p=>[p.key, Object.hasOwn(mapping,p.key) ? candidates.find(c=>c.id===mapping[p.key]) : matchPlayer(p.name,candidates,p.aliases)]));
  const missing=file.people.filter(p=>!lookup.get(p.key)).map(p=>p.key);
  const resolved=[...lookup.values()].filter(Boolean).map(p=>p.id);
  if(new Set(resolved).size!==resolved.length)throw new Error('Mehrere Importnamen wurden derselben Spielerin zugeordnet.');
  const events=file.events.map(e=>({...e,teams:e.teams.map(t=>({...hallConfig(t.fieldPlayers),...t,lineup:t.lineup.filter(p=>lookup.get(p.key)).map(p=>{const c=lookup.get(p.key);return {personId:c.id,name:c.name,guest:!!c.guest,role:p.role,position:p.position,x:p.x,y:p.y};}),captainId:lookup.get(t.captain)?.id||'',viceCaptainIds:[]}))}));
  const required=new Set(file.events.flatMap(e=>e.teams.flatMap(t=>t.lineup.map(p=>p.key))));
  return {events,missing,blocking:missing.filter(k=>required.has(k)),photos:file.people.filter(p=>p.photo&&lookup.get(p.key)?.playerId).map(p=>({playerId:lookup.get(p.key).playerId,photo:p.photo}))};
}
