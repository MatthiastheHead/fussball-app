import React,{useState} from 'react';
const trainerLabel=p=>p.fullName?.trim()||(p.name==='Matthias'?'Matthias Kopf':p.name?.trim());
export default function RosterPdfExport({teams,candidates,date,title,trainers=[],disabled=false,onError}) {
  const [birthDate,setBirthDate]=useState(true),[includePhotos,setIncludePhotos]=useState(true),[busy,setBusy]=useState(false);
  const names=[...new Set(trainers.filter(p=>!p.inactive).map(trainerLabel).filter(Boolean))];
  if(!names.length)names.push('Matthias Kopf');
  const initial=names.find(n=>n==='Matthias Kopf')||names[0];
  const [selection,setSelection]=useState({});
  const [additional,setAdditional]=useState({});
  const selectedFor=i=>selection[i]??[initial];
  const labels=teams.map((_,i)=>'VfB Werther'+(teams.length>1?' '+(i+1):''));
  function toggle(i,name,checked){
    setSelection(previous=>({...previous,[i]:checked?[...new Set([...(previous[i]??[initial]),name])]:(previous[i]??[initial]).filter(n=>n!==name)}));
  }
  async function download(indexes){
    setBusy(true);
    try {
      onError?.('');
      const {createRosterPdf,rosterRows,rosterLogos}=await import('./rosterPdf.js');
      const chosenTeams=indexes.map(i=>teams[i]);
      const chosenTrainers=indexes.map(i=>[...selectedFor(i),additional[i]?.trim()].filter(Boolean).join(', '));
      rosterRows(chosenTeams,candidates,{includeBirthDate:birthDate});
      const logos=await rosterLogos();
      const suffix=indexes.length===1&&teams.length>1?'-Team-'+(indexes[0]+1):'';
      createRosterPdf({teams:chosenTeams,candidates,date,title,trainersByTeam:chosenTrainers,teamLabels:indexes.map(i=>labels[i]),includeBirthDate:birthDate,includePhotos,logos}).save('Mannschaftsliste-'+date+suffix+'.pdf');
    }catch(e){onError?.(e.message);}
    finally{setBusy(false);}
  }
  return <details className="squad-disclosure roster-pdf-export">
    <summary>Mannschaftsliste als PDF (A4)</summary>
    <p>Ein A4-Blatt pro Team. Fehlende Rückennummern und Geburtsdaten bleiben leer.</p>
    <label><input type="checkbox" checked={birthDate} onChange={e=>setBirthDate(e.target.checked)}/> Geburtsdatum</label>
    <label><input type="checkbox" checked={includePhotos} onChange={e=>setIncludePhotos(e.target.checked)}/> Spielerfotos anzeigen</label>
    {teams.map((_,i)=><fieldset key={i} style={{border:'1px solid var(--border-color, #cbd5e1)',borderRadius:8,padding:12,margin:'12px 0'}}>
      <legend>{teams.length>1?'Trainer Team '+(i+1):'Trainer'}</legend>
      <div className="task-toolbar">{names.map(name=><label key={name}><input type="checkbox" checked={selectedFor(i).includes(name)} onChange={e=>toggle(i,name,e.target.checked)}/> {name}</label>)}</div>
      <label>Weitere Trainer (optional)<input value={additional[i]||''} maxLength={70} onChange={e=>setAdditional(p=>({...p,[i]:e.target.value}))}/></label>
    </fieldset>)}
    <div className="task-toolbar">
      <button type="button" className="btn-save-players" disabled={disabled||busy} onClick={()=>download(teams.map((_,i)=>i))}>{busy?'PDF wird erstellt …':teams.length>1?'Beide Teams als PDF':'Spielerliste herunterladen (PDF)'}</button>
      {teams.length>1&&teams.map((_,i)=><button type="button" className="btn-edit" key={i} disabled={disabled||busy} onClick={()=>download([i])}>Team {i+1} als PDF</button>)}
    </div>
  </details>;
}
