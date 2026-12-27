import {test} from 'node:test';
import assert from 'node:assert/strict';
import {countdownParts,halfPitchCoordinates,canViewReleaseCountdown} from './lineupShowDisplay.js';
const values=(ms)=>countdownParts(ms).map(p=>p.value);
test('Countdown is seconds-accurate, preserves days and never displays negative time',()=>{
 assert.deepEqual(values(1001),[0,0,0,2]);assert.deepEqual(values(1000),[0,0,0,1]);assert.deepEqual(values(1),[0,0,0,1]);assert.deepEqual(values(0),[0,0,0,0]);assert.deepEqual(values(-1000),[0,0,0,0]);assert.deepEqual(values((2*86400+3*3600+4*60+5)*1000),[2,3,4,5]);
});
test('Half-pitch keeps the 1:2:1 order and fits the own-goal area without moving saved positions',()=>{
 const p=[{x:50,y:18},{x:33,y:44},{x:67,y:44},{x:50,y:70},{x:50,y:89}];const points=p.map(halfPitchCoordinates);assert.equal(points[0].left,'50%');assert.equal(points[1].left,'33%');assert.equal(points[2].left,'67%');assert.ok(points.every((v,i)=>i===0||parseFloat(v.top)>=parseFloat(points[i-1].top)));assert.ok(parseFloat(points.at(-1).top)<=88);assert.equal(p[4].y,89);assert.deepEqual(halfPitchCoordinates({x:-10,y:110}),{left:'12%',top:'88%'});
});

test('Waiting-room countdown stays hidden until a vote in the current publication is confirmed',()=>{
 const scheduled={status:'scheduled',mood:{pollId:'current'}};
 assert.equal(canViewReleaseCountdown(scheduled,''),false);
 assert.equal(canViewReleaseCountdown(scheduled,'previous'),false);
 assert.equal(canViewReleaseCountdown(scheduled,'current'),true);
 assert.equal(canViewReleaseCountdown({status:'open'},'current'),false);
 assert.equal(canViewReleaseCountdown({status:'scheduled'},''),true);
});
