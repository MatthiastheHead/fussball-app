import {moodOptions} from './lineupMoodOptions.js';
import {teamFeedbackOptions} from './lineupTeamFeedbackOptions.js';
const num=v=>Number.isFinite(Number(v))&&Number(v)>=0?Number(v):0;
const text=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim();
const percent=(n,total)=>total?Math.round(n/total*100)+' %':'–';
const countPct=(n,total)=>total?`${n} (${percent(n,total)})`:`${n} (–)`;
const stamp=v=>v&&!Number.isNaN(+new Date(v))?new Date(v).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Berlin'}):'–';
const feedbackLabel=rating=>teamFeedbackOptions.find(o=>o.rating===rating)?.label||'–';
const sectionLabel=kind=>kind==='lineup'?'Startaufstellung':'Teameinteilung';
const feedbacks=stats=>[['team',stats.teamFeedback||{}],['lineup',stats.lineupFeedback||{}]];
const escapeRegex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

export function redactFeedbackText(value,stats){
 let result=text(value);
 const people=[...(stats.people||[]),...(stats.trainers||[]),...(stats.show?.teams||[]).flatMap(t=>t.lineup||[])];
 const names=[...new Set(people.flatMap(p=>{const name=text(p.name);return name?[name,...name.split(/[\s-]+/u)]:[];}).filter(n=>n.length>=2))].sort((a,b)=>b.length-a.length);
 result=result
  .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu,'[Kontakt entfernt]')
  .replace(/https?:\/\/[^\s]+/giu,'[Link entfernt]')
  .replace(/(?<!\d)(?:\+\d{1,3}[\s()/.-]*|0)(?:\d[\s()/.-]*){6,14}\d(?!\d)/g,'[Kontakt entfernt]')
  .replace(/\b(?:\d{1,2}[.\/-]\d{1,2}[.\/-](?:19|20)?\d{2}|(?:19|20)\d{2}-\d{1,2}-\d{1,2})\b/g,'[Datum entfernt]')
  .replace(/\b(?:19|20)\d{2}\b/g,'[Jahr entfernt]')
  .replace(/(?:Rückennummer|Trikotnummer|\bNr\.?|#)\s*\d{1,3}\b/giu,'[Nummer entfernt]');
 if(names.length)result=result.replace(new RegExp('(?<![\\p{L}\\p{N}])(?:'+names.map(escapeRegex).join('|')+')(?![\\p{L}\\p{N}])','giu'),'[Name entfernt]');
 return result;
}
export function prepareAnonymousTexts(stats){
 return feedbacks(stats).flatMap(([kind,data])=>(data.responses||[]).filter(r=>text(r.comment)||text(r.wish)).map(r=>({kind,rating:r.rating,comment:redactFeedbackText(r.comment,stats),wish:redactFeedbackText(r.wish,stats)})));
}
export function lineupReportFilename(mode='summary'){
 return 'SquadHQ-Kader-Auswertung-'+({summary:'Uebersicht',detail:'Detail',anonymous:'Anonymisiert'}[mode]||'Uebersicht')+'.pdf';
}
export function createLineupReportModel(stats,mode='summary',reviewedTexts){
 if(!['summary','detail','anonymous'].includes(mode))throw new Error('Unbekannter Auswertungstyp.');
 const anonymous=mode==='anonymous',detail=mode==='detail',people=stats.people||[],trainers=stats.trainers||[],qs=stats.questionStats||[],questions=stats.show?.questions||[];
 const mood=stats.mood||{},team=stats.teamFeedback||{},lineup=stats.lineupFeedback||{};
 const answered=qs.reduce((n,q)=>n+num(q.answered),0),correct=qs.reduce((n,q)=>n+num(q.correct),0);
 const total=people.length,teamsSeen=people.filter(p=>(p.attempts||[]).some(a=>a.teamsShownAt||a.revealedAt)).length;
 const statsRows=[
  ['Spielerinnen angemeldet',`${num(stats.participants)} / ${total}`],
  ['Quiz abgeschlossen',`${num(stats.completed)} / ${total}`],
  ['Teams angesehen',`${teamsSeen} / ${total}`],
  ['Startaufstellung angesehen',`${num(stats.revealed)} / ${total}`],
  ['Richtige Quizantworten (Erstversuch)',`${correct} / ${answered} (${percent(correct,answered)})`],
  ['Spannungsabfrage (Browser-Stimmen)',String(num(mood.total))],
  ['Feedback Teams / Startaufstellung',`${num(team.total)} / ${num(lineup.total)}`]
 ];
 const surveyRows=teamFeedbackOptions.map((option,i)=>{
  const moodIndex=4-i,feedbackIndex=option.rating-1;
  return [moodOptions[moodIndex].label,countPct(num(mood.counts?.[moodIndex]),num(mood.total)),option.label,countPct(num(team.counts?.[feedbackIndex]),num(team.total)),countPct(num(lineup.counts?.[feedbackIndex]),num(lineup.total))];
 });
 const quizRows=qs.map((q,i)=>[anonymous?`Frage ${i+1}`:`${i+1}. ${text(q.topic)}`,String(num(q.answered)),String(num(q.correct)),percent(num(q.correct),num(q.answered))]);
 const distributions=qs.flatMap((q,i)=>(q.options||[]).map((count,j)=>[anonymous?`Frage ${i+1}`:`${i+1}. ${text(q.topic)}`,anonymous?`Option ${String.fromCharCode(65+j)}`:`${String.fromCharCode(65+j)} · ${text(questions[i]?.options?.[j])}`,String(num(count)),questions[i]?.correct===j?'Richtig':'–']));
 const model={
  mode,title:{summary:'Kompakte Übersicht',detail:'Detailauswertung',anonymous:'Anonymisierte Auswertung'}[mode],
  subtitle:anonymous?'Ohne Namen, Anmeldezeiten, Kaderdaten und Quiz-Freitexte. Rückmeldungen vor Export geprüft.':`${text(stats.show?.title)||'Mannschaftskader'} · ${text(stats.show?.date)||'–'} · ${stats.show?.surface==='grass'?'Draußen':'Halle'}`,
  statsRows,surveyRows,quizRows,
  feedbackCounts:feedbacks(stats).map(([kind,data])=>[sectionLabel(kind),String(num(data.commentCount)),String(num(data.wishCount))]),
  ...(mode!=='summary'?{distributions}:{})
 };
 if(detail){
  model.feedbackTexts=feedbacks(stats).flatMap(([kind,data])=>(data.responses||[]).filter(r=>text(r.comment)||text(r.wish)).map(r=>[sectionLabel(kind),feedbackLabel(r.rating),text(r.comment)||'–',text(r.wish)||'–']));
  model.trainerFeedback=feedbacks(stats).flatMap(([kind,data])=>(data.trainerResponses||[]).map(r=>[sectionLabel(kind),feedbackLabel(r.rating),text(r.comment)||'–',text(r.wish)||'–']));
  function logs(group){
   return group.flatMap(p=>{
    const attempts=p.attempts||[];
    return attempts.length?attempts.map((a,i)=>[text(p.name),p.inSquad===false?'Nicht im Spielkader':p.inSquad===true?'Im Spielkader':'Trainer',String(attempts.length-i),stamp(a.loggedInAt),stamp(a.teamsShownAt||a.revealedAt),stamp(a.revealedAt),`${num(a.correct)}/${a.answers?.length||0}`]):[[text(p.name),p.inSquad===false?'Nicht im Spielkader':'Im Spielkader','–','–','–','–','–']];
   });
  }
  function answers(group){
   return group.flatMap(p=>(p.attempts||[]).flatMap((a,i)=>(a.answers||[]).map((v,j)=>[text(p.name),String(p.attempts.length-i),String(j+1),text(questions[j]?.options?.[v])||`Option ${String.fromCharCode(65+v)}`,v===questions[j]?.correct?'Richtig':'Falsch',stamp(a.answeredAt?.[j])])));
  }
  model.logs=logs(people);model.answers=answers(people);model.trainerLogs=logs(trainers);model.trainerAnswers=answers(trainers);
 }else if(anonymous){
  const original=prepareAnonymousTexts(stats);
  if(original.length&&(!Array.isArray(reviewedTexts)||reviewedTexts.length!==original.length))throw new Error('Bitte die anonymisierten Freitexte vor dem Export prüfen.');
  model.feedbackTexts=(reviewedTexts||[]).map((r,i)=>{
   const source=original[i];if(!source)throw new Error('Ungültige Freitextprüfung.');
   return [sectionLabel(source.kind),feedbackLabel(source.rating),redactFeedbackText(r.comment,stats)||'–',redactFeedbackText(r.wish,stats)||'–'];
  });
 }
 return model;
}
