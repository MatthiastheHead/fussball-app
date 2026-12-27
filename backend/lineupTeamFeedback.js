const {createHmac}=require('crypto');
const {fail}=require('./lineupShowUtils');
const MAX_TEXT=350;
const keyFor=(secret,show,a)=>createHmac('sha256',secret).update(JSON.stringify(['lineup-team-feedback',String(show._id),String(a.playerId),a.trainer===true])).digest('hex');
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
function feedbackFor(secret,show,attempt){
 const key=keyFor(secret,show,attempt),store=show.teamFeedback;
 const entry=store instanceof Map?store.get(key):store?.[key];
 return validRating(entry?.rating)?{rating:entry.rating,comment:entry.comment||'',wish:entry.wish||''}:null;
}
function feedbackSummary(show,withTexts=false){
 const entries=show.teamFeedback instanceof Map?[...show.teamFeedback.values()]:Object.values(show.teamFeedback||{});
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
module.exports={MAX_TEXT,keyFor,feedbackInput,feedbackFor,feedbackSummary};
