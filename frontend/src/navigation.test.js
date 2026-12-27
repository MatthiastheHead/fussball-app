import {test} from 'node:test';
import assert from 'node:assert/strict';
import {navigateSafely,backDestination,selectPresentationEvent} from './navigation.js';
test('back uses logical parent, not an external browser-history page',()=>{
 assert.equal(backDestination({section:'settings',category:'lineupShow'}),'settings');assert.equal(backDestination({section:'settings'}),'home');
 assert.equal(backDestination({section:'squads',surface:'hall',hasDraft:true}),'list');assert.equal(backDestination({section:'squads',surface:'hall'}),'grass');assert.equal(backDestination({section:'squads',surface:'grass'}),'home');
 assert.equal(backDestination({section:'cash',hasPanel:true}),'panel');assert.equal(backDestination({section:'cash'}),'home');assert.equal(backDestination({section:'tasks',hasDraft:true}),'list');assert.equal(backDestination({section:'notes',hasDraft:true}),'list');
});
test('navigation protects drafts and blocks ongoing save operations',()=>{let count=0,prompts=0;const action=()=>count++;const deny=()=>{prompts++;return false;};assert.equal(navigateSafely({busy:true,dirty:true,confirmDiscard:deny},action),false);assert.equal(prompts,0);assert.equal(navigateSafely({dirty:true,confirmDiscard:deny},action),false);assert.equal(count,0);assert.equal(prompts,1);assert.equal(navigateSafely({dirty:true,confirmDiscard:()=>true},action),true);assert.equal(navigateSafely({},action),true);assert.equal(count,2);});

test('direct grass and indoor presentation shortcuts choose exactly the saved event',()=>{const events=[{_id:'hall1',surface:'hall',title:'Hattorf',date:'2026-12-28'},{_id:'grass1',surface:'grass',title:'Spiel',date:'2027-01-03'}];const current={eventId:'hall1',surface:'hall'};assert.equal(selectPresentationEvent(events,current,{eventId:'grass1',surface:'grass'},'2026-12-27')._id,'grass1');assert.equal(selectPresentationEvent(events,current,{eventId:'hall1',surface:'hall'},'2026-12-27')._id,'hall1');assert.equal(selectPresentationEvent(events,current,{eventId:'missing',surface:'grass'},'2026-12-27'),undefined);assert.equal(selectPresentationEvent(events,current,null,'2026-12-27')._id,'hall1');});
