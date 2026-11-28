'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const game=require('./engine.js');
const cases=[['scopa',2],['scopone',4],['briscola',2],['asso',2],['ruba',2],['sette',2]];
for(const [id,seats] of cases){
 test(id+' - server enforces and paces each CPU turn',()=>{
  let time=Date.now();const original=Date.now;
  Date.now=()=>time;
  try{
   const {token,roomId}=game.join({game:id,seats,name:'Persona',bot:true});
   let s=game.state(token);
   assert.equal(s.turn,0);assert.equal(s.status,'playing');
   let move;
   if(id==='sette')move={action:'stand'};
   else{const first=s.hand[0];move={card:first.id,...game.opts(token,first.id).options[0]};}
   s=game.action(token,move);
   assert.equal(s.turn,1,'CPU turn must be visible after human move');
   assert.equal(s.turnRevision,0);
   assert.throws(()=>game.action(token,move),/Non è il tuo turno/,'outside-turn actions rejected');
   s=game.state(token);assert.equal(s.turn,1,'CPU does not jump in same poll');
   time+=900;s=game.state(token);assert.equal(s.turn,1,'CPU waits at least 950 ms');
   time+=51;s=game.state(token);
   assert.equal(s.turnRevision,1,'exactly one bot move per poll');
   const revision=s.turnRevision;
   s=game.state(token);assert.equal(s.turnRevision,revision,'no instantaneous second bot move');
   if(s.status==='playing'&&s.players[s.turn]?.bot){
    time+=951;s=game.state(token);assert.equal(s.turnRevision,revision+1);
   }
   game.leave(token);
  }finally{Date.now=original;}
 });
}
test('classical turn metadata is present in snapshot and state',()=>{
 const {token,roomId}=game.join({game:'scopa',seats:2,name:'Verifica',bot:true});
 const state=game.state(token);assert.equal(typeof state.turnRevision,'number');
 assert.equal(state.turn,0);assert.equal(state.players.length,2);
 game.leave(token);
});
