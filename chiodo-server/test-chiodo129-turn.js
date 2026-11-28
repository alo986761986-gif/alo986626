'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,tick}=require('./http.js');
function pass(n) {
 const g=new Game(n);
 g.players.forEach((p,i)=>p.name='P'+i);
 g.discard=[{id:'top',s:0,v:5}];g.suit=0;g.turn=0;g.penalty=0;g.pending=null;
 g.drawnPlayable=false;g.deck=[{id:'unplayable',s:2,v:4}];
 g.players[0].hand=[{id:'hand',s:1,v:8}];
 g.take(0);
 return g;
}
for(const n of [2,3,4])test('online '+n+' seats: PASSO transfers the turn',()=>{
 const g=pass(n);
 assert.equal(g.turn,1);
 assert.match(g.message,/PASSO/);
 assert.match(g.message,/tocca a P1/);
 assert.ok(g.turnDeadline>Date.now());
 assert.equal(g.event.text,'PASSO!');
});
test('online: a playable draw and forced +2 retain the turn',()=>{
 const g=new Game(2);
 g.turn=0;g.discard=[{id:'top',s:0,v:5}];g.suit=0;
 g.deck=[{id:'valid',s:0,v:8}];g.players[0].hand=[];
 g.take(0);assert.equal(g.turn,0);assert.equal(g.drawnPlayable,true);
 g.drawnPlayable=false;g.penalty=2;g.deck=[{id:'a',s:2,v:4},{id:'b',s:1,v:6}];
 g.take(0);assert.equal(g.turn,0);assert.equal(g.penalty,0);
});
test('online: closing last card rotates the hand opener and increments room revision',()=>{
 const g=new Game(4);
 g.players.forEach((p,i)=>p.name='P'+i);
 g.players[0].hand=[{id:'last',s:0,v:7}];g.discard=[{id:'top',s:0,v:5}];g.suit=0;g.turn=0;g.penalty=0;
 g.play(0,'last');
 assert.equal(g.ended,true);assert.equal(g.matchFinished,false);
 const room={game:g,revision:3,called:[],deadline:0,botDue:0};
 tick(room,100000);
 assert.equal(g.ended,true);assert.equal(room.revision,3);
 tick(room,106999);assert.equal(g.ended,true);
 tick(room,107000);
 assert.equal(g.ended,false);assert.equal(g.turn,1);
 assert.equal(room.revision,4);
 assert.equal(room.handClosedAt,0);
 g.round();assert.equal(g.turn,2);
 g.round();assert.equal(g.turn,3);
 g.round();assert.equal(g.turn,0);
});
test('online: eliminated seats are skipped when the new hand rotates',()=>{
 const g=new Game(4);g.roundStarter=1;
 g.players[2].score=121;g.players[3].score=121;
 g.round();assert.deepEqual(g.active,[0,1]);assert.equal(g.turn,0);
 g.round();assert.equal(g.turn,1);
});
test('online: completed match is not restarted by the automatic hand timer',()=>{
 const g=new Game(2);g.ended=true;g.matchFinished=true;
 const room={game:g,revision:10,called:[],deadline:0};
 tick(room,1000000);tick(room,1050000);
 assert.equal(g.ended,true);assert.equal(room.revision,10);
});
