'use strict';
const assert=require('node:assert/strict'),e=require('./engine.js');
const realNow=Date.now;let time=realNow();Date.now=()=>time;
try{
 for(const [seats,format] of [[2,'individual'],[4,'individual'],[4,'pairs']]){
  const h=e.join({game:'sette',seats,format,private:true,privateExpected:seats,royale:true,name:'Host'});
  assert.throws(()=>e.join({invite:h.code,name:'Old'}),/Aggiorna/);
  const ts=[h.token];for(let i=1;i<seats;i++)ts.push(e.join({invite:h.code,royale:true,name:'Guest '+i}).token);
  let s=e.state(ts[0]),count=0;
  while(!s.royale.complete){
   const q=s.royale;assert.ok(q.round<=120);assert.equal(q.stake,q.round<=11?q.round*50:0);assert.equal(q.pot,q.stake*seats);
   assert.equal(s.banker,(seats-1+q.round-1)%seats);
   assert.equal(s.roomId,h.roomId);
   assert.equal(e.state(ts[1]).setteCards[0][0],null);
   for(let i=0;i<60&&s.status==='playing';i++)s=e.action(ts[s.turn],{action:'stand',match:s.matchNumber,round:q.round});
   assert.equal(s.status,'finished');assert.equal(s.royale.history.length,++count);assert.equal(s.royale.history.at(-1).payouts.reduce((a,b)=>a+b,0),q.pot);assert.ok(s.setteCards.flat().every(Boolean));
   if(!s.royale.complete){for(const token of ts)s=e.action(token,{action:'nextRound',match:s.matchNumber,round:q.round});assert.equal(s.royale.round,q.round+1);assert.equal(e.action(ts[0],{action:'nextRound',match:s.matchNumber,round:q.round}).royale.round,q.round+1);assert.throws(()=>e.action(ts[s.turn],{action:'stand',match:s.matchNumber,round:q.round}),/Round cambiato/);}
  }
  assert.ok(s.royale.round>=11);assert.equal(s.royale.finalWinners.length,1);assert.equal(s.royale.bonus.reduce((a,b)=>a+b,0),100);assert.equal(s.royale.wins[s.royale.finalWinners[0]],Math.max(...s.royale.wins));
  for(const token of ts)s=e.action(token,{action:'rematch',round:1});assert.equal(s.matchNumber,2);assert.equal(s.royale.round,1);
 }
 const old=e.join({game:'sette',seats:2,bot:true,name:'Legacy'});assert.equal(e.state(old.token).royale,undefined);
 const a=e.join({game:'sette',seats:2,name:'Classic'}),b=e.join({game:'sette',seats:2,royale:true,name:'Royale'});assert.notEqual(a.roomId,b.roomId);
 const other=e.join({game:'scopa',seats:2,royale:true,bot:true,name:'Other'});assert.equal(e.state(other.token).royale,undefined);
 console.log('Royale series: 2 and 4 seats, teams, round sequencing, consent, reveal, payouts, bonus, legacy isolation OK');
}finally{Date.now=realNow;}