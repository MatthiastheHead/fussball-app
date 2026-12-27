const { createHmac, createHash } = require('crypto');
const {validPhoto}=require('./hallUtils');
const defaultQuestions = Object.freeze([
 {topic:'Grundordnung',prompt:'Wir spielen 4+1 in einer 1:2:1-Formation. Wie ist unsere Grundordnung?',options:['Zwei Abwehrspielerinnen und zwei Stürmerinnen.','Eine hinten, zwei im Mittelfeld, eine vorne und eine Torhüterin.','Drei hinten und eine vorne.'],correct:1,explanation:'Eine Spielerin sichert hinten ab, zwei verbinden Abwehr und Angriff, eine besetzt die Spitze. Die Torhüterin unterstützt den Aufbau.'},
 {topic:'Freilaufen',prompt:'Deine Mitspielerin hat hinten den Ball. Wie hilfst du ihr am besten?',options:['Hinter einer Gegenspielerin warten.','Direkt neben sie laufen.','Seitlich in freien Raum bewegen und anspielbar werden.'],correct:2,explanation:'Breite und freie Passwege machen den Spielaufbau leichter.'},
 {topic:'Absicherung',prompt:'Unsere einzige Abwehrspielerin führt den Ball nach vorne. Was sollte eine Mittelfeldspielerin tun?',options:['Sie sichert zentral ab und achtet auf den Gegenangriff.','Sie läuft ebenfalls sofort ganz nach vorne.','Sie bleibt ohne Absprache ganz vorne.'],correct:0,explanation:'Bei 1:2:1 muss eine Mittelfeldspielerin die hintere Position absichern, wenn die Abwehrspielerin aufrückt.'},
 {topic:'Umschalten',prompt:'Wir verlieren vorne den Ball. Was sollen wir als Mannschaft tun?',options:['Auf einen Pfiff warten.','Sofort umschalten: Ballnah Druck machen, die anderen sichern ab.','Alle gleichzeitig zum Ball rennen.'],correct:1,explanation:'Schnelles gemeinsames Umschalten verhindert freie Räume und einfache Gegentore.'},
 {topic:'Zusammenspiel',prompt:'Du spielst als Spitze und deine Gegenspielerin deckt dich eng. Was hilft?',options:['Stehen bleiben und laut nach dem Ball rufen.','Den Ball unbedingt selbst erobern wollen.','Kurz entgegenkommen oder in freien Raum starten und den Passweg öffnen.'],correct:2,explanation:'Mit Richtungswechseln kannst du dich lösen und Räume für deine Mitspielerin schaffen.'},
 {topic:'Torhüterin',prompt:'Unsere Torhüterin hat den Ball und wir wollen sicher aufbauen. Was machen die Feldspielerinnen?',options:['Auseinanderziehen, freie Passwege anbieten und Blickkontakt halten.','Alle direkt vor dem Tor stehen.','Alle zur gegnerischen Torlinie sprinten.'],correct:0,explanation:'Gute Abstände geben der Torhüterin mehrere sichere Anspielmöglichkeiten.'},
 {topic:'Kommunikation',prompt:'Eine Mitspielerin übernimmt nach einem Wechsel deine Position. Was ist wichtig?',options:['Nur sagen, wer ein Tor schießen soll.','Kurz die Position und Aufgaben übergeben, sie unterstützen und als Team weiterspielen.','Die Position spontan wechseln, ohne etwas zu sagen.'],correct:1,explanation:'Klare Absprachen helfen allen, die Formation und Absicherung auch nach dem Wechsel zu halten.'}
]);
const grassQuestions = Object.freeze([
 {topic:'Grundordnung',prompt:'Warum ist es wichtig, dass jede ihre Startposition kennt?',options:['Damit alle gleichzeitig zum Ball laufen können.','Damit wir Räume sinnvoll besetzen und uns gegenseitig absichern.','Damit niemand sich mehr bewegen muss.'],correct:1,explanation:'Eine klare Grundordnung gibt uns Orientierung. Wir bewegen uns gemeinsam, ohne wichtige Räume aufzugeben.'},
 {topic:'Breite',prompt:'Wir bauen auf dem großen Feld auf und der Gegner steht eng. Was hilft?',options:['Alle in der Mitte sammeln.','Den Ball blind nach vorne schlagen.','Breite und Tiefe herstellen und freie Passwege anbieten.'],correct:2,explanation:'Wenn wir das Feld breit und tief machen, entstehen mehr Räume und Anspielstationen.'},
 {topic:'Absicherung',prompt:'Eine Abwehrspielerin läuft mit dem Ball nach vorne. Was machen die anderen?',options:['Gemeinsam die frei werdenden Räume absichern.','Alle folgen ihr zum gegnerischen Tor.','Wir warten, bis der Gegner den Ball hat.'],correct:0,explanation:'Wenn eine Spielerin ihre Position verlässt, müssen Mitspielerinnen absichern.'},
 {topic:'Umschalten',prompt:'Wir verlieren den Ball im Mittelfeld. Wie reagieren wir?',options:['Stehen bleiben und zuschauen.','Ballnah Druck machen, ballfern Räume sichern und schnell zurückarbeiten.','Alle ohne Absprache den Ball verfolgen.'],correct:1,explanation:'Gemeinsames Umschalten macht den Gegner unter Druck und verhindert freie Passwege.'},
 {topic:'Freilaufen',prompt:'Du willst als Stürmerin oder Mittelfeldspielerin einen Pass bekommen. Was hilft?',options:['Hinter einer Gegenspielerin warten.','Immer genau an derselben Stelle stehen.','Dich in einen freien Raum lösen und Blickkontakt herstellen.'],correct:2,explanation:'Freie Passwege und gut abgestimmte Laufwege erleichtern das Zusammenspiel.'},
 {topic:'Spielaufbau',prompt:'Unsere Torhüterin hat den Ball. Wie unterstützen wir sie?',options:['Abstände schaffen, seitlich anspielbar werden und vor dem Pass schauen.','Alle direkt zum Tor laufen.','Uns von ihr wegdrehen.'],correct:0,explanation:'Mehrere freie Passmöglichkeiten helfen uns, ruhig und kontrolliert aufzubauen.'},
 {topic:'Joker',prompt:'Du kommst als Joker ins Spiel. Was ist beim Wechsel wichtig?',options:['Die Position einfach selbst aussuchen.','Aufgabe und Position kurz absprechen und sofort ins Zusammenspiel finden.','Erst nach einigen Minuten mitverteidigen.'],correct:1,explanation:'Jede Spielerin ist wichtig. Die Joker übernehmen ihre Aufgaben direkt und unterstützen das ganze Team.'}
]);
const DEFAULT_GRASS_HINT='Achtet auf eure Positionen, sprecht euch ab und unterstützt euch gegenseitig. Unsere Joker sind genauso wichtig wie die Startelf.';
const DEFAULT_HINT = 'Nach dem ersten Spiel wird komplett getauscht. Achtet bei jedem Wechsel auf eure neuen Positionen und sprecht euch ab.';
const fail = (message,status=400) => { throw Object.assign(new Error(message), { status }); };
const firstName = name => String(name || '').trim().split(/\s+/)[0] || '';
const normalizeName = name => String(name || '').normalize('NFKC').toLocaleLowerCase('de-DE').replace(/[\s\-‐‑–]/g,'');
const digest = (secret,showId,name,year) => createHmac('sha256',secret).update(JSON.stringify([String(showId),normalizeName(name),String(year)])).digest('hex');
const tokenHash = token => createHash('sha256').update(token).digest('hex');
function loginParts(input) {
 let name=typeof input?.name==='string'?input.name.trim():'',year=String(input?.year||'');
 const combined=name.match(/^(.+?)\s*(\d{4})$/);
 if(combined&&!year){name=combined[1].trim();year=combined[2];}
 if(!name||name.length>50||!/^\d{4}$/.test(year)||Number(year)<1900||Number(year)>new Date().getFullYear())return null;
 return {name,year,key:normalizeName(name)};
}
function trainerCredential(input,secret){
 const parts=loginParts(input);
 if(!parts||!/^[\p{L}][\p{L}\p{M} .'-]*$/u.test(parts.name))fail('Bitte Vorname und vierstelliges Geburtsjahr prüfen.');
 return {key:parts.key,name:parts.name,digest:digest(secret,'lineup-trainer',parts.name,parts.year),enabled:true,updatedAt:new Date()};
}
function questions(input) {
 if(!Array.isArray(input)||input.length!==7) fail('Genau sieben Fragen sind erforderlich.');
 return input.map(q=>{
  const prompt=String(q?.prompt||'').trim(), topic=String(q?.topic||'').trim(), explanation=String(q?.explanation||'').trim();
  const options=Array.isArray(q?.options)?q.options.map(x=>String(x||'').trim()):[];
  if(!prompt||prompt.length>300||!topic||topic.length>70||!explanation||explanation.length>400||options.length!==3||options.some(o=>!o||o.length>180)||new Set(options).size!==3||!Number.isInteger(q.correct)||q.correct<0||q.correct>2) fail('Bitte alle Fragen, Antworten und Lösungen prüfen.');
  return {prompt,topic,explanation,options,correct:q.correct};
 });
}
function matchEvent(doc,surface,eventId) {
 if(surface==='grass'){const game=doc?.games?.find(g=>String(g._id)===String(eventId));return game?{title:'Spiel gegen '+game.opponent,date:game.date,time:game.time,status:'confirmed',teams:[game],surface:'grass'}:null;}
 return doc?.hallEvents?.find(e=>String(e._id)===String(eventId))||null;
}
// The lineup is a separate immutable snapshot. Active registered players outside
// that lineup may use their own first name and birth year without joining it.
function eligibleShowPlayers(show,candidates,secret){
 const selected=(show.players||[]).map(p=>({...p,inSquad:true})),ids=new Set(selected.map(p=>p.id));
 const others=[];
 for(const c of candidates||[]){
  if(c.inactive||!String(c.id||'').startsWith('p:')||ids.has(c.id))continue;
  const parts=loginParts({name:firstName(c.name),year:String(c.birthDate||'').slice(0,4)});
  if(!parts)continue;
  ids.add(c.id);others.push({id:c.id,name:c.fullName||c.name,digest:digest(secret,show._id,parts.name,parts.year),inSquad:false});
 }
 return [...selected,...others];
}
function snapshot(event, candidates, secret, id, showPhotos=true) {
 if(!event||event.status==='history'||!Array.isArray(event.teams)||event.teams.length<1||event.teams.length>2) fail('Bitte ein aktuelles Spiel oder Hallenturnier auswählen.');
 const players=[], seen=new Set(), codes=new Set();
 const teams=event.teams.map((team,i)=>{
  if(event.date==='2026-12-28'&&/hattorf/i.test(event.title)&&team.formation!=='1-2-1') fail('Team '+(i+1)+': Für Hattorf bitte zuerst 1:2:1 im Hallenkader speichern.');
  if(team.lineup.filter(p=>p.role==='keeper').length!==1||team.lineup.filter(p=>p.role==='field').length!==team.fieldPlayers) fail('Team '+(i+1)+': Die Startaufstellung muss inklusive Torhüterin vollständig sein.');
  return {formation:team.formation,fieldPlayers:team.fieldPlayers,lineup:team.lineup.map(p=>{
   const c=candidates.find(x=>x.id===p.personId);
   if(!c||c.inactive||seen.has(c.id)) fail('Bitte Kader und doppelte Zuordnungen prüfen.');
   const name=firstName(c.name), year=String(c.birthDate||'').slice(0,4);
   if(!name||!/^\d{4}$/.test(year)||Number(year)<1900||Number(year)>new Date().getFullYear()) fail('Geburtsjahr in den Kader-Stammdaten fehlt: '+c.name);
   const hash=digest(secret,id,name,year);
   if(codes.has(hash)) fail('Vorname und Geburtsjahr sind nicht eindeutig: '+name);
   codes.add(hash);seen.add(c.id);players.push({id:c.id,name:c.fullName||c.name,digest:hash});
   return {name,role:p.role,position:p.position||'',x:p.x,y:p.y,number:c.number||'',captain:team.captainId===p.personId,photo:showPhotos&&validPhoto(c.photo||'')?c.photo||'':''};
  })};
 });
 const accessPlayers=eligibleShowPlayers({_id:id,players},candidates,secret).filter(p=>!p.inSquad).map(({id,name,digest})=>({id,name,digest}));
 return {title:event.title,date:event.date,time:event.time,teams,players,accessPlayers};
}
function windowFields(input) {
 const releaseAt=new Date(input.releaseAt), closeAt=new Date(input.closeAt);
 if(!input.releaseAt||!input.closeAt||!Number.isFinite(+releaseAt)||!Number.isFinite(+closeAt)||+closeAt<=+releaseAt||+closeAt-+releaseAt>14*86400000||+closeAt<=Date.now()) fail('Freischaltung und Ende prüfen (maximal 14 Tage, Ende in der Zukunft).');
 return {releaseAt,closeAt};
}
function state(show,now=Date.now()) {
 if(!show||show.paused) return 'closed';
 if(+new Date(show.releaseAt)>now) return 'scheduled';
 if(+new Date(show.closeAt)<=now) return 'closed';
 return 'open';
}
function publicStatus(show,now=Date.now()) {
 const status=state(show,now);return {status,serverTime:new Date(now).toISOString(),...(status==='scheduled'?{releaseAt:show.releaseAt}:{}),...(status==='open'?{title:show.title,date:show.date,closeAt:show.closeAt}:{})};
}
// Legacy publications saved players and lineup spots in the same order. Only use
// that mapping if the full snapshot still agrees, never guess a photo by name.
function missingPhotoIds(show){
 if(show.showPhotos===false)return [];
 const spots=(show.teams||[]).flatMap(t=>t.lineup||[]),people=show.players||[];
 if(spots.length!==people.length||spots.some((p,i)=>!people[i]?.id||firstName(people[i].name)!==p.name))return [];
 return [...new Set(spots.flatMap((p,i)=>p.photo&&validPhoto(p.photo)?[]:[people[i].id]))];
}
function withShowPhotos(show,photos=new Map()){
 const eligible=new Set(missingPhotoIds(show));let index=0;
 return {...show,teams:(show.teams||[]).map(t=>({...t,lineup:t.lineup.map(p=>{
  const id=show.players?.[index++]?.id;
  if(show.showPhotos===false)return {...p,photo:''};
  if(p.photo&&validPhoto(p.photo))return p;
  const photo=eligible.has(id)?photos.get(id):'';
  return {...p,photo:photo&&validPhoto(photo)?photo:''};
 })}))};
}
function teamRosters(show){
 return show.teams.map(team=>({players:team.lineup.map(p=>({name:p.name,number:p.number||'',photo:p.photo||''})).sort((a,b)=>a.name.localeCompare(b.name,'de'))}));
}
function publicAttempt(show,a) {
 const complete=a.answers.length===show.questions.length, teamsShown=complete&&!!(a.teamsShownAt||a.revealedAt), revealed=complete&&!!a.revealedAt;
 return {title:show.title,date:show.date,time:show.time,surface:show.surface||'hall',questions:show.questions.map(q=>({prompt:q.prompt,options:q.options,topic:q.topic})),answers:a.answers.map((answer,i)=>({answer,correct:show.questions[i].correct,explanation:show.questions[i].explanation})),complete,...(complete?{hint:show.hint}:{}),...(teamsShown&&!revealed?{rosters:teamRosters(show),teamsShown:true}:{}),...(revealed?{teams:show.teams,revealed:true,teamsShown:true}:{})};
}
function statistics(show,attempts,currentPlayers=[]) {
 const summary=a=>({loggedInAt:a.loggedInAt,teamsShownAt:a.teamsShownAt,revealedAt:a.revealedAt,answeredAt:a.answeredAt,answers:a.answers,correct:a.answers.filter((v,i)=>v===show.questions[i]?.correct).length});
 const selectedIds=new Set(show.players.map(p=>p.id)),allPeople=new Map(show.players.map(p=>[p.id,{id:p.id,name:p.name,inSquad:true}]));
 for(const p of [...(show.accessPlayers||[]),...currentPlayers])if(!allPeople.has(p.id))allPeople.set(p.id,{id:p.id,name:p.name,inSquad:selectedIds.has(p.id)});
 for(const a of attempts)if(a.trainer!==true&&!allPeople.has(a.playerId)&&a.playerName)allPeople.set(a.playerId,{id:a.playerId,name:a.playerName,inSquad:false});
 const people=[...allPeople.values()].map(p=>({...p,attempts:attempts.filter(a=>a.trainer!==true&&a.playerId===p.id).map(summary)}));
 const trainerRecords=attempts.filter(a=>a.trainer===true),trainerIds=[...new Set(trainerRecords.map(a=>a.playerId))];
 const trainers=trainerIds.map(id=>({id,name:trainerRecords.find(a=>a.playerId===id).trainerName||'Trainer',attempts:trainerRecords.filter(a=>a.playerId===id).map(summary)}));
 const first=people.map(p=>p.attempts.at(-1)).filter(Boolean);
 const questionStats=show.questions.map((q,i)=>({topic:q.topic,prompt:q.prompt,answered:first.filter(a=>a.answers.length>i).length,correct:first.filter(a=>a.answers[i]===q.correct).length,options:q.options.map((_,option)=>first.filter(a=>a.answers[i]===option).length)}));
 return {people,trainers,questionStats,participants:people.filter(p=>p.attempts.length).length,completed:people.filter(p=>p.attempts.some(a=>a.answers.length===7)).length,revealed:people.filter(p=>p.attempts.some(a=>a.revealedAt)).length};
}
module.exports={defaultQuestions,grassQuestions,DEFAULT_HINT,DEFAULT_GRASS_HINT,teamRosters,missingPhotoIds,withShowPhotos,eligibleShowPlayers,matchEvent,firstName,digest,tokenHash,loginParts,trainerCredential,questions,snapshot,windowFields,state,publicStatus,publicAttempt,statistics,fail};
