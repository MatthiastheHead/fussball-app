const test = require('node:test');
const assert = require('node:assert/strict');
const {isAllowedOrigin,isPublicEndpoint,hasRosterAccess,createRateLimiter,normalizeAccount,SECURITY_HEADERS}=require('./securityUtils');
test('trusted frontend and explicit origins only',()=>{
  const production={NODE_ENV:'production'};
  assert.equal(isAllowedOrigin('https://squad.kopf.uk',production),true);
  assert.equal(isAllowedOrigin('https://fussball-app.vercel.app',production),true);
  for(const origin of ['https://evil.example','https://squad.kopf.uk.evil.example','null','http://squad.kopf.uk','http://localhost:5173']) assert.equal(isAllowedOrigin(origin,production),false);
  assert.equal(isAllowedOrigin(undefined,production),true);
  assert.equal(isAllowedOrigin('https://test.example',{...production,CORS_ALLOWED_ORIGINS:'https://test.example'}),true);
  assert.equal(isAllowedOrigin('http://localhost:5173',{NODE_ENV:'development'}),true);
});
test('public endpoints use explicit method and path; private player and admin endpoints are not public',()=>{
  for(const [method,path] of [['GET','/health'],['GET','/lineup-show/status'],['POST','/auth/login'],['POST','/lineup-show/login']]) assert.equal(isPublicEndpoint(method,path),true);
  for(const [method,path] of [['GET','/players'],['GET','/lineup-show/admin'],['POST','/lineup-show/admin/publish'],['GET','/__routes'],['POST','/backup/import'],['GET','/auth/login']]) assert.equal(isPublicEndpoint(method,path),false);
});
test('roster authorization respects restricted accounts and legacy default',()=>{
  const none={permissions:{training:false,checklists:false,teamGenerator:false,squads:false,teamCash:true}};
  assert.equal(hasRosterAccess(none),false);
  assert.equal(hasRosterAccess({...none,isAdmin:true}),true);
  assert.equal(hasRosterAccess({permissions:{...none.permissions,squads:true}}),true);
  assert.equal(hasRosterAccess({}),true);
  assert.equal(hasRosterAccess(null),false);
});
test('token bucket throttles independently by identity, refills, bounds memory',()=>{
  let now=0; const limit=createRateLimiter(2,1000,2,()=>now);
  assert.equal(limit.take('a'),true);assert.equal(limit.take('a'),true);
  assert.equal(limit.take('a'),false);assert.equal(limit.take('b'),true);
  assert.equal(limit.take('c'),false);now=500;assert.equal(limit.take('a'),true);
  now=1600;assert.equal(limit.take('c'),true);
  assert.equal(normalizeAccount(' Matthias '),'matthias');
});
test('private responses are marked no-store and not indexable',()=>{
 assert.match(SECURITY_HEADERS['Cache-Control'],/no-store/);
 assert.equal(SECURITY_HEADERS['X-Frame-Options'],'DENY');
 assert.match(SECURITY_HEADERS['X-Robots-Tag'],/noindex/);
});
