(function(g,f){if(typeof module!=='undefined'&&module.exports)module.exports=f();else g.NC165_CORE=f();})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
const rounds=6,min=r=>r>=1&&r<=rounds?r*50:0;
const group=(g,i)=>g.format==='pairs'?i%2:i;
function seats(g,groups){return g.players.map((_,i)=>i).filter(i=>groups.includes(group(g,i)));}
function split(g,amount,groups){const ss=seats(g,groups),out=g.players.map(()=>0);if(ss.length)ss.forEach((i,j)=>out[i]=Math.floor(amount/ss.length)+(j<amount%ss.length?1:0));return out;}
function prepare(g){
 const q=g.royale,m=min(q.round);
 q.bets=g.players.map(p=>p.bot||m===0?m:null);q.betOpen=q.bets.some(x=>x===null);q.votes=[];
 Object.assign(g,{matchFinished:false,isDraw:false,resultText:'',winners:[],ended:false,pending:null,turn:-1,turnDeadline:0,penalty:0,drawnPlayable:false,deck:[],discard:[],event:null,suit:0,active:g.players.map((_,i)=>i)});
 g.players.forEach(p=>p.hand=[]);g.message=q.round<=rounds?'Round '+q.round+'/'+rounds+' · Conferma la puntata':'Spareggio gratuito';
 if(!q.betOpen)g.round();
}
function init(g,match=1){g.players.forEach(p=>p.score=0);g.roundStarter=null;g.royale={version:165,matchNumber:match,round:1,wins:Array(g.format==='pairs'?2:g.players.length).fill(0),history:[],leaders:[],finalWinners:[],complete:false};prepare(g);}
function maybeStart(g){const q=g.royale;if(q.betOpen&&q.bets.every(Number.isSafeInteger)){q.betOpen=false;g.round();}}
function bet(g,seat,m){
 const q=g.royale;if(!q||m.match!==q.matchNumber)throw Error('Partita cambiata');
 if(Number.isInteger(m.round)&&m.round<q.round)return false;
 const floor=min(q.round),n=m.amount;
 if(m.round!==q.round||!Number.isSafeInteger(n)||n<floor||n>(floor?1000:0)||n%50)throw Error('Puntata non valida');
 if(q.bets[seat]!==null){if(q.bets[seat]===n)return false;throw Error('Puntata già confermata');}
 if(!q.betOpen||g.ended||g.players[seat].bot)throw Error('Puntate chiuse');
 q.bets[seat]=n;maybeStart(g);return true;
}
function finish(g,closer){
 const q=g.royale;if(q.complete||q.history.some(x=>x.round===q.round))return;
 const winner=group(g,closer),stake=min(q.round),pot=q.bets.reduce((a,b)=>a+b,0),winners=[winner];
 if(q.round<=rounds)q.wins[winner]++;
 q.history.push({round:q.round,stake,bets:q.bets.slice(),pot,winners,payouts:split(g,pot,winners)});
 if(q.round===rounds){const best=Math.max(...q.wins);q.leaders=q.wins.map((n,i)=>n===best?i:-1).filter(i=>i>=0);}
 if(q.round>rounds&&q.leaders.includes(winner))q.leaders=[winner];
 if(q.round>=rounds&&q.leaders.length===1){q.complete=true;q.finalWinners=q.leaders.slice();}
 g.matchFinished=q.complete;g.isDraw=false;g.winners=seats(g,q.complete?q.finalWinners:winners);
 if(g.format==='pairs')g.teamScores=[g.players[0].score+g.players[2].score,g.players[1].score+g.players[3].score];
 const label=i=>g.format==='pairs'?'Squadra '+(i+1):g.players[i].name;
 g.resultText=q.complete?'VITTORIA FINALE · '+label(q.finalWinners[0])+' · '+q.wins[q.finalWinners[0]]+' round vinti':(q.round<=rounds?'ROUND '+q.round+' VINTO · ':'SPAREGGIO · ')+label(winner);
 g.message=g.resultText;
}
function advance(g){const q=g.royale;if(g.ended&&g.players.every((p,i)=>p.bot||q.votes.includes(i))){if(q.complete)init(g,q.matchNumber+1);else{q.round++;prepare(g);}return true;}return false;}
function next(g,seat,m){
 const q=g.royale;if(!q)throw Error('Royale non disponibile');
 if(m.type==='rematch'&&m.match===q.matchNumber-1)return false;
 if(m.match!==q.matchNumber)throw Error('Partita cambiata');if(Number.isInteger(m.round)&&m.round<q.round)return false;
 if(m.round!==q.round||!g.ended||(m.type==='rematch')!==q.complete)throw Error('Round non disponibile');
 if(q.votes.includes(seat))return false;q.votes.push(seat);advance(g);return true;
}
function view(g){const q=g?.royale;if(!q)return undefined;return {...q,bets:q.bets.slice(),votes:q.votes.slice(),wins:q.wins.slice(),history:q.history.map(x=>({...x,bets:x.bets.slice(),payouts:x.payouts.slice(),winners:x.winners.slice()})),leaders:q.leaders.slice(),finalWinners:q.finalWinners.slice(),rounds,stake:min(q.round),maxStake:q.round<=rounds?1000:0,pot:q.bets.reduce((a,b)=>a+(b??0),0),bonus:q.complete?split(g,100,q.finalWinners):g.players.map(()=>0)};}
return {rounds,min,init,bet,next,finish,view,maybeStart,advance};
});
