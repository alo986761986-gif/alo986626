'use strict';
const assert=require('node:assert/strict');
const e=require('./engine.js');
const realNow=Date.now;let time=realNow();
Date.now=()=>time;
try{
 for(const game of Object.keys(e.RULES)){
  const a=e.join({game,seats:4,private:true,privateExpected:2,name:'Host'});
  time+=120000;e.matchTick();assert.equal(e.state(a.token).status,'waiting');
  const b=e.join({invite:a.code,name:'Guest'});
  const av=e.state(a.token),bv=e.state(b.token);
  assert.equal(av.status,'playing');assert.equal(av.roomId,bv.roomId);
  assert.equal(av.players.filter(p=>p.bot).length,2);
 }
 const a=e.join({game:'scopone',seats:4,private:true,privateExpected:4,name:'Host'});
 const b=e.join({invite:a.code,name:'Guest'});
 assert.equal(e.state(a.token).status,'waiting');
 time+=29999;assert.equal(e.state(a.token).status,'waiting');
 time++;assert.equal(e.state(b.token).status,'playing');
 const p=e.join({game:'scopa',seats:2,name:'Public'});
 time+=30000;assert.equal(e.state(p.token).status,'playing');
 console.log('Private invitation start: all six classic games; grace and public matchmaking OK');
}finally{Date.now=realNow;}