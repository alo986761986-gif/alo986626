/* Napoli Carte FX135: original-music startup and a compact lobby control.
 * No extra Audio instance: the existing NC74_MUSIC player remains authoritative.
 * Autoplay is not forced on a page with disabled music or an active table. */
(function(w,d){'use strict';
  if(w.NC135_LOBBY_MUSIC)return;
  let scheduled=false, lastPlayed=false, userInteracted=false;
  const music=()=>w.NC74_MUSIC;
  const isLobby=()=>!!d.querySelector('#root main.wrap .intro')&&!!d.querySelector('#root main.wrap .setup')&&!music()?.isInGame?.();
  function update(){
    scheduled=false;
    const intro=d.querySelector('#root main.wrap > .intro');
    if(!intro||!isLobby())return;
    let btn=intro.querySelector('.nc135-music');
    if(!btn){
      btn=d.createElement('button');btn.type='button';btn.className='nc135-music';
      btn.setAttribute('aria-label','Attiva o disattiva la musica di sottofondo');
      btn.addEventListener('click',()=>{
        const m=music();if(!m)return;
        userInteracted=true;
        m.toggle();
        update();
      });
      intro.appendChild(btn);
    }
    const m=music(),enabled=m?.isEnabled?.()!==false,playing=m?.isPlaying?.()===true;
    btn.setAttribute('aria-pressed',enabled?'true':'false');
    btn.textContent=enabled?(playing?'♫ Musica attiva · ON':'♫ Attiva musica · ON'):'♫ Musica · OFF';
    btn.title=enabled?'Disattiva musica di sottofondo':'Attiva musica di sottofondo';
    // The existing WebView music controller handles player playback and pause.
    if(enabled&&!playing&&userInteracted&&!m?.isInGame?.())m?.enable?.();
    lastPlayed=playing;
  }
  function schedule(){if(scheduled)return;scheduled=true;w.requestAnimationFrame(update);}
  d.addEventListener('pointerdown',e=>{
    if(e.target.closest?.('.nc135-music'))return;userInteracted=true;
    if(isLobby()&&music()?.isEnabled?.()&&!music()?.isPlaying?.())music()?.enable?.();
  },{capture:false,passive:true});
  d.addEventListener('keydown',e=>{
    if(!e.isTrusted)return;userInteracted=true;
    if(isLobby()&&music()?.isEnabled?.()&&!music()?.isPlaying?.())music()?.enable?.();
  },{passive:true});
  d.addEventListener('nc74:music-change',schedule);
  const boot=()=>{
    const root=d.getElementById('root');
    if(root)new MutationObserver(schedule).observe(root,{childList:true,subtree:false});
    schedule();
  };
  if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
  w.NC135_LOBBY_MUSIC={refresh:schedule};
})(window,document);
