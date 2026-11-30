'use strict';
const assert=require('node:assert/strict'),e=require('./engine.js');
const realNow=Date.now;let time=realNow();Date.now=()=>time;
function finish(tokens){let s=e.state(tokens[0]);for(let i=0;i<60&&s.status==='playing';i++){if(s.players[s.turn].bot){time+=1001;s=e.state(tokens[0]);}else s=e.action(tokens[s.turn],{action:'stand'});}assert.equal(s.status,'finished');return s;}
try{
 const a=e.join({game:'sette',seats:2,bot:true,name:'NicknameCompleto12345678'});let s=finish([a.token]);const names=s.players.map(p=>p.name),room=s.roomId;
 s=e.action(a.token,{action:'rematch',round:1});assert.equal(s.status,'playing');assert.equal(s.matchNumber,2);assert.equal(s.roomId,room);assert.deepEqual(s.players.map(p=>p.name),names);assert.equal(e.action(a.token,{action:'rematch',round:1}).matchNumber,2);
 const h=e.join({game:'sette',seats:2,private:true,privateExpected:2,name:'HostNickname123456789012'}),g=e.join({invite:h.code,name:'GuestNickname12345678901'});s=finish([h.token,g.token]);assert.equal(s.players[0].name,'HostNickname123456789012');
 assert.equal(e.action(h.token,{action:'rematch',round:1}).status,'finished');assert.equal(e.action(h.token,{action:'rematch',round:1}).rematch.votes.length,1);s=e.action(g.token,{action:'rematch',round:1});assert.equal(s.status,'playing');assert.equal(s.matchNumber,2);assert.equal(e.state(h.token).roomId,s.roomId);
 finish([h.token,g.token]);e.leave(g.token);assert.throws(()=>e.action(h.token,{action:'rematch',round:2}),/avversario/);
 console.log('Sette e Mezzo: CPU + online, same room/nicknames, duplicate and leave protections OK');
}finally{Date.now=realNow;}