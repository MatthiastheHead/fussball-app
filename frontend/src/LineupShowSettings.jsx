import React,{useEffect,useState} from 'react';
import LineupShowAdmin from './LineupShowAdmin.jsx';
export default function LineupShowSettings({request,initialSelection}){
 const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=async()=>{setBusy(true);setError('');try{const response=await request('squads/admin',{cache:'no-store'});const json=await response.json();if(!response.ok)throw Error(json.error||'Kader konnten nicht geladen werden.');setData(json);}catch(e){setError(e.message);}finally{setBusy(false);}};
 useEffect(()=>{load();},[]);
 return <section className="squad-settings"><div className="task-toolbar"><button className="btn-edit" disabled={busy} onClick={load}>Spiel- und Turnierdaten neu laden</button></div>{error&&<p role="alert" className="login-error">{error}</p>}{data?<LineupShowAdmin initialSelection={initialSelection} request={request} events={data.hallEvents||[]} games={data.games||[]} candidates={data.candidates||[]}/>:<p>{busy?'Mannschaftskader werden geladen …':'Keine Kaderdaten verfügbar.'}</p>}</section>;
}
