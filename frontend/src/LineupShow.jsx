import React,{useEffect,useRef,useState} from 'react';
import './LineupShow.css';
const API=(import.meta.env.VITE_API_BASE||(window.location.hostname==='localhost'?'http://localhost:3001':'https://fussball-api.onrender.com')).replace(/\/+$/,'');
const storageKey='squadhq-lineup-show-token';
const dateLabel=v=>new Date(v).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Berlin'});
const remaining=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');};
async function call(path,body){
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),22000);
 try{const response=await fetch(API+'/lineup-show/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:ctrl.signal});const data=await response.json();if(!response.ok)throw Object.assign(new Error(data.error||'Bitte später erneut versuchen.'),{status:response.status});return data;}
 finally{clearTimeout(timeout);}
}
function TeamCard({team,index}){
 const starters=team.lineup.filter(p=>p.role!=='bench'),bench=team.lineup.filter(p=>p.role==='bench');
 return <article className={'ls-team ls-team-'+index}>
  <header><span>Team {index+1}</span><strong>{team.formation} · {team.fieldPlayers}+1</strong></header>
  <div className="ls-pitch" aria-label={'Startaufstellung Team '+(index+1)}>
   <div className="ls-pitch-lines"><div className="ls-mid"/><div className="ls-circle"/><div className="ls-area top"/><div className="ls-area bottom"/></div><span className="ls-attack">ANGRIFF ↑</span>
   {starters.map((p,i)=><div key={i} className={'ls-marker '+(p.role==='keeper'?'keeper':'')} style={{left:p.x+'%',top:p.y+'%'}}><span className="ls-shirt">{p.number||p.position||'⚽'}{p.captain&&<b>C</b>}</span><strong>{p.name}</strong></div>)}
  </div>
  <h3>Wechselspielerinnen</h3><div className="ls-bench">{bench.length?bench.map((p,i)=><span key={i}><b>{p.number||'•'}</b> {p.name}{p.captain?' (C)':''}</span>):<span>Keine Wechselspielerinnen</span>}</div>
 </article>
}
export function LineupTeams({teams}){return <div className="ls-teams">{teams.map((team,index)=><TeamCard key={index} team={team} index={index}/>)}</div>}
export default function LineupShow(){
 const [status,setStatus]=useState(null),[now,setNow]=useState(Date.now()),[token,setToken]=useState(''),[data,setData]=useState(null),[name,setName]=useState(''),[year,setYear]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[choice,setChoice]=useState(null),[feedback,setFeedback]=useState(false),[countdown,setCountdown]=useState(null);
 const offset=useRef(0),revealRunning=useRef(false),restored=useRef(false);
 function reset(){setToken('');setData(null);setChoice(null);setFeedback(false);setCountdown(null);setName('');setYear('');sessionStorage.removeItem(storageKey);}
 async function refresh(){try{const result=await call('status');offset.current=Date.parse(result.serverTime)-Date.now();setStatus(result);setNow(Date.now()+offset.current);if(result.status!=='open'){reset();restored.current=false;}else if(!restored.current){restored.current=true;const saved=sessionStorage.getItem(storageKey);if(saved){try{const s=await call('session',{token:saved});setToken(saved);setData(s);}catch{sessionStorage.removeItem(storageKey);}}}}catch(e){setStatus(null);setError('Die Verbindung zur Mannschaftskader-Show ist gerade nicht verfügbar.');}}
 useEffect(()=>{refresh();const id=setInterval(refresh,10000),tick=setInterval(()=>setNow(Date.now()+offset.current),1000);return()=>{clearInterval(id);clearInterval(tick);};},[]);
 async function run(fn){if(busy)return;setBusy(true);setError('');try{await fn();}catch(e){setError(e.message||'Verbindung fehlgeschlagen.');if(e.status===403){reset();refresh();}else if(e.status===401&&token){reset();}}finally{setBusy(false);}}
 const reveal=()=>run(async()=>{try{setData(await call('reveal',{token}));}finally{setCountdown(null);revealRunning.current=false;}});
 useEffect(()=>{if(countdown===null)return;if(countdown===0){if(!revealRunning.current){revealRunning.current=true;reveal();}return;}const id=setTimeout(()=>setCountdown(c=>Math.max(0,c-1)),1000);return()=>clearTimeout(id);},[countdown]);
 const questionIndex=data?.answers.length||0;
 const index=feedback?questionIndex-1:questionIndex;
 const q=data?.questions[index], last=feedback?data.answers[index]:null;
 return <main className="lineup-show"><div className="ls-shell">
 <header className="ls-brand"><img src="/brand/ballerinas.png" alt="Ballerinas"/><div><span>VfB Werther · Ballerinas</span><strong>Mannschaftskader</strong></div></header>
 {error&&<div className="ls-error" role="alert">{error}</div>}
 {!status?<section className="ls-card"><h1>Aufstellung wird geladen …</h1><button onClick={refresh}>Erneut versuchen</button></section>:status.status==='scheduled'?<section className="ls-card ls-hero"><span className="ls-kicker">Die nächste Aufstellung</span><h1>Gleich geht's los!</h1><p>Freigabe am {dateLabel(status.releaseAt)} Uhr.</p><div className="ls-timer">{remaining(Date.parse(status.releaseAt)-now)}</div><button onClick={refresh}>Neu laden</button></section>:status.status==='closed'?<section className="ls-card ls-hero"><h1>Noch kein Kader freigegeben.</h1><p>Schau später noch einmal vorbei.</p><button onClick={refresh}>Neu laden</button></section>:!data?<section className="ls-card ls-hero"><span className="ls-kicker">{status.title}</span><h1>Bereit, Ballerina?</h1><p>Sieben Fragen, dann erfährst du, wie wir starten.</p><form onSubmit={e=>{e.preventDefault();run(async()=>{const result=await call('login',{name,year});sessionStorage.setItem(storageKey,result.token);setToken(result.token);setData(result);setName('');setYear('');});}}>
 <label>Vorname<input autoComplete="given-name" maxLength={50} required value={name} onChange={e=>{const value=e.target.value,combined=value.match(/^(.+?)\s*(\d{4})$/);if(combined){setName(combined[1].trim());setYear(combined[2]);}else setName(value);}} placeholder="Vorname oder Anmeldecode"/></label>
 <label>Geburtsjahr<input type="text" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required value={year} onChange={e=>setYear(e.target.value.replace(/\D/g,''))} placeholder="JJJJ"/></label>
 <button disabled={busy}>{busy?'Anmelden …':'Los geht’s ⚽'}</button>
 </form></section>:data.revealed?<section className="ls-result"><div className="ls-card ls-hero ls-reveal-head"><span className="ls-kicker">{data.title}</span><h1>Das ist unser Kader!</h1><p>Die Startaufstellungen für das erste Spiel.</p></div><LineupTeams teams={data.teams}/><section className="ls-card ls-hint"><h2>Wichtig fürs Turnier</h2><p>{data.hint}</p></section><button className="ls-secondary" onClick={reset}>Abmelden</button></section>:countdown!==null?<section className="ls-card ls-count"><h1>Die Aufstellung kommt …</h1><div aria-live="polite" className="ls-timer">{countdown||'⚽'}</div></section>:data.complete&&!feedback?<section className="ls-card ls-hero"><span className="ls-kicker">Quiz geschafft</span><h1>Stark gemacht!</h1><p>Du hast {data.answers.filter(a=>a.answer===a.correct).length} von 7 Fragen richtig beantwortet.</p><div className="ls-hint"><h2>Wichtiger Hinweis</h2><p>{data.hint}</p></div><button disabled={busy} onClick={()=>setCountdown(3)}>Startaufstellungen enthüllen</button></section>:q?<section className="ls-card ls-quiz"><div className="ls-quiz-top"><span>Frage {index+1} von 7</span><span>{q.topic}</span></div><div className="ls-progress"><div style={{width:((index+1)/7*100)+'%'}}/></div><h1>{q.prompt}</h1><div className="ls-options">{q.options.map((o,i)=><button type="button" disabled={busy||feedback} aria-pressed={choice===i} key={i} className={feedback?(i===last.correct?'correct':i===last.answer?'wrong':''):choice===i?'selected':''} onClick={()=>setChoice(i)}><b>{String.fromCharCode(65+i)}</b><span>{o}</span></button>)}</div>
 {feedback?<><div className="ls-hint"><strong>{last.answer===last.correct?'Genau richtig!':'Merke dir:'}</strong><p>{last.explanation}</p></div><button onClick={()=>{setChoice(null);setFeedback(false);}}>Weiter</button></>:<button disabled={choice===null||busy} onClick={()=>run(async()=>{setData(await call('answer',{token,index,answer:choice}));setFeedback(true);})}>{busy?'Speichern …':'Antwort bestätigen'}</button>}
 </section>:null}
 <footer>Gemeinsam spielen. Gemeinsam besser werden.</footer>
 </div></main>;
}
