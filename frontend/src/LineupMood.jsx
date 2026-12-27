import React,{memo,useEffect,useRef,useState} from 'react';
const options=[
 {emoji:'😌',label:'Ruhig',detail:'Ganz entspannt',color:'#7eb9df'},
 {emoji:'🙂',label:'Neugierig',detail:'Ein bisschen neugierig',color:'#75d3c7'},
 {emoji:'😃',label:'Gespannt',detail:'Schon richtig gespannt',color:'#a7df75'},
 {emoji:'🤩',label:'Mega!',detail:'Mega gespannt',color:'#ffc46c'},
 {emoji:'🥳',label:'Wow!',detail:'Kann’s kaum erwarten',color:'#f59bd5'}
];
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
 return top.length===1?options[top[0]].emoji+' '+options[top[0]].detail:'Bunt gemischte Stimmung!';
}
export default memo(function LineupMood({mood,submitVote}){
 const saved=useRef(loadVote(mood.pollId)),sending=useRef(false);
 const [selected,setSelected]=useState(saved.current.level),[pending,setPending]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(mood);
 const apply=next=>setResult(prev=>next.revision>=prev.revision?next:prev);
 useEffect(()=>{apply(mood);},[mood]);
 useEffect(()=>{
  const sync=e=>{if(e.key===key){const fresh=loadVote(mood.pollId);if(fresh.voter){saved.current=fresh;setSelected(fresh.level);}}};
  window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);
 },[mood.pollId]);
 async function vote(level){
  if(sending.current)return;
  sending.current=true;setPending(true);setError('');
  try{
   if(!saved.current.voter){const fresh=loadVote(mood.pollId);if(fresh.voter)saved.current=fresh;}
   if(!saved.current.voter){saved.current={pollId:mood.pollId,voter:voterId(),level:null};storeVote(saved.current);}
   const next=await submitVote({pollId:mood.pollId,voter:saved.current.voter,level});
   if(next.pollId!==mood.pollId)throw new Error('Die Abstimmung wurde geändert.');
   saved.current={...saved.current,level};storeVote(saved.current);
   setSelected(level);apply(next);
  }catch(e){setError(e.message||'Stimme konnte nicht gespeichert werden. Versuche es erneut.');}
  finally{sending.current=false;setPending(false);}
 }
 const {counts,total}=result;
 return <section className="ls-mood" aria-labelledby="ls-mood-title">
  <div className="ls-mood-intro"><h2 id="ls-mood-title">Wie gespannt bist du?</h2><p>Tippe auf deinen Smiley!</p></div>
  <div className="ls-mood-options" role="group" aria-label="Deine Spannung">
   {options.map((opt,i)=><button type="button" key={i} style={{'--mood-color':opt.color}} className={'ls-mood-option'+(selected===i?' picked':'')} aria-label={opt.detail+' · '+counts[i]+' Stimmen'} aria-pressed={selected===i} disabled={pending} onClick={()=>vote(i)} title={opt.detail}>
    <span className="ls-mood-emoji" aria-hidden="true">{opt.emoji}</span><span className="ls-mood-label">{opt.label}</span><strong>{total?Math.round(counts[i]/total*100):0}%</strong>
   </button>)}
  </div>
  <div className="ls-mood-result">
   <div className="ls-mood-result-head"><span className="ls-mood-live"><i/> Team-Tendenz</span><span>{total} {total===1?'Stimme':'Stimmen'}</span></div>
   <div className="ls-mood-meter" role="img" aria-label={options.map((opt,i)=>opt.detail+': '+counts[i]+' Stimmen').join(', ')}>{total>0&&options.map((opt,i)=>counts[i]>0?<div key={i} style={{width:counts[i]/total*100+'%',background:opt.color}}/>:null)}</div>
   <strong className="ls-mood-trend" aria-live="polite">{dominant(counts,total)}</strong>
   <small>{pending?'Deine Stimme wird gespeichert …':selected===null?'Stimme anonym ab. Die Stimmung aktualisiert sich automatisch.':'Deine Stimme zählt! Du kannst sie jederzeit ändern.'}</small>
   {error&&<p className="ls-mood-error" role="alert">{error}</p>}
  </div>
 </section>;
});
