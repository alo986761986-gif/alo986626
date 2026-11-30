'use strict';
const assert=require('node:assert/strict'),e=require('./http.js');
for(const [n,format] of [[2,'individual'],[3,'individual'],[4,'individual'],[4,'pairs']]){
 const h=e.join(n,'Host',{private:true,privateExpected:n,format,royale165:true});
 assert.throws(()=>e.join(n,'Old',{invite:h.state.code,format}),/Aggiorna/);
 const ts=[h.token];for(let i=1;i<n;i++)ts.push(e.join(n,'Guest '+i,{invite:h.state.code,format,royale165:true}).token);
 let st=e.state(ts[0]);const g=e.auth(ts[0]).room.game;
 for(let r=1;r<=6;r++){assert.equal(st.royale.round,r);assert.equal(st.royale.rounds,6);assert.equal(st.royale.betOpen,true);assert.equal(st.hand.length,0);assert.equal(st.top,undefined);
 assert.throws(()=>e.move(ts[0],{type:'draw',revision:st.revision,match:1,round:r}),/Conferma/);
 for(const amount of [r*50-50,1050,r*50+1,'1000',null])assert.throws(()=>e.move(ts[0],{type:'bet',match:1,round:r,amount}),/non valida/);
 let pot=0;
 for(let i=0;i<n;i++){const amount=i===0?1000:r*50+50*i;pot+=amount;st=e.move(ts[i],{type:'bet',match:1,round:r,amount});assert.equal(st.royale.pot,pot);assert.equal(e.move(ts[i],{type:'bet',match:1,round:r,amount}).royale.pot,pot);assert.equal(st.royale.betOpen,i<n-1);}
 const closer=r%2===0?1:0;g.players[closer].hand=[];g.pending={i:closer,c:{v:3},calls:[]};g.resolve([]);
 st=e.state(ts[0]);assert.equal(st.status,'finished');assert.equal(st.royale.history.length,r);assert.equal(st.royale.history.at(-1).payouts.reduce((a,b)=>a+b,0),pot);assert.equal(st.royale.wins.reduce((a,b)=>a+b,0),r);
 for(const t of ts)st=e.move(t,{type:'next',match:1,round:r});assert.equal(st.royale.round,r+1);assert.equal(st.id,h.state.id);
 }
 assert.equal(st.royale.stake,0);assert.equal(st.royale.betOpen,false);assert.equal(st.royale.pot,0);g.players[0].hand=[];g.pending={i:0,c:{v:3},calls:[]};g.resolve([]);st=e.state(ts[0]);
 assert.equal(st.royale.complete,true);assert.equal(st.royale.bonus.reduce((a,b)=>a+b,0),100);assert.equal(st.royale.wins[0],3);
 for(const t of ts)st=e.move(t,{type:'rematch',match:1,round:7});assert.equal(st.royale.matchNumber,2);assert.equal(st.royale.round,1);
 for(const t of ts)e.leave(t);
}
const old=e.join(2,'Classic','individual'),newRoom=e.join(2,'Royale',{royale165:true});assert.notEqual(old.state.id,newRoom.state.id);e.leave(old.token);e.leave(newRoom.token);
console.log('Chiodo Royale: 2,3,4 players and pairs, no cards before bets, 1000 max, six rounds, free tie-break, bonus, rematch, classic isolation OK');