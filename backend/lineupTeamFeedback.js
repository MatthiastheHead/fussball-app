const {createHmac}=require('crypto');
const {fail}=require('./lineupShowUtils');
const MAX_TEXT=350;
const fieldFor=kind=>kind==='lineup'?'lineupFeedback':'teamFeedback';
const keyFor=(secret,show,a,kind='team')=>createHmac('sha256',secret).update(JSON.stringify([kind==='lineup'?'lineup-start-feedback':'lineup-team-feedback',String(show._id),String(a.playerId),a.trainer===true])).digest('hex');
const validRating=rating=>Number.isInteger(rating)&&rating>=1&&rating<=5;
function cleanText(value){
 if(value==null)return '';
 if(typeof value!=='string'||value.length>MAX_TEXT)fail('Bitte maximal 350 Zeichen eingeben.');
 return value.trim();
}
function feedbackInput(body,trainer=false){
 const rating=body?.rating;
 if(!validRating(rating))fail('Bitte wähle aus, wie zufrieden du bist.');
 const comment=cleanText(body?.comment),wish=cleanText(body?.wish);
 if(rating<=3&&!comment)fail('Bitte schreib kurz, was wir verbessern können.');
 return {rating,comment,wish,trainer:trainer===true};
}
function feedbackFor(secret,show,attempt,kind='team'){
 const key=keyFor(secret,show,attempt,kind),store=show[fieldFor(kind)];
 const entry=store instanceof Map?store.get(key):store?.[key];
 return validRating(entry?.rating)?{rating:entry.rating,comment:entry.comment||'',wish:entry.wish||''}:null;
}
function feedbackSummary(show,withTexts=false,kind='team'){
 const store=show[fieldFor(kind)];
 const entries=store instanceof Map?[...store.values()]:Object.values(store||{});
 const players=[],trainers=[];
 for(const entry of entries){
  if(!validRating(entry?.rating))continue;
  const item={rating:entry.rating,comment:entry.comment||'',wish:entry.wish||''};
  (entry.trainer===true?trainers:players).push(item);
 }
 const counts=[0,0,0,0,0];for(const p of players)counts[p.rating-1]++;
 const sort=(a,b)=>a.rating-b.rating||a.comment.localeCompare(b.comment,'de')||a.wish.localeCompare(b.wish,'de');
 return {counts,total:players.length,commentCount:players.filter(p=>p.comment).length,wishCount:players.filter(p=>p.wish).length,trainerCount:trainers.length,...(withTexts?{responses:players.sort(sort),trainerResponses:trainers.sort(sort)}:{})};
}
module.exports={MAX_TEXT,fieldFor,keyFor,feedbackInput,feedbackFor,feedbackSummary};
