// Display helpers keep the saved team coordinates and server release time intact.
export function countdownParts(ms){
 const seconds=Number.isFinite(ms)?Math.max(0,Math.ceil(ms/1000)):0;
 return [{label:'Tage',value:Math.floor(seconds/86400)},{label:'Stunden',value:Math.floor(seconds/3600)%24},{label:'Minuten',value:Math.floor(seconds/60)%60},{label:'Sekunden',value:seconds%60}];
}
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
export function halfPitchCoordinates(player){
 // Keep the formation and custom horizontal/vertical position ordering; reserve room for the name and photo.
 const x=Number(player.x),y=Number(player.y);
 return {left:clamp(Number.isFinite(x)?x:50,12,88)+'%',top:clamp(Number.isFinite(y)?(y-18)*1.06+13:50,13,88)+'%'};
}

// Poll-gated countdown: a saved vote must belong to this exact publication.
export function canViewReleaseCountdown(status,votedPollId){
 return status?.status==='scheduled'&&(!status.mood||status.mood.pollId===votedPollId);
}
