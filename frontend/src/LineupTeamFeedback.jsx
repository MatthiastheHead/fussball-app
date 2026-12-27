import React,{useEffect,useState} from 'react';
import {teamFeedbackOptions,commentRequired,feedbackValid} from './lineupTeamFeedbackOptions.js';
export default function LineupTeamFeedback({saved,busy,onSave,surface='hall',kind='team'}){
 const [rating,setRating]=useState(saved?.rating??null),[comment,setComment]=useState(saved?.comment||''),[wish,setWish]=useState(saved?.wish||''),[editing,setEditing]=useState(!saved),[error,setError]=useState('');
 useEffect(()=>{setRating(saved?.rating??null);setComment(saved?.comment||'');setWish(saved?.wish||'');setEditing(!saved);setError('');},[saved]);
 const required=commentRequired(rating),subject=kind==='lineup'?'Startaufstellung':'Teameinteilung';
 async function submit(e){
  e.preventDefault();setError('');
  if(!feedbackValid(rating,comment)){setError(rating===null?'Bitte wähle eine Antwort.':'Bitte schreib kurz, was wir verbessern können.');return;}
  const success=await onSave({rating,comment:comment.trim(),wish:wish.trim()});
  if(!success)setError('Rückmeldung konnte nicht gespeichert werden. Versuche es bitte noch einmal.');
  else setEditing(false);
 }
 return <section className="ls-card ls-team-feedback">
  <h2>Deine Meinung zählt! 💬</h2>
  {!editing&&saved?<div className="ls-feedback-saved" role="status"><strong>Danke für deine Rückmeldung!</strong><p>Deine Trainer können sie jetzt in der Auswertung lesen.</p><button type="button" className="ls-feedback-edit" disabled={busy} onClick={()=>setEditing(true)}>Rückmeldung bearbeiten</button></div>:<>
   <p>Wie zufrieden bist du mit der {subject}?</p>
   <small className="ls-feedback-private ls-feedback-private-top">Keine andere Spielerin kann deine Rückmeldung lesen. Nur deine Trainer können sie sehen. In der Auswertung werden keine Namen angezeigt.</small>
   <form onSubmit={submit}>
    <div className="ls-feedback-ratings" role="group" aria-label={'Zufriedenheit mit der '+subject}>
     {teamFeedbackOptions.map(option=><button type="button" key={option.rating} style={{'--feedback-color':option.color}} className={'ls-feedback-rating'+(rating===option.rating?' selected':'')} aria-pressed={rating===option.rating} disabled={busy} onClick={()=>{setRating(option.rating);setError('');}}><span aria-hidden="true">{option.emoji}</span><strong>{option.label}</strong>{rating===option.rating&&<b aria-hidden="true">✓</b>}</button>)}
    </div>
    <label>Was gefällt dir oder was können wir besser machen? <small>{required?'Pflichtfeld ab „Geht so“':'Freiwilliger Kommentar'}</small><textarea maxLength={350} required={required} value={comment} disabled={busy} placeholder={required?'Schreib kurz, warum du nicht ganz zufrieden bist …':'Das möchte ich euch noch sagen …'} onChange={e=>setComment(e.target.value)}/></label>
    <label>Was wünschst du dir für {kind==='lineup'?'deine Position oder Startaufstellung':'die Teameinteilung'} {surface==='grass'?'beim nächsten Spiel':'beim nächsten Turnier'}? <small>Freiwillig</small><textarea maxLength={350} value={wish} disabled={busy} placeholder="Mein Wunsch fürs nächste Mal …" onChange={e=>setWish(e.target.value)}/></label>
    {error&&<p className="ls-feedback-error" role="alert">{error}</p>}
    <button type="submit" disabled={busy||rating===null}>{busy?'Speichern …':kind==='lineup'?'Feedback abgeben und abschließen ⚽':'Feedback abgeben ⚽'}</button>
    {saved&&<button type="button" className="ls-feedback-edit" disabled={busy} onClick={()=>{setRating(saved.rating);setComment(saved.comment||'');setWish(saved.wish||'');setEditing(false);}}>Abbrechen</button>}
   </form>
  </>}
 </section>;
}
