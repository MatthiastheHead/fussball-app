const {createHmac}=require('crypto');
const MAX_MOOD_VOTES=250;
const hash=(secret,scope,showId,value='')=>createHmac('sha256',secret).update(JSON.stringify([scope,String(showId),value])).digest('hex');
const moodPollId=(secret,show)=>hash(secret,'lineup-mood-poll',show._id);
const moodVoterKey=(secret,show,voter)=>hash(secret,'lineup-mood-voter',show._id,voter);
function moodSummary(show){
 const counts=[0,0,0,0,0],votes=show.moodVotes instanceof Map?[...show.moodVotes.values()]:Object.values(show.moodVotes||{});
 for(const value of votes)if(Number.isInteger(value)&&value>=0&&value<=4)counts[value]++;
 return {counts,total:counts.reduce((sum,n)=>sum+n,0)};
}
function moodSnapshot(secret,show){return {pollId:moodPollId(secret,show),...moodSummary(show),revision:Number(show.moodRevision)||0};}
module.exports={MAX_MOOD_VOTES,moodPollId,moodVoterKey,moodSummary,moodSnapshot};
