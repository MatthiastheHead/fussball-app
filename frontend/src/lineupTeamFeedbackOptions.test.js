import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teamFeedbackOptions,commentRequired,feedbackValid} from './lineupTeamFeedbackOptions.js';
test('5-point feedback scale: from neutral to very unhappy a nonempty comment is required',()=>{
 assert.deepEqual(teamFeedbackOptions.map(x=>x.rating),[5,4,3,2,1]);
 assert.equal(teamFeedbackOptions[0].label,'Super zufrieden!');
 for(const rating of [1,2,3]){assert.equal(commentRequired(rating),true);assert.equal(feedbackValid(rating,'  '),false);assert.equal(feedbackValid(rating,'Ich wünsche mir …'),true);}
 for(const rating of [4,5]){assert.equal(commentRequired(rating),false);assert.equal(feedbackValid(rating,''),true);}
 for(const rating of [null,0,6,'3'])assert.equal(feedbackValid(rating,'Test'),false);
});
