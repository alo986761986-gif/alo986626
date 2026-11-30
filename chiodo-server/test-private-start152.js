'use strict';
const assert=require('node:assert/strict');
const ch=require('./http.js'), exp=require('./games/expansion-session.js'), banco=require('./banco92.js');
const realNow=Date.now;let time=realNow();Date.now=()=>time;
try{
 for(const [n,format] of [[2,'individual'],[3,'individual'],[4,'individual'],[4,'pairs']]){
  const a=ch.join(n,'Host',{private:true,privateExpected:2,format});time+=120000;
  assert.equal(ch.state(a.token).status,'waiting');
  const b=ch.join(n,'Guest',{invite:a.state.code,format});
  assert.equal(b.state.status,'playing');assert.equal(b.state.id,a.state.id);assert.equal(b.state.realCount,2);assert.equal(b.state.botCount,n-2);
  ch.leave(a.token);ch.leave(b.token);
 }
 const svc=exp.createService({now:()=>time});
 for(const g of exp.catalog()){
  const seats=Math.max(...g.seats);
  const a=svc.join({game:g.id,seats,private:true,privateExpected:2,name:'Host'});
  time+=120000;assert.equal(svc.state(a.token).status,'waiting');
  const b=svc.join({game:g.id,seats,invite:a.state.code,name:'Guest'});
  assert.equal(b.state.status,'playing',g.id);assert.equal(b.state.roomId,a.state.roomId);assert.equal(b.state.humanCount,2);assert.equal(b.state.botCount,seats-2);
  svc.leave(a.token);svc.leave(b.token);
 }
 const r={status:'waiting',mode:'private',capacity:12,state:{privateExpected:2}},p=[{uid:'a',nickname:'Host'}];
 assert.equal(banco.simulate(r,p,time),false);p.push({uid:'b',nickname:'Guest'});
 assert.equal(banco.simulate(r,p,time),true);assert.equal(r.status,'playing');assert.equal(r.state.deck.length,90);
 const old={status:'waiting',mode:'private',capacity:12,state:{}};banco.simulate(old,p,time);assert.equal(old.status,'waiting');time+=30000;banco.simulate(old,p,time);assert.equal(old.status,'playing');
 console.log('Private invitation start: Chiodo, expansion catalog, Banco OK');
}finally{Date.now=realNow;}