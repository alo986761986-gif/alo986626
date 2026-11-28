/* NAPOLI CARTE FX132 - authoritative turn feedback, display only. */
(function(w,d){'use strict';
 if(w.NC132_TURN_FEEDBACK)return;
 const last=new WeakMap();let audio=null,unlocked=false;
 function turnSound(){
  if(!unlocked||w.localStorage?.getItem('nc3d_sound')==='off')return;
  try{
   const Audio=w.AudioContext||w.webkitAudioContext;if(!Audio)return;
   audio=audio||new Audio();if(audio.state==='suspended'){audio.resume().catch(()=>{});return;}
   const start=audio.currentTime;
   [659.25,880].forEach((hz,i)=>{const o=audio.createOscillator(),g=audio.createGain(),t=start+i*.105;
    o.type='sine';o.frequency.setValueAtTime(hz,t);g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(.075,t+.018);g.gain.exponentialRampToValueAtTime(.0001,t+.095);
    o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.105);
   });
   if(w.localStorage?.getItem('nc3d_vibration')!=='off')w.navigator?.vibrate?.(22);
  }catch(_){/* never interrupt a move */}
 }
 d.addEventListener('pointerdown',()=>{unlocked=true;},{capture:true,passive:true});
 d.addEventListener('keydown',()=>{unlocked=true;},{capture:true,passive:true});
 function show(host,s,kind){
  if(!host||!s||!host.isConnected)return;
  const active=s.status==='playing'&&Number.isInteger(Number(s.turn))&&Number(s.turn)>=0;
  const target=kind==='classic'?host.querySelector('.hudtop'):kind==='expansion'?host.querySelector('.ncx-game-meta'):host.querySelector('.ch-head,.ch65-header,.ch-titlebar');
  if(!target)return;
  let badge=target.querySelector('.nc132-turn-badge');
  if(!badge){badge=d.createElement('span');badge.className='nc132-turn-badge';badge.setAttribute('role','status');badge.setAttribute('aria-live','polite');target.append(badge);}
  if(!active){badge.hidden=true;last.delete(host);return;}
  const turn=Number(s.turn),mine=turn===Number(s.seat),player=(s.players||[])[turn];
  if(!player){badge.hidden=true;return;}
  const person=String(player.name||'Giocatore').slice(0,32);
  badge.hidden=false;badge.classList.toggle('mine',mine);
  const label=mine?'🟢 TOCCA A TE':'⏳ TURNO DI '+person;
  if(badge.textContent!==label)badge.textContent=label;
  host.classList.toggle('nc132-my-turn',mine);
  const key=String(s.roomId||s.id||s.game||kind)+'|'+turn+'|'+String(s.round||s.handNumber||'');
  const previous=last.get(host);
  if(previous!==key){last.set(host,key);if(mine&&previous!==undefined)turnSound();}
 }
 w.NC132_TURN_FEEDBACK=show;
 const original=w.drawGame;
 if(typeof original==='function'){w.drawGame=function(s){const result=original.apply(this,arguments);show(d.getElementById('root'),s,'classic');return result;};}
 const chiodo=w.NC_CHIODO_TABLE;
 if(typeof chiodo==='function'){w.NC_CHIODO_TABLE=function(root,s){const result=chiodo.apply(this,arguments);show(root,s,'chiodo');return result;};}
})(window,document);
