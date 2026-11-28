'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const CPU=require('../app/src/main/assets/chiodo.js');
function pass(n){
 const g=new CPU(n);
 g.players.forEach((p,i)=>p.name='P'+i);
 g.discard=[{id:'top',s:0,v:5}];g.suit=0;g.turn=0;
 g.penalty=0;g.pending=null;g.drawnPlayable=false;
 g.deck=[{id:'unplayable',s:2,v:4}];
 g.players[0].hand=[{id:'own',s:1,v:8}];
 g.take(0);return g;
}
for(const n of [2,3,4])test('Chiodo offline '+n+' seats: PASSO advances turn',()=>{
 const g=pass(n);assert.equal(g.turn,1);
 assert.match(g.message,/PASSO/);assert.match(g.message,/tocca a/);
 assert.equal(g.event.text,'PASSO!');
 assert.ok(g.turnDeadline>Date.now());
});
test('Chiodo offline: valid draw and forced +2 keep turn',()=>{
 const g=new CPU(2);g.discard=[{id:'top',s:0,v:5}];g.suit=0;g.turn=0;
 g.deck=[{id:'playable',s:0,v:8}];g.penalty=0;g.players[0].hand=[];
 assert.equal(g.take(0),1);assert.equal(g.turn,0);assert.equal(g.drawnPlayable,true);
 g.drawnPlayable=false;g.penalty=2;
 g.deck=[{id:'a',s:2,v:3},{id:'b',s:3,v:4}];
 assert.equal(g.take(0),2);assert.equal(g.turn,0);assert.equal(g.penalty,0);
});
test('Chiodo offline: after hand closes opener rotates 0 1 2 3 0',()=>{
 const g=new CPU(4);
 g.players[0].hand=[{id:'last',s:0,v:7}];
 g.discard=[{id:'top',s:0,v:5}];g.suit=0;g.turn=0;g.penalty=0;
 g.play(0,'last');assert.equal(g.ended,true);assert.equal(g.matchFinished,false);
 for(const i of [1,2,3,0]){g.round();assert.equal(g.turn,i);}
});
test('Chiodo offline: eliminated seats are skipped',()=>{
 const g=new CPU(4);g.roundStarter=1;
 g.players[2].score=121;g.players[3].score=121;
 g.round();assert.deepEqual(g.active,[0,1]);assert.equal(g.turn,0);
 g.round();assert.equal(g.turn,1);
});
test('Chiodo online: Chat and Microphone are inside game settings only',()=>{
 const net=fs.readFileSync('app/src/main/assets/chiodo-network.js','utf8');
 const cpu=fs.readFileSync('app/src/main/assets/chiodo.js','utf8');
 const css=fs.readFileSync('app/src/main/assets/nc129-chiodo-settings.css','utf8');
 assert.ok(net.includes('NC129_CHIODO_ATTACH_COMMUNICATIONS'));
 assert.ok(net.includes('panel.insertBefore(liveHost,close)'));
 assert.ok(!net.includes('root.appendChild(liveHost);liveAvatarControls()'));
 assert.ok(net.includes("le('ch-mic').onclick"));
 assert.ok(net.includes("liveHost.querySelector('#ch-chat-form').onsubmit"));
 assert.ok(cpu.includes('global.NC129_CHIODO_ATTACH_COMMUNICATIONS?.(dlg)'));
 assert.ok(css.includes('#chiodo121-online>.ch-live{display:none!important}'));
});
