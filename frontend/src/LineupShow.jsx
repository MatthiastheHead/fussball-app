import React,{useCallback,useEffect,useRef,useState} from 'react';
import './LineupShow.css';
import LineupMood from './LineupMood.jsx';
import LineupTeamFeedback from './LineupTeamFeedback.jsx';
import {countdownParts,halfPitchCoordinates,canViewReleaseCountdown} from './lineupShowDisplay.js';
import {navigateSafely,scrollToTop} from './navigation.js';
const API=(import.meta.env.VITE_API_BASE||(window.location.hostname==='localhost'?'http://localhost:3001':'https://fussball-api.onrender.com')).replace(/\/+$/,'');
const storageKey='squadhq-lineup-show-token';
const finishedKey='squadhq-lineup-show-finished';
const dateLabel=v=>new Date(v).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Berlin'});
export function ReleaseCountdown({releaseAt,now,compact=false}){
 const parts=countdownParts(Date.parse(releaseAt)-now);
 return <div className={'ls-release-clock'+(compact?' compact':'')} role="timer" aria-label="Restzeit bis zur Freischaltung">{parts.map(({label,value})=><div className="ls-release-unit" key={label}><strong>{String(value).padStart(2,'0')}</strong><span>{label}</span></div>)}</div>;
}
async function call(path,body){
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),22000);
 try{const response=await fetch(API+'/lineup-show/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:ctrl.signal});const data=await response.json();if(!response.ok)throw Object.assign(new Error(data.error||'Bitte später erneut versuchen.'),{status:response.status,data});return data;}
 finally{clearTimeout(timeout);}
}
const submitMood=body=>call('mood',body);
const blockCopy=e=>e.preventDefault();
const privacyEvents={onContextMenu:blockCopy,onCopy:blockCopy,onDragStart:blockCopy};
function Portrait({player,className=''}) {
 const [failed,setFailed]=useState(false);
 const photo=typeof player.photo==='string'&&/^data:image\/(jpeg|png);base64,/.test(player.photo)?player.photo:'';
 return photo&&!failed?<img className={'ls-portrait '+className} src={photo} alt="" draggable="false" decoding="async" onError={()=>setFailed(true)}/>:<span className={'ls-portrait ls-portrait-fallback '+className} aria-hidden="true">{String(player.name||'?').slice(0,1).toUpperCase()}</span>;
}
const teamTitle=(index,total,surface)=>surface==='grass'?'VfB Werther':total===1?'Mannschaft':'Team '+(index+1);
function TeamCard({team,index,total,surface}){
 const starters=team.lineup.filter(p=>p.role!=='bench'),bench=team.lineup.filter(p=>p.role==='bench');
 const label=teamTitle(index,total,surface);
 return <article className={'ls-team ls-team-'+index}>
  <header><span>{label}</span><strong>{team.formation.replaceAll('-',':')} · {team.fieldPlayers}+1</strong></header>
  <div className={'ls-pitch ls-half-pitch '+(surface==='grass'?'ls-grass':'ls-hall')} aria-label={'Startaufstellung '+label+' auf einer Spielfeldhälfte'}>
   <div className="ls-pitch-lines" aria-hidden="true"><div className="ls-half-circle"/><div className="ls-area bottom"/><div className="ls-goal"/><div className="ls-penalty-dot"/></div><span className="ls-attack">↑ ANGRIFF</span>
   {starters.map((p,i)=><div key={i} className={'ls-marker '+(p.role==='keeper'?'keeper':'')} style={{...halfPitchCoordinates(p),'--ls-delay':(i*100+100)+'ms'}}><span className="ls-shirt ls-shirt-photo"><Portrait player={p}/><small>{p.number||p.position||'⚽'}</small>{p.captain&&<b>C</b>}</span><strong>{p.name}</strong></div>)}
  </div>
  <h3>🃏 Joker</h3><div className="ls-bench">{bench.length?bench.map((p,i)=><span className="ls-joker" key={i}><Portrait player={p}/><span><b>{p.number?'#'+p.number+' ':''}</b>{p.name}{p.captain?' (C)':''}</span></span>):<span>Keine Joker eingeteilt</span>}</div>
 </article>
}
export function LineupTeams({teams,surface='hall'}){return <div className={'ls-teams '+(teams.length===1?'ls-one-team':'')}>{teams.map((team,index)=><TeamCard key={index} team={team} index={index} total={teams.length} surface={surface}/>)}</div>}
export function RosterReveal({rosters,surface='hall'}){return <div className={'ls-roster-grid '+(rosters.length===1?'ls-one-team':'')}>{rosters.map((team,i)=><article className={'ls-roster-team ls-team-'+i} key={i} style={{'--ls-team-delay':(i*1400)+'ms'}}><header><span>{teamTitle(i,rosters.length,surface)}</span><small>{team.players.length} im Kader</small></header><div className="ls-roster-players">{team.players.map((p,j)=><div key={j} className="ls-roster-player" style={{'--ls-delay':(i*1400+j*110+150)+'ms'}}><Portrait player={p}/><div><strong>{p.name}</strong>{p.number&&<small>#{p.number}</small>}</div></div>)}</div></article>)}</div>}
export default function LineupShow(){
 const [status,setStatus]=useState(null),[now,setNow]=useState(Date.now()),[token,setToken]=useState(''),[data,setData]=useState(null),[name,setName]=useState(''),[year,setYear]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[choice,setChoice]=useState(null),[feedback,setFeedback]=useState(false),[countdown,setCountdown]=useState(null);
 const offset=useRef(0),revealRunning=useRef(false),restored=useRef(false),statusRef=useRef(null),refreshing=useRef(false),lastRefresh=useRef(0);
 const [connectionError,setConnectionError]=useState('');
 const [finished,setFinished]=useState(false);
 const [votedPollId,setVotedPollId]=useState('');
 const releaseRef=useRef(null),scrollRelease=useRef(false);
 const onVoteConfirmed=useCallback((pollId,scroll=false)=>{if(scroll)scrollRelease.current=true;setVotedPollId(pollId);},[]);
 useEffect(()=>{if(scrollRelease.current&&releaseRef.current){scrollRelease.current=false;releaseRef.current.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});}},[votedPollId]);
 function reset(){setToken('');setData(null);setChoice(null);setFeedback(false);setCountdown(null);setName('');setYear('');setFinished(false);sessionStorage.removeItem(storageKey);sessionStorage.removeItem(finishedKey);}
 async function refresh(){
  if(refreshing.current)return;
  refreshing.current=true;lastRefresh.current=Date.now();
  try{const result=await call('status');offset.current=Date.parse(result.serverTime)-Date.now();statusRef.current=result;setStatus(result);setNow(Date.now()+offset.current);setConnectionError('');if(result.status!=='open'){reset();restored.current=false;}else if(!restored.current){restored.current=true;const saved=sessionStorage.getItem(storageKey);if(saved){try{const s=await call('session',{token:saved});setToken(saved);setData(s);setFinished(s.revealed&&sessionStorage.getItem(finishedKey)===saved);}catch{sessionStorage.removeItem(storageKey);}}}}
  catch(e){if(statusRef.current?.status!=='scheduled'){statusRef.current=null;setStatus(null);}setConnectionError('Verbindung kurz unterbrochen. Freigabe wird automatisch erneut geprüft.');}
  finally{refreshing.current=false;}
 }
 useEffect(()=>{
  const tick=()=>{const t=Date.now()+offset.current;setNow(t);const s=statusRef.current;const boundary=s?.status==='scheduled'?s.releaseAt:s?.status==='open'?s.closeAt:null;if(boundary&&t>=Date.parse(boundary)&&Date.now()-lastRefresh.current>=1500)refresh();};
  const wake=()=>{if(document.visibilityState==='visible'){tick();refresh();}};
  refresh();const id=setInterval(refresh,10000),timer=setInterval(tick,250);
  const conceal=()=>document.documentElement.classList.toggle('ls-privacy-hidden',document.visibilityState==='hidden');
  const pageHide=()=>document.documentElement.classList.add('ls-privacy-hidden');
  conceal();document.addEventListener('visibilitychange',wake);document.addEventListener('visibilitychange',conceal);window.addEventListener('focus',wake);window.addEventListener('pagehide',pageHide);window.addEventListener('pageshow',conceal);
  return()=>{clearInterval(id);clearInterval(timer);document.removeEventListener('visibilitychange',wake);document.removeEventListener('visibilitychange',conceal);window.removeEventListener('focus',wake);window.removeEventListener('pagehide',pageHide);window.removeEventListener('pageshow',conceal);document.documentElement.classList.remove('ls-privacy-hidden');};
 },[]);
 async function run(fn){if(busy)return false;setBusy(true);setError('');try{await fn();return true;}catch(e){setError(e.message||'Verbindung fehlgeschlagen.');if(e.status===403){reset();refresh();}else if(e.status===401&&token){reset();}return false;}finally{setBusy(false);}}
 const saveTeamFeedback=payload=>run(async()=>{const r=await call('team-feedback',{token,...payload});setData(d=>d?{...d,teamFeedback:r.teamFeedback}:d);});
 const endShow=()=>{setFinished(true);sessionStorage.setItem(finishedKey,token);scrollToTop();};
 const saveLineupFeedback=payload=>run(async()=>{const r=await call('lineup-feedback',{token,...payload});setData(d=>d?{...d,lineupFeedback:r.lineupFeedback}:d);endShow();});
 const beginReveal=kind=>setCountdown({kind,value:kind==='teams'?5:4});
 const reveal=kind=>run(async()=>{try{setData(await call(kind==='teams'?'reveal':'lineup',{token}));}finally{setCountdown(null);revealRunning.current=false;}});
 useEffect(()=>{if(countdown===null)return;if(countdown.value===0){if(!revealRunning.current){revealRunning.current=true;reveal(countdown.kind);}return;}const id=setTimeout(()=>setCountdown(c=>c?{...c,value:Math.max(0,c.value-1)}:null),1000);return()=>clearTimeout(id);},[countdown]);
 const goPublicHome=()=>navigateSafely({busy,dirty:!!data&&!data.complete&&!data.revealed,confirmDiscard:()=>window.confirm('Zur Anmeldung zurück? Die bisherigen Antworten bleiben im Trainerprotokoll gespeichert.')},()=>{reset();setError('');scrollToTop();});
 const questionIndex=data?.answers.length||0;
 const index=feedback?questionIndex-1:questionIndex;
 const q=data?.questions[index], last=feedback?data.answers[index]:null;
 return <main className="lineup-show"><div className="ls-shell">
 <header className="ls-brand ls-nav"><button type="button" className="ls-logo-home" aria-label="Zur Mannschaftskader-Startseite" onClick={goPublicHome} disabled={busy}><img src="/brand/ballerinas.png" alt="Ballerinas"/><div><span>VfB Werther · Ballerinas</span><strong>Mannschaftskader</strong></div></button>{data&&<button type="button" className="ls-nav-back" onClick={goPublicHome} disabled={busy}>‹ Zurück</button>}</header>
 {(error||connectionError)&&<div className="ls-error" role="alert">{error||connectionError}</div>}
 {!status?<section className="ls-card"><h1>Aufstellung wird geladen …</h1><button onClick={refresh}>Erneut versuchen</button></section>:status.status==='scheduled'?<section className="ls-card ls-hero ls-scheduled"><span className="ls-kicker">Die nächste Aufstellung</span><h1>Gleich geht's los!</h1>{status.mood&&<LineupMood key={status.mood.pollId} mood={status.mood} submitVote={submitMood} onVoteConfirmed={onVoteConfirmed}/>} {canViewReleaseCountdown(status,votedPollId)&&<div className="ls-scheduled-release" ref={releaseRef}><h2 className="ls-release-teaser">Nicht mehr lange … dann erfährst du, wie wir aufgestellt sind! ⚽</h2><p>Freigabe am {dateLabel(status.releaseAt)} Uhr.</p><ReleaseCountdown releaseAt={status.releaseAt} now={now}/><p className="ls-clock-note">{now>=Date.parse(status.releaseAt)?'Die Freischaltung wird geprüft …':'Die Anmeldung öffnet automatisch bei null.'}</p></div>}<button onClick={refresh}>Neu laden</button></section>:status.status==='closed'?<section className="ls-card ls-hero"><h1>Noch kein Kader freigegeben.</h1><p>Schau später noch einmal vorbei.</p><button onClick={refresh}>Neu laden</button></section>:!data?<section className="ls-card ls-hero"><span className="ls-kicker">{status.title}</span><h1>Bereit, Ballerina?</h1><p>Alle Spielerinnen der Mannschaft können mitmachen. Sieben Fragen, dann erfährst du, wie wir starten.</p><form onSubmit={e=>{e.preventDefault();run(async()=>{const result=await call('login',{name,year});sessionStorage.removeItem(finishedKey);setFinished(false);sessionStorage.setItem(storageKey,result.token);setToken(result.token);setData(result);setName('');setYear('');});}}>
 <label>Vorname<input autoComplete="given-name" maxLength={50} required value={name} onChange={e=>{const value=e.target.value,combined=value.match(/^(.+?)\s*(\d{4})$/);if(combined){setName(combined[1].trim());setYear(combined[2]);}else setName(value);}} placeholder="Vorname oder Anmeldecode"/></label>
 <label>Geburtsjahr<input type="text" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required value={year} onChange={e=>setYear(e.target.value.replace(/\D/g,''))} placeholder="JJJJ"/></label>
 <button disabled={busy}>{busy?'Anmelden …':'Los geht’s ⚽'}</button>
 </form></section>:data.revealed&&finished?<section className="ls-card ls-hero ls-finale"><span className="ls-kicker">Show geschafft</span><div className="ls-finale-ball" aria-hidden="true">⚽</div><h1>Bis zum nächsten Spiel, Ballerina!</h1><p>{data.lineupFeedback?'Danke für deine ehrliche Rückmeldung.':'Danke, dass du dabei warst.'} Gemeinsam geben wir alles auf dem Platz!</p><button type="button" onClick={()=>{reset();scrollToTop();}}>Zur Anmeldung</button></section>:data.revealed?<section className="ls-result ls-protected" {...privacyEvents}><div className="ls-card ls-hero ls-reveal-head"><span className="ls-kicker">{data.title}</span><h1>Die Startaufstellung!</h1><p>{data.surface==='grass'?'So starten wir ins Spiel.':'So starten wir ins erste Spiel.'}</p><small className="ls-private-reminder">Nur für unsere Mannschaft. Bitte keine Bildschirmfotos oder Weitergabe.</small></div><LineupTeams teams={data.teams} surface={data.surface}/><section className="ls-card ls-hint"><h2>Wichtig fürs Spiel</h2><p>{data.hint}</p></section><LineupTeamFeedback key="startaufstellung" kind="lineup" saved={data.lineupFeedback} busy={busy} onSave={saveLineupFeedback} surface={data.surface}/><button type="button" className="ls-secondary" disabled={busy} onClick={endShow}>{data.lineupFeedback?'Show beenden':'Ohne weiteres Feedback beenden'}</button></section>:countdown!==null?<section className="ls-card ls-count ls-cinematic"><span className="ls-kicker">{countdown.kind==='teams'?'TEAM-ENTHÜLLUNG':'STARTAUFSTELLUNG'}</span><h1>{countdown.kind==='teams'?'Wer spielt mit wem?':'Wer startet?'} </h1><div aria-live="polite" className="ls-timer" key={countdown.value}>{countdown.value||'⚽'}</div><div className="ls-count-pulse" aria-hidden="true"/><p>{countdown.kind==='teams'?'Die Startaufstellung siehst du ganz am Ende! ⚽':'Jetzt kommen die Positionen und Joker …'}</p></section>:data.teamsShown?<section className="ls-result ls-protected" {...privacyEvents}><div className="ls-card ls-hero ls-reveal-head"><span className="ls-kicker">{data.title}</span><h1>{data.surface==='grass'?'Unser Kader!':'Das sind die Teams!'}</h1><p>{data.surface==='grass'?'Diese Spielerinnen sind dabei.':'Diese Spielerinnen spielen zusammen.'}</p><small className="ls-private-reminder">Nur für unsere Mannschaft. Bitte keine Bildschirmfotos oder Weitergabe.</small></div><RosterReveal rosters={data.rosters} surface={data.surface}/><LineupTeamFeedback saved={data.teamFeedback} busy={busy} onSave={saveTeamFeedback} surface={data.surface}/><section className="ls-card ls-hero ls-next-stage"><h2>Aber wer steht beim Anpfiff auf dem Feld?</h2><p>Die Positionen sind noch geheim. Danach kannst du auch zur Startaufstellung deine Meinung abgeben.</p><button disabled={busy} onClick={()=>beginReveal('lineup')}>Startaufstellung enthüllen ⚽</button></section></section>:data.complete&&!feedback?<section className="ls-card ls-hero"><span className="ls-kicker">Quiz geschafft</span><h1>Stark gemacht!</h1><p>Du hast {data.answers.filter(a=>a.answer===a.correct).length} von 7 Fragen richtig beantwortet.</p><div className="ls-hint"><h2>Wichtiger Hinweis</h2><p>{data.hint}</p></div><p className="ls-trainer-note"><strong>Der Kader ist eine Trainerentscheidung und steht nicht zur Diskussion.</strong><span>Bitte keine Bildschirmfotos machen oder den Kader weitergeben.</span></p><div className="ls-feedback-notice"><strong>Deine Meinung zählt! 💬</strong><span>Nachdem du die Teams gesehen hast, kannst du sagen, wie zufrieden du mit der Einteilung bist, und Wünsche fürs nächste Mal äußern. Die heutige Einteilung bleibt bestehen.</span></div><button disabled={busy} onClick={()=>beginReveal('teams')}>{data.surface==='grass'?'Kader enthüllen':'Teams enthüllen'} ⚽</button></section>:q?<section className="ls-card ls-quiz"><div className="ls-quiz-top"><span>Frage {index+1} von 7</span><span>{q.topic}</span></div><div className="ls-progress"><div style={{width:((index+1)/7*100)+'%'}}/></div><h1>{q.prompt}</h1><div className="ls-options">{q.options.map((o,i)=><button type="button" disabled={busy||feedback} aria-pressed={choice===i} key={i} className={feedback?(i===last.correct?'correct':i===last.answer?'wrong':''):choice===i?'selected':''} onClick={()=>setChoice(i)}><b>{String.fromCharCode(65+i)}</b><span>{o}</span></button>)}</div>
 {feedback?<><div className="ls-hint"><strong>{last.answer===last.correct?'Genau richtig!':'Merke dir:'}</strong><p>{last.explanation}</p></div><button onClick={()=>{setChoice(null);setFeedback(false);}}>Weiter</button></>:<button disabled={choice===null||busy} onClick={()=>run(async()=>{setData(await call('answer',{token,index,answer:choice}));setFeedback(true);})}>{busy?'Speichern …':'Antwort bestätigen'}</button>}
 </section>:null}
 <footer>Gemeinsam spielen. Gemeinsam besser werden.</footer>
 </div></main>;
}
