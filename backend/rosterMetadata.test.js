const test=require('node:test');
const assert=require('node:assert/strict');
const {rosterMetadata,rosterMetadataRows,profile}=require('./squadUtils');
test('validates optional private roster identity data and fixed number',()=>{
 assert.deepEqual(rosterMetadata({fullName:' Test Person ',number:'19',birthDate:'2015-03-04'}),{fullName:'Test Person',number:'19',birthDate:'2015-03-04'});
 assert.deepEqual(rosterMetadata({fullName:'Test Person'}),{fullName:'Test Person'});
 assert.throws(()=>rosterMetadata({birthDate:'2015-02-30'}));
 assert.throws(()=>rosterMetadata({number:'100'}));
 assert.ok(!Object.hasOwn(profile({name:'Test',foot:'unbekannt',positions:[],number:'7'}),'fullName'));
});
test('batch metadata only modifies known stable IDs and rejects duplicates',()=>{
 const candidates=[{id:'p:1',name:'Test'}];
 assert.equal(rosterMetadataRows([{id:'p:1',fullName:'Test Person'}],candidates)[0].candidate.name,'Test');
 assert.throws(()=>rosterMetadataRows([{id:'p:2',number:'2'}],candidates));
 assert.throws(()=>rosterMetadataRows([{id:'p:1',number:'1'},{id:'p:1',number:'2'}],candidates));
});
