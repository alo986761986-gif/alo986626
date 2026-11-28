#!/usr/bin/env python3
"""FX132: make CPU turn-by-turn in both restored classic engines; UI cues all games."""
from pathlib import Path
import sys
def patch(a):
    a=Path(a)
    p=a/'index.html';s=p.read_text('utf8')
    old="""function botStep(r){let limit=300;while(r.status==='playing'&&r.players[r.turn]?.bot&&limit-->0){const seat=r.turn, p=r.players[seat];if(r.game==='sette'){
 const total=p.hand.reduce((n,c)=>n+value(c),0);play(r,seat,{action:total<5.5?'hit':'stand'});
 }else{
 const card=p.hand[0];if(!card)break;const ch=getChoices(r,seat,card.id)[0];play(r,seat,{card:card.id,...ch});
 }}if(limit<=0)log(r,'Limite mosse automatiche raggiunto.');}"""
    new="""// FX132: CPU actions proceed individually, keeping each turn visible.
const NC132_CPU_DELAY=950;
function botStep(r){
 if(r.status!=='playing'||!r.players[r.turn]?.bot){r.botTurnAfter=0;return false;}
 const at=now();
 if(!r.botTurnAfter){r.botTurnAfter=at+NC132_CPU_DELAY;return false;}
 if(at<r.botTurnAfter)return false;
 const seat=r.turn,p=r.players[seat];
 if(r.game==='sette'){
  const total=p.hand.reduce((n,c)=>n+value(c),0);
  play(r,seat,{action:total<5.5?'hit':'stand'});
 }else{
  const card=p.hand[0];
  if(!card){r.botTurnAfter=at+NC132_CPU_DELAY;return false;}
  const choices=getChoices(r,seat,card.id);
  if(!choices.length){r.botTurnAfter=at+NC132_CPU_DELAY;return false;}
  play(r,seat,{card:card.id,...choices[0]});
 }
 r.turnRevision=(r.turnRevision||0)+1;
 r.botTurnAfter=r.status==='playing'&&r.players[r.turn]?.bot?at+NC132_CPU_DELAY:0;
 return true;
}"""
    for old_value,new_value,count,label in [
      (old,new,2,'classic CPU'),
      ('function start(r){r.deck=shuffle(deck40());','function start(r){r.botTurnAfter=0;r.turnRevision=0;r.deck=shuffle(deck40());',2,'classic initial state'),
      ('function state(token){const {r,seat}=auth(token);botStep(r);return {','function state(token){const {r,seat}=auth(token);botStep(r);return {turnRevision:r.turnRevision||0,',2,'classic revision')
    ]:
        if s.count(old_value)!=count:raise RuntimeError('FX132 unexpected source '+label)
        s=s.replace(old_value,new_value)
    assert "stateCache.turn!==stateCache.seat" in s
    assert "r.turn!==seat)throw new Error('Non è il tuo turno')" in s
    tag='<link rel="stylesheet" href="nc132-turn-feedback.css?v=132"><script src="nc132-turn-feedback.js?v=132"></script>'
    if s.count('</body>')!=1 or tag in s:raise RuntimeError('FX132 entrypoint mismatch')
    s=s.replace('</body>',tag+'</body>',1);p.write_text(s,'utf8')
    p=a/'expansion-ui.js';s=p.read_text('utf8')
    mark='    tickClock(); dialog();\n  }'
    if s.count(mark)!=1:raise RuntimeError('FX132 expansion render mismatch')
    s=s.replace(mark,"    tickClock(); dialog();\n    w.NC132_TURN_FEEDBACK?.(host,s,'expansion');\n  }",1)
    p.write_text(s,'utf8')
    print('PASS FX132 classic offline and expansion turn integration')
if __name__=='__main__':
    if len(sys.argv)!=2:sys.exit('Expected restored asset directory')
    patch(sys.argv[1])
