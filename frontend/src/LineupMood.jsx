import React,{memo,useEffect,useRef,useState} from 'react';
import {moodOptions as options} from './lineupMoodOptions.js';
const key='squadhq-waiting-mood-v1';
function loadVote(pollId){
 try{
  const saved=JSON.parse(localStorage.getItem(key)||'null');
  if(saved?.pollId===pollId&&/^[a-f0-9]{32}$/.test(saved.voter)&& (saved.level===null||Number.isInteger(saved.level)&&saved.level>=0&&saved.level<5))return saved;
 }catch{}
 return {pollId,voter:'',level:null};
}
function storeVote(vote){try{localStorage.setItem(key,JSON.stringify(vote));}catch{}}
function voterId(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');}
function dominant(counts,total){
 if(!total)return 'Noch keine Stimmen';
 const high=Math.max(...counts),top=counts.flatMap((n,i)=>n===high?[i]:[]);
 return top.length===1?options[top[0]].emoji+' '+options[top[0]].label:'Bunt gemischte Stimmung!';
}
export default memo(function LineupMood({mood,submitVote,onVoteConfirmed}){
 const saved=useRef(loadVote(mood.pollId)),sending=useRef(false);
 const [selected,setSelected]=useState(saved.current.level),[pending,setPending]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(mood);
 const apply=next=>setResult(prev=>next.revision>=prev.revision?next:prev);
 useEffect(()=>{apply(mood);},[mood]);
 useEffect(()=>{if(selected!==null)onVoteConfirmed?.(mood.pollId);},[selected,mood.pollId,onVoteConfirmed]);
 useEffect(()=>{
  const sync=e=>{if(e.key===key){const fresh=loadVote(mood.pollId);if(fresh.voter){saved.current=fresh;setSelected(fresh.level);}}};
  window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);
 },[mood.pollId]);
 async function vote(level){
  if(sending.current||saved.current.level!==null)return;
  sending.current=true;setPending(true);setError('');
  try{
   if(!saved.current.voter){const fresh=loadVote(mood.pollId);if(fresh.voter)saved.current=fresh;}
   if(saved.current.level!==null){setSelected(saved.current.level);return;}
   if(!saved.current.voter){saved.current={pollId:mood.pollId,voter:voterId(),level:null};storeVote(saved.current);}
   const next=await submitVote({pollId:mood.pollId,voter:saved.current.voter,level});
   if(next.pollId!==mood.pollId)throw new Error('Die Abstimmung wurde geändert.');
   const accepted=Number.isInteger(next.selectedLevel)?next.selectedLevel:level;
   saved.current={...saved.current,level:accepted};storeVote(saved.current);
   setSelected(accepted);apply(next);onVoteConfirmed?.(mood.pollId,true);
  }catch(e){
   const prior=e.data;
   if(prior?.pollId===mood.pollId&&Number.isInteger(prior.selectedLevel)&&prior.selectedLevel>=0&&prior.selectedLevel<5){saved.current={...saved.current,level:prior.selectedLevel};storeVote(saved.current);setSelected(prior.selectedLevel);apply(prior);onVoteConfirmed?.(mood.pollId,true);}
   else setError(e.message||'Stimme konnte nicht gespeichert werden. Versuche es erneut.');
  }
  finally{sending.current=false;setPending(false);}
 }
 const {counts,total}=result;
 return <section className="ls-mood" aria-labelledby="ls-mood-title">
  <div className="ls-mood-intro"><h2 id="ls-mood-title">Wie gespannt bist du?</h2><p>{selected===null?'Stimme ab, um den Countdown zu sehen. Deine Stimme ist endgültig!':'Deine Stimme ist gespeichert.'}</p></div>
  <div className="ls-mood-options" role="group" aria-label="Deine Spannung">
   {options.map((opt,i)=><button type="button" key={i} style={{'--mood-color':opt.color}} className={'ls-mood-option'+(selected===i?' picked':'')} aria-label={opt.label+' · '+counts[i]+' Stimmen'} aria-pressed={selected===i} disabled={pending||selected!==null} onClick={()=>vote(i)} title={opt.label}>
    <span className="ls-mood-emoji" aria-hidden="true">{opt.emoji}</span><span className="ls-mood-label">{opt.label}</span><strong>{total?Math.round(counts[i]/total*100):0}%</strong>
   </button>)}
  </div>
  <div className="ls-mood-result">
   <div className="ls-mood-result-head"><span className="ls-mood-live"><i/> Team-Tendenz</span><span>{total} {total===1?'Stimme':'Stimmen'}</span></div>
   <div className="ls-mood-meter" role="img" aria-label={options.map((opt,i)=>opt.label+': '+counts[i]+' Stimmen').join(', ')}>{total>0&&options.map((opt,i)=>counts[i]>0?<div key={i} style={{width:counts[i]/total*100+'%',background:opt.color}}/>:null)}</div>
   <strong className="ls-mood-trend" aria-live="polite">{dominant(counts,total)}</strong>
   <small>{pending?'Deine Stimme wird gespeichert …':selected===null?'Stimme anonym ab. Die Stimmung aktualisiert sich automatisch.':'Deine Stimme ist gespeichert und kann nicht mehr geändert werden.'}</small>
   {error&&<p className="ls-mood-error" role="alert">{error}</p>}
  </div>
 </section>;
});
