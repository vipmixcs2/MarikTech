import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
const env={ADMIN_TOKEN:'test-admin',ENROLL_CODE:'test-enroll',DB:{prepare(sql){return {bind(){return this},async first(){return null},async all(){return {results:[]}}}}}};
const req=(path,token='',method='GET',data)=>new Request('https://test.invalid'+path,{method,headers:token?{Authorization:'Bearer '+token}:{},...(data?{body:JSON.stringify(data)}:{})});
test('health responds without database',async()=>{const r=await worker.fetch(req('/health'),{});assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true});});
test('devices rejects unauthenticated access',async()=>{const r=await worker.fetch(req('/devices'),env);assert.equal(r.status,401);});
test('admin can list devices',async()=>{const r=await worker.fetch(req('/devices','test-admin'),env);assert.equal(r.status,200);assert.deepEqual(await r.json(),{devices:[]});});
test('history rejects device-like token',async()=>{const r=await worker.fetch(req('/devices/123abc/commands','other'),env);assert.equal(r.status,401);});
test('history allows admin',async()=>{const r=await worker.fetch(req('/devices/123abc/commands','test-admin'),env);assert.equal(r.status,200);assert.deepEqual(await r.json(),{commands:[]});});
test('invalid enrollment rejected',async()=>{const r=await worker.fetch(req('/enroll','','POST',{code:'wrong',name:'test'}),env);assert.equal(r.status,403);});

test('request requires device authorization',async()=>{const r=await worker.fetch(req('/request','','POST'),env);assert.equal(r.status,401);});
test('request feed requires admin authorization',async()=>{const r=await worker.fetch(req('/requests'),env);assert.equal(r.status,401);});
test('admin can read request feed',async()=>{const r=await worker.fetch(req('/requests','test-admin'),env);assert.equal(r.status,200);assert.deepEqual(await r.json(),{requests:[]});});
test('authorized device can submit a request',async()=>{const db={prepare(sql){return {bind(){return this},async first(){if(sql.includes('token_hash'))return {id:'123abc',blocked:0};return null;},async all(){return {results:[]}}}},async batch(){return []}};const r=await worker.fetch(req('/request','device-token','POST'),{...env,DB:db});assert.equal(r.status,202);assert.equal((await r.json()).accepted,true);});
test('blocked device cannot submit a request',async()=>{const db={prepare(sql){return {bind(){return this},async first(){return {id:'123abc',blocked:1}}}}};const r=await worker.fetch(req('/request','device-token','POST'),{...env,DB:db});assert.equal(r.status,403);});

function deviceEnv(device){
 return {...env,DB:{prepare(sql){return {bind(){return this},async first(){return sql.includes('token_hash')?device:null},async all(){return {results:[]}}}}}};
}
test('device access reports unlimited permission',async()=>{
 const r=await worker.fetch(req('/access','device-token'),deviceEnv({id:'123abc',blocked:0,expires_at:-1}));
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{accessActive:true,accessMode:'unlimited',expiresAt:-1,blocked:false});
});
test('blocked device never reports active access',async()=>{
 const r=await worker.fetch(req('/access','device-token'),deviceEnv({id:'123abc',blocked:1,expires_at:-1}));
 assert.equal((await r.json()).accessActive,false);
});
test('expired device cannot report active access',async()=>{
 const r=await worker.fetch(req('/access','device-token'),deviceEnv({id:'123abc',blocked:0,expires_at:1}));
 assert.equal((await r.json()).accessActive,false);
});
test('command polling includes current access state',async()=>{
 const r=await worker.fetch(req('/commands','device-token'),deviceEnv({id:'123abc',blocked:0,expires_at:-1}));
 assert.equal(r.status,200);const data=await r.json();assert.equal(data.accessActive,true);assert.equal(data.accessMode,'unlimited');
});

test('all access mutations invalidate remote synchronization in the same batch',async()=>{
 for(const data of [{kind:'disconnect'},{kind:'block'},{kind:'unblock'},{kind:'unlimited'},{kind:'set_timed',minutes:10},{kind:'extend',minutes:10}]){
  const executed=[];
  const DB={
   prepare(sql){return {sql,bind(){return this},async first(){return {id:'123abc',expires_at:100}},async all(){return {results:[]}}}},
   async batch(statements){executed.push(...statements.map(x=>x.sql));return []}
  };
  const r=await worker.fetch(req('/devices/123abc/commands','test-admin','POST',data),{...env,DB});
  assert.equal(r.status,202,data.kind);
  const update=executed.find(x=>x.startsWith('UPDATE devices SET'));
  assert.ok(update,data.kind+' missing access update');
  assert.match(update,/tailscale_synced=NULL/,data.kind+' must invalidate sync');
 }
});
