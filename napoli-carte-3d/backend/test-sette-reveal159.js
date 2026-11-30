'use strict';
const assert=require('node:assert/strict'),e=require('./engine.js');
for(const seats of [2,4]){
 const h=e.join({game:'sette',seats,private:true,privateExpected:seats,name:'Host'});
 const tokens=[h.token];for(let i=1;i<seats;i++)tokens.push(e.join({game:'sette',seats,invite:h.code,name:'Guest '+i}).token);
 let st=e.state(h.token);assert.equal(st.status,'playing');
 for(let i=0;i<seats;i++)for(let j=0;j<seats;j++){const v=e.state(tokens[i]);assert.equal(v.setteCards[j].length,1);assert.equal(v.setteCards[j][0]===null,i!==j);}
 st=e.action(h.token,{action:'hit'});const remote=e.state(tokens[1]);assert.equal(remote.setteCards[0][0],null);assert.equal(remote.setteCards[0][1].id,st.hand[1].id);
 for(let n=0;n<40&&st.status==='playing';n++)st=e.action(tokens[st.turn],{action:'stand'});
 assert.equal(st.status,'finished');for(const t of tokens)assert.ok(e.state(t).setteCards.flat().every(Boolean));
 for(const t of tokens)st=e.action(t,{action:'rematch',round:1});assert.equal(st.matchNumber,2);assert.equal(e.state(tokens[1]).setteCards[0][0],null);
}
const a=e.join({game:'scopa',seats:2,bot:true,name:'Other'});assert.equal(e.state(a.token).setteCards,undefined);
console.log('Sette e Mezzo: public draws, private initial cards, final reveal, rematch and other games OK');