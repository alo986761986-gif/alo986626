'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const core=require('./banco92-core.js');
const royale=require('./banco170.js');
test('valid stakes, conservation and exact split',()=>{
 for(const stake of royale.STAKES)for(const seats of royale.CAPACITY){
  const pot=stake*seats;const shares=royale.potShares(pot);assert.equal(shares.reduce((a,b)=>a+b,0),pot);
  for(const amount of shares)for(let k=1;k<=seats;k++){const parts=royale.split(amount,Array.from({length:k},(_,i)=>'u'+i));assert.equal(parts.reduce((s,p)=>s+p.amount,0),amount);assert.ok(Math.max(...parts.map(p=>p.amount))-Math.min(...parts.map(p=>p.amount))<=1);}
 }
 for(const stake of [-50,1,1001,100.5,'100',null,undefined])assert.throws(()=>royale.validateOptions({stake,capacity:4}));
});
test('192 full matches: no duplicate numbers, all awards, exact balance',()=>{
 let draws=0;
 for(const n of royale.CAPACITY)for(let j=0;j<48;j++){
  const people=Array.from({length:n},(_,i)=>({uid:'u'+i,tickets:Array.from({length:j%3+1},()=>core.createTicket())}));const state=royale.createState(people,0);state.pot=royale.STAKES[j%royale.STAKES.length]*n;let total=0,ended=false;
  while(!ended){const r=royale.advanceOne(state,people);total+=r.payouts.reduce((s,x)=>s+x.amount,0);ended=r.finished;draws++;assert.ok(state.drawn.length<=90);}
  assert.equal(new Set(state.drawn).size,state.drawn.length);assert.equal(Object.keys(state.awards).length,5);assert.equal(total,state.pot);
 }
 console.log('FX170 simulated draws:',draws);
});
test('private quotes and disabled routes fail closed, legacy routes preserved',async()=>{
 const old=process.env.BANCO_ROYALE_ENABLED;delete process.env.BANCO_ROYALE_ENABLED;
 try{const send=(status,body)=>({status,body});assert.deepEqual((await royale.route({method:'GET'},send,'/banco170/capabilities')).body.enabled,false);assert.equal((await royale.route({method:'POST'},send,'/banco170/join')).status,503);assert.equal((await royale.route({method:'GET'},send,'/banco170/create')).status,405);assert.equal((await royale.route({method:'GET'},send,'/banco170/unknown')).status,404);}
 finally{if(old===undefined)delete process.env.BANCO_ROYALE_ENABLED;else process.env.BANCO_ROYALE_ENABLED=old;}
 const http=fs.readFileSync(require.resolve('./http.js'),'utf8');for(const path of ['/banco92/','/chiodo/join','/market/','/social/','/play/verify','/banco170/'])assert.ok(http.includes(path));assert.ok(http.includes("Content-Type, Authorization, X-Firebase-Token"));
});
