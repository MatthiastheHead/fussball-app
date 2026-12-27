import React,{useEffect,useState} from 'react';
import {LineupTeams,ReleaseCountdown} from './LineupShow.jsx';
import {selectPresentationEvent} from './navigation.js';
import {moodOptions} from './lineupMoodOptions.js';
import {teamFeedbackOptions} from './lineupTeamFeedbackOptions.js';
import {prepareAnonymousTexts,lineupReportFilename} from './lineupReportData.js';
const LINK='https://squad.kopf.uk/Mannschaftskader';
const format=v=>v?new Date(v).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Berlin'})+' Uhr':'–';
const localValue=value=>{if(!value)return '';const d=new Date(value);return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
const emptyForm={eventId:'',surface:'hall',showPhotos:true,releaseAt:'',closeAt:'',hint:'',questions:[]};
const defaultsFor=(r,surface)=>surface==='grass'?{questions:structuredClone(r.grassDefaults||r.defaults),hint:r.grassHint||r.defaultHint}:{questions:structuredClone(r.defaults),hint:r.defaultHint};
const today=()=>new Date().toISOString().slice(0,10);
function ActiveRelease({active}){
 const [now,setNow]=useState(Date.now());
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(id);},[]);
 const scheduled=!active.paused&&now<Date.parse(active.releaseAt);
 return <><p>{active.surface==='grass'?'Draußen':'Halle'} · {active.paused?'Pausiert':scheduled?'Geplant':now>=Date.parse(active.closeAt)?'Beendet':'Freigeschaltet'} · {format(active.releaseAt)} bis {format(active.closeAt)}</p>{scheduled&&<><strong>Restzeit bis zur Freischaltung</strong><ReleaseCountdown releaseAt={active.releaseAt} now={now} compact/></>}</>;
}
function AttemptRows({people,show}) {
 return <div className="ls-person-list">{people.map(p=>{
  const first=p.attempts.at(-1),complete=first?.answers.length===7,viewed=p.attempts.some(a=>a.revealedAt);
  return <details className="ls-person" key={p.id}><summary><span className="ls-person-name">{p.name}</span>{p.inSquad===false&&<span className="ls-tag neutral">Nicht im Spielkader</span>}<span className={'ls-tag '+(!first?'neutral':viewed?'good':'warn')}>{!first?'Offen':viewed?'Aufstellung gesehen':complete?'Quiz fertig':'In Bearbeitung'}</span><span className={'ls-tag '+(!first?'neutral':first.correct===first.answers.length?'good':'warn')}>{first?first.correct+'/'+first.answers.length+' richtig':'–'}</span></summary>
  {p.attempts.map((a,i)=><div className="ls-attempt" key={i}><strong>Anmeldung: {format(a.loggedInAt)}</strong><small>{a.revealedAt?'Startaufstellung angesehen: '+format(a.revealedAt):a.teamsShownAt?'Teams angesehen: '+format(a.teamsShownAt)+' · Startaufstellung offen':'Teams noch nicht angesehen'}</small><div className="ls-answer-grid">{a.answers.map((v,j)=><div key={j} className={'ls-answer-detail '+(v===show.questions[j].correct?'good':'bad')}><strong>{j+1}. {show.questions[j].topic}</strong><span>{v===show.questions[j].correct?'✓':'✗'} {show.questions[j].options[v]}</span>{v!==show.questions[j].correct&&<small>Richtig: {show.questions[j].options[show.questions[j].correct]}</small>}<small>{format(a.answeredAt[j])}</small></div>)}</div></div>)}</details>;
 })}</div>
}
function MoodDashboard({mood}){
 const counts=mood?.counts||[0,0,0,0,0],total=mood?.total||0;
 const top=total?counts.flatMap((n,i)=>n===Math.max(...counts)?[i]:[]):[];
 const share=total?Math.round((counts[3]+counts[4])/total*100):null;
 return <section className="ls-admin-mood" aria-label="Spannungs-Auswertung">
  <h4>Spannungs-Auswertung</h4>
  <div className="ls-admin-mood-sub">Anonyme Stimmen aus dem Wartebildschirm vor der Freischaltung.</div>
  <div className="ls-admin-mood-metrics">
   <div><span>Abgegebene Stimmen</span><strong>{total}</strong></div>
   <div><span>Kaum noch warten / hält es nicht mehr aus</span><strong>{share===null?'–':share+' %'}</strong></div>
  </div>
  <div className="ls-admin-mood-summary">{!total?'Noch keine Stimmen vorhanden.':top.length===1?<><strong>Häufigste Antwort:</strong> {moodOptions[top[0]].emoji} {moodOptions[top[0]].label}</>:'Mehrere Antworten gleichauf.'}</div>
  <div className="ls-admin-mood-chart">{moodOptions.map((option,i)=>{
   const count=counts[i]||0,pct=total?Math.round(count/total*100):0;
   return <div className="ls-admin-mood-row" key={i} style={{'--mood-color':option.color}}>
    <span className="ls-admin-mood-emoji" aria-hidden="true">{option.emoji}</span><div className="ls-admin-mood-detail"><strong>{option.label}</strong><div className="ls-admin-mood-bar" aria-hidden="true"><div style={{width:pct+'%'}}/></div></div><div className="ls-admin-mood-value"><strong>{pct} %</strong><small>{count} {count===1?'Stimme':'Stimmen'}</small></div>
   </div>
  })}</div>
 </section>;
}
function TeamFeedbackDashboard({feedback,kind='team'}){
 const subject=kind==='lineup'?'Startaufstellung':'Teameinteilung';
 const counts=feedback?.counts||[0,0,0,0,0],total=feedback?.total||0;
 const share=total?Math.round((counts[3]+counts[4])/total*100):null;
 const responses=feedback?.responses,comments=responses?.filter(r=>r.comment)||[],wishes=responses?.filter(r=>r.wish)||[];
 const ratingOption=rating=>teamFeedbackOptions.find(o=>o.rating===rating);
 const feedbackRows=(rows,field)=>rows.map((entry,i)=>{const option=ratingOption(entry.rating);return <div className="ls-admin-feedback-text" key={i}><span style={{'--feedback-color':option?.color}} className="ls-feedback-rating-tag">{option?.emoji} {option?.label}</span><div>{entry[field]}</div></div>;});
 return <section className="ls-admin-mood ls-admin-team-feedback" aria-label={'Zufriedenheit mit der '+subject}>
  <h4>Feedback zur {subject}</h4>
  <div className="ls-admin-mood-sub">Rückmeldungen der Spielerinnen nach {kind==='lineup'?'der Startaufstellung':'der Team-Enthüllung'}. Ohne Namensanzeige.</div>
  <div className="ls-admin-mood-metrics">
   <div><span>Abgegebene Rückmeldungen</span><strong>{total}</strong></div>
   <div><span>Super zufrieden / zufrieden</span><strong>{share===null?'–':share+' %'}</strong></div>
  </div>
  <div className="ls-admin-mood-summary">{total?counts[2]+counts[1]+counts[0]+' Rückmeldungen mit Verbesserungsbedarf.':'Noch keine Rückmeldungen vorhanden.'}</div>
  <div className="ls-admin-mood-chart">{teamFeedbackOptions.map(option=>{
   const count=counts[option.rating-1]||0,pct=total?Math.round(count/total*100):0;
   return <div className="ls-admin-mood-row" key={option.rating} style={{'--mood-color':option.color}}>
    <span className="ls-admin-feedback-emoji" aria-hidden="true">{option.emoji}</span><div className="ls-admin-mood-detail"><strong>{option.label}</strong><div className="ls-admin-mood-bar" aria-hidden="true"><div style={{width:pct+'%'}}/></div></div><div className="ls-admin-mood-value"><strong>{pct} %</strong><small>{count} {count===1?'Stimme':'Stimmen'}</small></div>
   </div>;
  })}</div>
  <h5>Kommentare ({feedback?.commentCount||0})</h5>
  {comments.length?feedbackRows(comments,'comment'):<p>{feedback?.commentCount?'Klicke auf „Auswertung laden“, um die Kommentare zu lesen.':'Keine Kommentare vorhanden.'}</p>}
  <h5>Wünsche fürs nächste Mal ({feedback?.wishCount||0})</h5>
  {wishes.length?feedbackRows(wishes,'wish'):<p>{feedback?.wishCount?'Klicke auf „Auswertung laden“, um die Wünsche zu lesen.':'Keine Wünsche vorhanden.'}</p>}
  {!!feedback?.trainerCount&&<details className="ls-admin-feedback-tests"><summary>{feedback.trainerCount} Trainer-Testfeedback(s) · nicht in der Auswertung</summary>{feedback.trainerResponses?feedback.trainerResponses.map((r,i)=><div className="ls-admin-feedback-text" key={i}><strong>{ratingOption(r.rating)?.emoji} {ratingOption(r.rating)?.label}</strong>{r.comment&&<div>Kommentar: {r.comment}</div>}{r.wish&&<div>Wunsch: {r.wish}</div>}</div>):<p>Testfeedback über „Auswertung laden“ abrufen.</p>}</details>}
 </section>;
}
function StatsDashboard({stats}) {
 const total=stats.people.length,rows=stats.questionStats,answers=rows.reduce((n,q)=>n+q.answered,0),correct=rows.reduce((n,q)=>n+q.correct,0);
 const colors=['blue','green','gold','purple'];
 const metrics=[['Angemeldet',stats.participants+'/'+total],['Quiz fertig',stats.completed+'/'+total],['Aufstellung gesehen',stats.revealed+'/'+total],['Antworten richtig',answers?Math.round(correct/answers*100)+' %':'–']];
 const priority=[...rows].filter(q=>q.answered>0).sort((a,b)=>a.correct/a.answered-b.correct/b.answered)[0];
 return <section className="ls-dashboard"><div className="ls-metrics">{metrics.map(([label,value],i)=><article className={'ls-metric '+colors[i]} key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>
 {priority&&<div className="ls-coaching-focus"><strong>Trainingsschwerpunkt: {priority.topic}</strong><span>{Math.round(priority.correct/priority.answered*100)} % richtige Antworten im ersten Versuch.</span></div>}
 <h4>Quiz je Frage</h4><div className="ls-question-stats">{rows.map((q,i)=>{
  const pct=q.answered?Math.round(q.correct/q.answered*100):null,tone=pct===null?'neutral':pct>=80?'good':pct>=50?'warn':'bad';
  return <details key={i} className="ls-question-stat"><summary><div><strong>{i+1}. {q.topic}</strong><small>{q.answered?q.correct+' von '+q.answered+' richtig':'Noch keine Antworten'}</small></div><span className={'ls-tag '+tone}>{pct===null?'–':pct+' %'}</span><div className="ls-stat-bar"><div className={tone} style={{width:(pct||0)+'%'}}/></div></summary><p>{q.prompt}</p><div className="ls-option-stats">{stats.show.questions[i].options.map((o,j)=><div key={j} className={'ls-option-stat '+(j===stats.show.questions[i].correct?'good':'neutral')}><span>{j===stats.show.questions[i].correct?'✓ ':''}{o}</span><strong>{q.options[j]}</strong></div>)}</div></details>
 })}</div>
 <h4>Alle Spielerinnen und Anmeldungen</h4><AttemptRows people={stats.people} show={stats.show}/>
 <h4>Trainer-Versuche · nicht in der Mannschaftsauswertung</h4>{stats.trainers?.length?<AttemptRows people={stats.trainers} show={stats.show}/>:<p>Keine Trainer-Versuche vorhanden.</p>}
 </section>
}
export default function LineupShowAdmin({request,events=[],games=[],candidates=[],initialSelection}){
 const [admin,setAdmin]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[form,setForm]=useState(emptyForm),[stats,setStats]=useState(null),[statsId,setStatsId]=useState(''),[period,setPeriod]=useState({releaseAt:'',closeAt:''});
 const [trainerName,setTrainerName]=useState(''),[trainerYear,setTrainerYear]=useState('');
 const [protocolNotice,setProtocolNotice]=useState(''),[protocolError,setProtocolError]=useState('');
 const [anonymousReview,setAnonymousReview]=useState(null),[anonymousApproved,setAnonymousApproved]=useState(false);
 const active=admin?.active;
 const allEvents=[...events.map(e=>({...e,surface:'hall'})),...games.map(g=>({_id:g._id,title:'Spiel gegen '+g.opponent,date:g.date,time:g.time,status:'confirmed',teams:[g],surface:'grass'}))].sort((a,b)=>a.date.localeCompare(b.date));
 const selectable=allEvents.filter(e=>e.status!=='history');
 async function call(path,body){const res=await request('lineup-show/admin'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});const j=await res.json();if(!res.ok)throw Object.assign(new Error(j.error||'Mannschaftskader konnte nicht geladen werden.'),{status:res.status});return j;}
 async function load(){const r=await call('');setAdmin(r);return r;}
 useEffect(()=>{let mounted=true;(async()=>{try{const r=await call('');if(!mounted)return;setAdmin(r);const current=r.active;const event=selectPresentationEvent(selectable,current,initialSelection,today());const surface=event?.surface||initialSelection?.surface||'hall';setForm({eventId:event?._id||'',surface,showPhotos:current?.showPhotos!==false,releaseAt:'',closeAt:event?event.date+'T23:59':'',...defaultsFor(r,surface),...(current&&current.eventId===event?._id&&(current.surface||'hall')===surface?{hint:current.hint,questions:structuredClone(current.questions)}:{})});if(current){setPeriod({releaseAt:localValue(current.releaseAt),closeAt:localValue(current.closeAt)});setStatsId(current.id);}}catch(e){if(mounted)setError(e.message);}})();return()=>{mounted=false;};},[]);
 async function run(fn){if(busy)return;setBusy(true);setError('');setNotice('');try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function readStats(id){if(!id)return;const r=await call('/statistics/'+id);setStats(r);setStatsId(id);setAdmin(a=>({...a,history:a.history.map(h=>h.id===id?{...h,attemptCount:r.attemptCount,mood:r.mood??h.mood,teamFeedback:r.teamFeedback??h.teamFeedback,lineupFeedback:r.lineupFeedback??h.lineupFeedback}:h)}));return r;}
 async function exportReport(mode){
  if(!statsId)return;
  await run(async()=>{
   const r=await readStats(statsId);
   if(mode==='anonymous'){
    const rows=prepareAnonymousTexts(r);
    if(rows.length){setAnonymousReview({stats:r,rows});setAnonymousApproved(false);return;}
   }
   const {createLineupReportPdf}=await import('./lineupReportPdf.js');
   createLineupReportPdf(r,mode,[]).save(lineupReportFilename(mode));
   setNotice('PDF-Auswertung erstellt.');
  });
 }
 async function exportReviewed(){
  if(!anonymousReview||!anonymousApproved)return;
  await run(async()=>{
   const {createLineupReportPdf}=await import('./lineupReportPdf.js');
   createLineupReportPdf(anonymousReview.stats,'anonymous',anonymousReview.rows).save(lineupReportFilename('anonymous'));
   setAnonymousReview(null);setAnonymousApproved(false);setNotice('Anonymisierte PDF-Auswertung erstellt.');
  });
 }
 const selectedHistory=admin?.history?.find(h=>h.id===statsId),oldCount=admin?.history?.filter(h=>!h.isCurrent).length||0;
 const selectedAttemptCount=selectedHistory?.attemptCount??0;
 async function changeProtocol(kind){
  if(busy)return;
  const id=statsId,selected=selectedHistory;
  if(kind!=='old'&&!selected)return;
  const question=kind==='clear'?`Alle Anmeldungen und Quizantworten für „${selected.title}“ endgültig löschen? Die Veröffentlichung bleibt bestehen.`:kind==='delete'?`Die alte Veröffentlichung „${selected.title}“ einschließlich Anmeldungen und Quizantworten endgültig entfernen?`:`Alle ${oldCount} älteren Veröffentlichungen einschließlich ihrer Protokolle endgültig entfernen? Die aktuelle bleibt erhalten.`;
  if(!window.confirm(question))return;
  setProtocolNotice('');setProtocolError('');
  await run(async()=>{
   try{
    const result=await call(kind==='old'?'/delete-old':(kind==='clear'?'/clear/':'/delete/')+id,{confirm:true,...(kind==='old'?{expectedCurrentId:active?.id||''}:{})});
    // Never leave stale statistics on the screen after a successful deletion.
    setStats(null);setAnonymousReview(null);setAnonymousApproved(false);
    if(kind==='clear')setAdmin(a=>({...a,history:a.history.map(h=>h.id===id?{...h,attemptCount:0}:h)}));
    else{setAdmin(a=>({...a,history:a.history.filter(h=>kind==='old'?h.isCurrent:h.id!==id)}));setStatsId(active?.id||'');}
    setProtocolNotice(kind==='clear'?`${result.deletedAttempts} Anmeldungen einschließlich Quizantworten gelöscht. Protokoll ist leer.`:`${result.deletedShows} ${result.deletedShows===1?'Veröffentlichung':'Veröffentlichungen'} und ${result.deletedAttempts} Anmeldungen entfernt.`);
    try{const fresh=await load();if(kind==='clear'&&fresh.history.some(h=>h.id===id))setStatsId(id);else if(kind!=='clear')setStatsId(fresh.active?.id||'');}catch{setProtocolError('Löschung war erfolgreich. Die Liste konnte nicht neu geladen werden. Bitte aktualisieren.');}
   }catch(e){setProtocolError(e.message);}
  });
 }
 function setQuestion(i,patch){setForm(f=>({...f,questions:f.questions.map((q,n)=>n===i?{...q,...patch}:q)}));}
 const chosen=selectable.find(e=>e._id===form.eventId&&e.surface===form.surface);
 const missing=chosen?chosen.teams.flatMap((t,i)=>[...(chosen.surface==='hall'&&chosen.date==='2026-12-28'&&/hattorf/i.test(chosen.title)&&t.formation!=='1-2-1'?['Team '+(i+1)+': Für Hattorf bitte 1:2:1 im Hallenkader speichern']:[]),...(t.lineup.filter(p=>p.role==='keeper').length!==1||t.lineup.filter(p=>p.role==='field').length!==t.fieldPlayers?['Team '+(i+1)+': Startaufstellung unvollständig']:[]),...t.lineup.filter(p=>!/^\d{4}-/.test(candidates.find(c=>c.id===p.personId)?.birthDate||'')).map(p=>p.name+': Geburtsjahr fehlt')]):[];
 const selectedIds=new Set(chosen?.teams.flatMap(t=>t.lineup.map(p=>p.personId))||[]);
 const missingOutside=candidates.filter(c=>!c.inactive&&String(c.id).startsWith('p:')&&!selectedIds.has(c.id)&&!/^\d{4}-/.test(c.birthDate||''));
 const preview=chosen?chosen.teams.map(t=>({...t,lineup:t.lineup.map(p=>({...p,name:p.name.split(' ')[0],number:candidates.find(c=>c.id===p.personId)?.number||'',photo:form.showPhotos?candidates.find(c=>c.id===p.personId)?.photo||'':'',captain:t.captainId===p.personId}))})):null;
 return <section className="ls-admin">
 {error&&<p className="login-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {!admin?<><p>Show-Einstellungen werden geladen …</p><button className="btn-edit" disabled={busy} onClick={()=>run(async()=>{const r=await load();setForm(f=>({...f,...defaultsFor(r,f.surface)}));})}>Neu laden</button></>:<>
 <div className="ls-admin-controls"><a href={LINK} target="_blank" rel="noopener noreferrer">{LINK}</a><button type="button" className="btn-edit" disabled={busy} onClick={()=>run(async()=>{await navigator.clipboard.writeText(LINK);setNotice('Link kopiert.');})}>Link kopieren</button><button type="button" className="btn-edit" disabled={busy} onClick={()=>run(load)}>Neu laden</button></div>
 <details className="ls-admin-question"><summary>Trainerzugänge verwalten</summary><p>Gilt für alle Shows, Halle und draußen. Trainer-Versuche werden getrennt ausgewertet.</p>
 <form onSubmit={e=>{e.preventDefault();run(async()=>{const r=await call('/trainers',{name:trainerName,year:trainerYear});setAdmin(a=>({...a,trainers:r.trainers}));setTrainerName('');setTrainerYear('');setNotice('Trainerzugang gespeichert.');});}}>
 <div className="ls-admin-grid"><label>Trainer-Vorname<input value={trainerName} onChange={e=>setTrainerName(e.target.value)} required maxLength={50} autoComplete="off" placeholder="Vorname"/></label><label>Geburtsjahr des Trainers<input type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required autoComplete="new-password" value={trainerYear} onChange={e=>setTrainerYear(e.target.value.replace(/\D/g,''))} placeholder="JJJJ"/></label></div>
 <button type="submit" className="btn-save-players" disabled={busy}>Trainerzugang speichern</button></form>
 {(admin.trainers||[]).map(t=><div className="ls-admin-controls" key={t.key}><strong>{t.name}</strong><span className={'ls-tag '+(t.enabled?'good':'neutral')}>{t.enabled?'Aktiv':'Deaktiviert'}</span><button type="button" className="btn-edit" disabled={busy||!t.enabled} onClick={()=>run(async()=>{const r=await call('/trainers/disable',{key:t.key});setAdmin(a=>({...a,trainers:r.trainers}));setNotice('Trainerzugang deaktiviert.');})}>Deaktivieren</button></div>)}
 </details>
 {active&&<section className="ls-admin-status"><strong>Aktuelle Veröffentlichung: {active.title}</strong><ActiveRelease active={active}/>
 <div className="ls-admin-grid"><label>Freigabe<input type="datetime-local" value={period.releaseAt} onChange={e=>setPeriod(p=>({...p,releaseAt:e.target.value}))}/></label><label>Ende<input type="datetime-local" value={period.closeAt} onChange={e=>setPeriod(p=>({...p,closeAt:e.target.value}))}/></label></div>
 <div className="ls-admin-controls"><button type="button" className="btn-edit" disabled={busy||!period.releaseAt||!period.closeAt} onClick={()=>run(async()=>{await call('/settings',{id:active.id,paused:active.paused,releaseAt:new Date(period.releaseAt).toISOString(),closeAt:new Date(period.closeAt).toISOString()});await load();setNotice('Zeitraum gespeichert.');})}>Zeitraum speichern</button><button type="button" className="btn-edit" disabled={busy} onClick={()=>run(async()=>{await call('/settings',{id:active.id,paused:!active.paused});await load();setNotice(active.paused?'Freigabe fortgesetzt.':'Veröffentlichung pausiert.');})}>{active.paused?'Fortsetzen':'Sofort pausieren'}</button></div></section>}
 <h3>Neue Show vorbereiten</h3><form onSubmit={e=>{e.preventDefault();if(active&&!window.confirm('Neue Veröffentlichung anlegen? Die aktuelle Show wird dadurch ersetzt. Ihre Auswertung bleibt erhalten.'))return;run(async()=>{const r=await call('/publish',{...form,expectedId:active?.id||'',releaseAt:new Date(form.releaseAt).toISOString(),closeAt:new Date(form.closeAt).toISOString()});await load();setPeriod({releaseAt:localValue(r.active.releaseAt),closeAt:localValue(r.active.closeAt)});setStatsId(r.active.id);setStats(null);setNotice('Show gespeichert und zum eingestellten Zeitpunkt freigegeben.');});}}>
 <div className="ls-admin-grid"><label>Spieltyp<select value={form.surface} onChange={e=>{const surface=e.target.value,event=selectable.find(x=>x.surface===surface&&x.date>=today())||selectable.filter(x=>x.surface===surface).at(-1);setForm(f=>({...f,surface,eventId:event?._id||'',closeAt:event?event.date+'T23:59':'',...defaultsFor(admin,surface)}));}}><option value="hall">Halle · Turnier</option><option value="grass">Draußen · Spiel</option></select></label>
 <label>{form.surface==='hall'?'Hallenturnier':'Spiel'}<select required value={form.eventId} onChange={e=>{const event=selectable.find(x=>x._id===e.target.value&&x.surface===form.surface);setForm(f=>({...f,eventId:e.target.value,closeAt:event?event.date+'T23:59':''}));}}><option value="">Auswählen</option>{selectable.filter(e=>e.surface===form.surface).map(e=><option key={e._id} value={e._id}>{e.title} · {e.date}</option>)}</select></label></div>
 <div className="ls-admin-grid"><label>Freischaltung (Datum und Uhrzeit)<input required type="datetime-local" value={form.releaseAt} onChange={e=>setForm(f=>({...f,releaseAt:e.target.value}))}/></label><label>Freigabe endet<input required type="datetime-local" value={form.closeAt} onChange={e=>setForm(f=>({...f,closeAt:e.target.value}))}/></label></div>
 <label className="ls-photo-toggle"><input type="checkbox" checked={form.showPhotos} onChange={e=>setForm(f=>({...f,showPhotos:e.target.checked}))}/> Vorhandene Spielerfotos bei der Team-Enthüllung und Startaufstellung anzeigen</label>
 <p>Alle aktiven Spielerinnen der Mannschaft können sich mit Vorname und Geburtsjahr anmelden, auch wenn sie nicht im Spielkader stehen. Bilder und Kader bleiben bis nach dem Quiz gesperrt.</p>
 {missingOutside.length>0&&<div className="ls-coaching-focus"><strong>Geburtsjahr für Anmeldung ergänzen</strong><span>{missingOutside.map(c=>c.name).join(', ')} · nicht im Spielkader, Teilnahme erst nach Ergänzung möglich.</span></div>}
 {missing.length>0&&<div className="login-error"><strong>Vor der Freigabe prüfen:</strong><ul>{[...new Set(missing)].map(m=><li key={m}>{m}</li>)}</ul></div>}
 <label>Hinweis nach dem Quiz<textarea required maxLength={1000} value={form.hint} onChange={e=>setForm(f=>({...f,hint:e.target.value}))}/></label>
 <div className="ls-admin-controls"><h3>Sieben Quizfragen</h3><button type="button" className="btn-edit" disabled={busy} onClick={()=>setForm(f=>({...f,questions:defaultsFor(admin,f.surface).questions}))}>{form.surface==='hall'?'Hallen-Vorschläge':'Draußen-Vorschläge'} laden</button></div>
 {form.questions.map((q,i)=><details className="ls-admin-question" key={i}><summary>{i+1}. {q.topic} · {q.prompt}</summary><label>Trainingsschwerpunkt<input maxLength={70} required value={q.topic} onChange={e=>setQuestion(i,{topic:e.target.value})}/></label><label>Frage<textarea required maxLength={300} value={q.prompt} onChange={e=>setQuestion(i,{prompt:e.target.value})}/></label>{q.options.map((o,j)=><label className="ls-admin-answer" key={j}><input type="radio" aria-label={'Richtige Antwort '+(j+1)} name={'question-'+i} checked={q.correct===j} onChange={()=>setQuestion(i,{correct:j})}/><input aria-label={'Antwort '+(j+1)} required maxLength={180} value={o} onChange={e=>setQuestion(i,{options:q.options.map((v,n)=>n===j?e.target.value:v)})}/></label>)}<label>Erklärung<textarea required maxLength={400} value={q.explanation} onChange={e=>setQuestion(i,{explanation:e.target.value})}/></label></details>)}
 {preview&&<details className="ls-admin-question"><summary>Vorschau der Startaufstellungen mit Jokern</summary><LineupTeams teams={preview} surface={form.surface}/></details>}
 <button type="submit" className="btn-save-players" disabled={busy||!chosen||missing.length>0||form.questions.length!==7}>Show speichern und Freischaltung planen</button>
 </form>
 <hr/><h3>Protokolle und Auswertungen</h3><p>Die Auswertung berücksichtigt für die Trainingsschwerpunkte den jeweils ersten Versuch. Wiederholungen bleiben im Protokoll. Show-, Stimmungs-, Feedback- und Protokolldaten werden nach Ende 30 Tage aufbewahrt.</p>
 <section className="ls-protocol-manager">
 <div className="ls-admin-grid"><label>Veröffentlichung<select value={statsId} disabled={busy} onChange={e=>{setStats(null);setStatsId(e.target.value);setProtocolNotice('');setProtocolError('');setAnonymousReview(null);setAnonymousApproved(false);}}><option value="">Auswählen</option>{admin.history?.map(h=><option key={h.id} value={h.id}>{h.isCurrent?'Aktuell':'Alt'} · {h.surface==='grass'?'Draußen':'Halle'} · {h.title} · {format(h.releaseAt)} · {h.attemptCount??0} Anmeldung(en) · {h.mood?.total??0} Stimm(en) · {(h.teamFeedback?.total??0)+(h.lineupFeedback?.total??0)} Feedback(s)</option>)}</select></label><button type="button" className="btn-edit" disabled={busy||!statsId} onClick={()=>run(()=>readStats(statsId))}>Auswertung laden</button></div>
 {selectedHistory&&<div className="ls-protocol-status"><strong>{selectedHistory.isCurrent?'Aktuelle Veröffentlichung':'Alte Veröffentlichung'}</strong><span className={'ls-tag '+(selectedAttemptCount?'warn':'good')}>{selectedAttemptCount===0?'Protokoll leer':selectedAttemptCount+' Anmeldungen'}</span><div className="ls-admin-controls"><button type="button" className="btn-delete" disabled={busy||selectedHistory.canClear===false} onClick={()=>changeProtocol('clear')}>Protokoll leeren</button>{!selectedHistory.isCurrent&&<button type="button" className="btn-delete" disabled={busy} onClick={()=>changeProtocol('delete')}>Alte Veröffentlichung löschen</button>}</div>{selectedHistory.canClear===false&&<small>Die aktuelle Show ist freigeschaltet. Zum Leeren bitte zuerst pausieren.</small>}</div>}
 {oldCount>0&&<div className="ls-protocol-bulk"><span>{oldCount} ältere {oldCount===1?'Veröffentlichung':'Veröffentlichungen'}</span><button type="button" className="btn-delete" disabled={busy} onClick={()=>changeProtocol('old')}>Alle alten Veröffentlichungen löschen</button></div>}
 {protocolNotice&&<p className="ls-tag good ls-protocol-message" role="status">{protocolNotice}</p>}{protocolError&&<p className="login-error" role="alert">{protocolError}</p>}
 </section>
 {selectedHistory&&<section className="ls-report-export" aria-label="PDF-Auswertung exportieren"><h4>Auswertung als PDF exportieren</h4><div className="ls-admin-controls"><button type="button" className="btn-edit" disabled={busy} onClick={()=>exportReport('summary')}>Kompakte Übersicht</button><button type="button" className="btn-edit" disabled={busy} onClick={()=>exportReport('detail')}>Detailauswertung</button><button type="button" className="btn-save-players" disabled={busy} onClick={()=>exportReport('anonymous')}>Anonymisierte Fassung</button></div><small>Die PDF wird direkt auf deinem Gerät erstellt. Die Detailauswertung enthält Anmeldeprotokolle; die anonymisierte Fassung enthält nur Gesamtwerte und geprüfte Freitexte.</small></section>}
 {anonymousReview&&<section className="ls-report-review"><h4>Freitexte vor der Weitergabe prüfen</h4><p>Bekannte Namen und einige erkennbare persönliche Angaben wurden entfernt. Prüfe bitte auch Hinweise auf Positionen, Ereignisse oder andere Angaben, die eine Spielerin erkennbar machen könnten.</p>
 {anonymousReview.rows.map((r,i)=><div className="ls-report-review-row" key={i}><strong>{r.kind==='lineup'?'Startaufstellung':'Teameinteilung'} · {teamFeedbackOptions.find(o=>o.rating===r.rating)?.label}</strong>{['comment','wish'].map(field=><label key={field}>{field==='comment'?'Kommentar':'Wunsch'}<textarea maxLength={700} value={r[field]} disabled={busy} onChange={e=>{const value=e.target.value;setAnonymousReview(old=>({...old,rows:old.rows.map((row,j)=>j===i?{...row,[field]:value}:row)}));setAnonymousApproved(false);}}/></label>)}</div>)}
 <label className="ls-report-check"><input type="checkbox" checked={anonymousApproved} onChange={e=>setAnonymousApproved(e.target.checked)} disabled={busy}/> Ich habe die Freitexte auf erkennbare persönliche Angaben geprüft.</label>
 <div className="ls-admin-controls"><button type="button" className="btn-save-players" disabled={busy||!anonymousApproved} onClick={exportReviewed}>Anonymisierte PDF exportieren</button><button type="button" className="btn-edit" disabled={busy} onClick={()=>{setAnonymousReview(null);setAnonymousApproved(false);}}>Abbrechen</button></div></section>}
 {selectedHistory&&<><MoodDashboard mood={selectedHistory.mood}/><TeamFeedbackDashboard feedback={selectedHistory.teamFeedback}/><TeamFeedbackDashboard kind="lineup" feedback={selectedHistory.lineupFeedback}/></>}
 {stats&&<><h3>Anmeldeprotokoll und Quiz-Auswertung</h3><StatsDashboard stats={stats}/></>}
 </>}
 </section>;
}
