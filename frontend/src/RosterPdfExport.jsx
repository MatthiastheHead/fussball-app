import React,{useState} from 'react';
export default function RosterPdfExport({teams,candidates,date,title,disabled=false,onError}) {
  const [birthDate,setBirthDate]=useState(true),[trainer,setTrainer]=useState('Matthias Kopf'),[busy,setBusy]=useState(false);
  async function download(){
    setBusy(true);
    try {
      onError?.('');
      const {createRosterPdf,rosterRows,rosterLogos}=await import('./rosterPdf.js');
      rosterRows(teams,candidates,{includeBirthDate:birthDate});
      const logos=await rosterLogos();
      createRosterPdf({teams,candidates,date,title,trainer:trainer.trim()||'Matthias Kopf',includeBirthDate:birthDate,logos}).save('Mannschaftsliste-'+date+'.pdf');
    }catch(e){onError?.(e.message);}
    finally{setBusy(false);}
  }
  return <details className="squad-disclosure roster-pdf-export">
    <summary>Spielerliste A4 (PDF)</summary>
    <p>Fehlende Rückennummern und Geburtsdaten bleiben leer.</p>
    <div className="task-toolbar">
      <label><input type="checkbox" checked={birthDate} onChange={e=>setBirthDate(e.target.checked)}/> Geburtsdatum</label>
      <label>Trainer <input value={trainer} maxLength={70} onChange={e=>setTrainer(e.target.value)}/></label>
      <button type="button" className="btn-save-players" disabled={disabled||busy} onClick={download}>{busy?'PDF wird erstellt …':'Spielerliste herunterladen (PDF)'}</button>
    </div>
  </details>;
}
