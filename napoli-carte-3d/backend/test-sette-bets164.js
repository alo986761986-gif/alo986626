'use strict';
const assert=require('node:assert/strict'),e=require('./engine.js');
for(const [seats,format] of [[2,'individual'],[4,'individual'],[4,'pairs']]){
 const h=e.join({game:'sette',seats,format,private:true,privateExpected:seats,royale:true,betSelect:true,name:'Host'});
 assert.throws(()=>e.join({invite:h.code,royale:true,name:'Old'}),/Aggiorna/);
 const ts=[h.token];for(let i=1;i<seats;i++)ts.push(e.join({invite:h.code,royale:true,betSelect:true,name:'Guest '+i}).token);
 let st=e.state(ts[0]),n=0;
 while(!st.royale.complete){const r=st.royale.round,min=r<=11?r*50:0;assert.ok(r<=200);let pot=0;
  if(min){assert.equal(st.royale.betOpen,true);assert.equal(st.deckCount,0);assert.equal(st.turn,-1);assert.equal(st.hand.length,0);
   assert.throws(()=>e.action(ts[0],{action:'stand',match:st.matchNumber,round:r}),/turno/);
   for(const amount of [min-50,min+1,1050,'100',-50,null,1.5])assert.throws(()=>e.action(ts[0],{action:'bet',match:st.matchNumber,round:r,amount}),/Puntata non valida/);
   for(let i=0;i<seats;i++){const amount=min+50*i;pot+=amount;st=e.action(ts[i],{action:'bet',match:st.matchNumber,round:r,amount});assert.equal(st.royale.pot,pot);assert.equal(st.royale.betOpen,i<seats-1);assert.equal(e.action(ts[i],{action:'bet',match:st.matchNumber,round:r,amount}).royale.pot,pot);assert.throws(()=>e.action(ts[i],{action:'bet',match:st.matchNumber,round:r,amount:amount+50}),/confermata/);if(i<seats-1)assert.equal(st.deckCount,0);}
  }else{assert.equal(st.royale.betOpen,false);assert.equal(st.royale.pot,0);}
  for(let i=0;i<80&&st.status==='playing';i++)st=e.action(ts[st.turn],{action:'stand',match:st.matchNumber,round:r});
  assert.equal(st.status,'finished');assert.equal(st.royale.history.length,++n);assert.equal(st.royale.history.at(-1).pot,pot);assert.equal(st.royale.history.at(-1).payouts.reduce((a,b)=>a+b,0),pot);assert.ok(st.setteCards.flat().every(Boolean));
  if(!st.royale.complete){for(const token of ts)st=e.action(token,{action:'nextRound',match:st.matchNumber,round:r});assert.equal(st.royale.round,r+1);assert.equal(st.roomId,h.roomId);}
 }
 assert.equal(st.royale.bonus.reduce((a,b)=>a+b,0),100);assert.equal(st.royale.finalWinners.length,1);for(const token of ts)st=e.action(token,{action:'rematch',round:1});assert.equal(st.royale.round,1);assert.equal(st.royale.betOpen,true);
}
const a=e.join({game:'sette',seats:2,royale:true,name:'Legacy'}),b=e.join({game:'sette',seats:2,royale:true,betSelect:true,name:'New'});assert.notEqual(a.roomId,b.roomId);
const bot=e.join({game:'sette',seats:2,royale:true,betSelect:true,bot:true,name:'Solo'});let st=e.state(bot.token);assert.equal(st.royale.pot,50);assert.equal(st.royale.bets[1],50);st=e.action(bot.token,{action:'bet',round:1,match:1,amount:150});assert.equal(st.royale.pot,200);assert.equal(st.royale.betOpen,false);
const old=e.join({game:'sette',seats:2,royale:true,bot:true,name:'Old'});assert.equal(e.state(old.token).royale.version,163);assert.equal(e.state(old.token).royale.pot,100);
const other=e.join({game:'scopa',seats:2,royale:true,betSelect:true,bot:true,name:'Other'});assert.equal(e.state(other.token).royale,undefined);
console.log('Royale 164: custom bets, private cards before all consent, variable pot, bounds, duplicate protection, 11 rounds, rematch, legacy isolation OK');