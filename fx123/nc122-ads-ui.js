/* Napoli Carte FX: native adaptive banner and post-game interstitial bridge.
   No ads above gameplay cards; only real terminal result transitions trigger interstitial. */
(function (w,d) {
  'use strict';
  if(w.NC_FX_ADS) return;
  var lastScreen='', pending=0, lastProbe=0, hasPlayed=false, showedForCurrentMatch=false;
  function getScreen(){
    var market=d.getElementById('nc-market83');
    if(market && market.getClientRects().length) return 'market';
    var root=d.getElementById('root');
    if(root && (root.querySelector('.setup,main.wrap .intro,.nc98-launcher') || root.querySelector('main.wrap .intro'))) return 'home';
    return 'game';
  }
  function results(){
    var root=d.getElementById('root'), scope=root||d;
    if(scope.querySelector('[data-ch-match-finished="true"]'))return 'chiodo';
    if(scope.querySelector('.scoreboard'))return 'classico';
    var x=scope.querySelector('#ncx-result h2');
    if(x && /partita conclusa|hai vinto/i.test(x.textContent||''))return 'espansione';
    var b=scope.querySelector('.nc91-actions button[data-nc91="draw"]:disabled');
    if(b && /partita finita/i.test(b.textContent||''))return 'banco';
    return '';
  }
  function isActive(){
    var root=d.getElementById('root'), scope=root||d;
    return !!scope.querySelector('.board,.ch-arena,#ncx-hand,#nc91-game,.nc91-actions button[data-nc91="draw"]:not([disabled])');
  }
  function evaluate(){
    pending=0;
    var screen=getScreen();
    if(screen!==lastScreen){
      lastScreen=screen;
      try{w.NCFxAdsNative?.screen?.(screen);}catch(e){}
    }
    if(screen!=='game'){
      hasPlayed=false;showedForCurrentMatch=false;return;
    }
    var ended=results();
    if(!ended){if(isActive()){hasPlayed=true;showedForCurrentMatch=false;}return;}
    if(!hasPlayed||showedForCurrentMatch)return;
    showedForCurrentMatch=true;
    var suffix=String(Date.now())+String(Math.floor(Math.random()*999999));
    w.NC_FX_MATCH_COMPLETE(ended,suffix);
  }
  function schedule(){
    if(pending) return;
    // Throttle DOM mutation work for older devices, never block gameplay.
    var now=Date.now(),delay=Math.max(0,360-(now-lastProbe));
    pending=w.setTimeout(function(){lastProbe=Date.now();evaluate();},delay);
  }
  function attach(){
    var root=d.getElementById('root');
    if(root)new MutationObserver(schedule).observe(root,{childList:true,subtree:true});
    if(d.body)new MutationObserver(schedule).observe(d.body,{childList:true});
    schedule();
  }
  var lastMatch='';
  w.NC_FX_MATCH_COMPLETE=function(gameId, uniqueMatchId){
    var key=String(gameId||'')+':'+String(uniqueMatchId||'');
    if(!/^[A-Za-z0-9_:.-]{6,100}$/.test(key)||key===lastMatch)return false;
    lastMatch=key;
    try{w.NCFxAdsNative?.matchFinished?.(key);}catch(e){return false;}
    return true;
  };
  w.NC_FX_ADS={sync:schedule,getScreen:getScreen};
  if(d.readyState==='loading') d.addEventListener('DOMContentLoaded',attach,{once:true});
  else attach();
})(window,document);