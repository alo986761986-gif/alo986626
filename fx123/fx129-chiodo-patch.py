#!/usr/bin/env python3
"""Apply Chiodo 121 turn / game-settings fix to restored Android assets.

All replacements are fail-closed. Leaves AdMob rewarded video, wallet, and other
game engines unchanged. Executed after fx123/prepare.py unpacks FIX121 assets.
"""
from pathlib import Path
import sys

def one(src, old, new, name):
    count=src.count(old)
    if count!=1:
        raise RuntimeError(f"FX129 {name}: unexpected source ({count} matches)")
    return src.replace(old,new,1)

def apply(asset_dir):
    base=Path(asset_dir)
    path=base/'chiodo.js'
    code=path.read_text('utf-8')
    code=one(code,'this.turn=this.active[0];this.penalty=0;',
        'const previousStarter=this.roundStarter;this.turn=previousStarter==null?this.active[0]:(this.active.find(seat=>seat>previousStarter)??this.active[0]);this.roundStarter=this.turn;this.penalty=0;',
        'offline rotate starter')
    code=one(code,'this.turn=keep?i:this.next(i);if(!keep){',
        "this.turn=keep?i:this.next(i);if(!keep)this.message+=' - tocca a '+this.players[this.turn].name;if(!keep){",
        'offline pass')
    code=one(code,
        "(canNext?'<button id=\"ch-next\">Prossima mano</button>':'<button id=\"ch-new\">Nuova partita</button>');}else if(g.pending){",
        "(canNext?'<button id=\"ch-next\">Prossima mano</button><small class=\"ch129-next-note\">La prossima mano parte anche automaticamente.</small>':'<button id=\"ch-new\">Nuova partita</button>');if(canNext){timer=setTimeout(()=>{if(game===g&&g.ended&&!g.matchFinished){g.round();render();}},7000);}}else if(g.pending){",
        'offline next hand timer')
    code=one(code,
        "dlg.querySelector('[data-ch-settings-close]').onclick=()=>dlg.remove();}",
        "dlg.querySelector('[data-ch-settings-close]').onclick=()=>dlg.remove();if(root.id==='chiodo121-online')global.NC129_CHIODO_ATTACH_COMMUNICATIONS?.(dlg);}",
        'online settings hook')
    path.write_text(code,'utf-8')
    path=base/'chiodo-network.js'
    code=path.read_text('utf-8')
    code=one(code,'function liveMount(s){',"""window.NC129_CHIODO_ATTACH_COMMUNICATIONS=function(dialog){
 if(!dialog||!liveHost||!root||root.id!=='chiodo121-online')return false;
 const panel=dialog.querySelector('.ch-settings-panel');
 if(!panel)return false;
 const close=panel.querySelector('[data-ch-settings-close]');
 if(!close)return false;
 if(!panel.querySelector('.ch129-communications-label')){
  const label=document.createElement('div');
  label.className='ch129-communications-label';
  label.innerHTML='<h3>Chat e microfono</h3><p>Comunicazioni del tavolo online</p>';
  panel.insertBefore(label,close);
 }
 liveHost.setAttribute('role','region');
 liveHost.setAttribute('aria-label','Chat e microfono online');
 panel.insertBefore(liveHost,close);
 return true;
};
function liveMount(s){""",'settings communications mounting')
    code=one(code,'}root.appendChild(liveHost);liveAvatarControls();livePoll();}',
       "}const settings=root.querySelector('.ch-settings');if(settings)window.NC129_CHIODO_ATTACH_COMMUNICATIONS?.(settings);liveAvatarControls();livePoll();}",
       'remove visible game toolbar')
    code=one(code,'root.onclick=click;liveMount(s);window.NC_WALLET?.mount(root);}',
       "if(s.status==='finished'&&!s.matchFinished){controls.insertAdjacentHTML('beforeend','<small class=\"ch129-next-note\">Cambio turno: nuova mano automatica tra pochi secondi.</small>');}root.onclick=click;liveMount(s);window.NC_WALLET?.mount(root);}",
       'online hand advance label')
    path.write_text(code,'utf-8')
    for name in ('chiodo.js','chiodo-network.js'):
        assert (base/name).stat().st_size>20000
    print('FX129 Chiodo CPU and online UI patched without changing reward code.')

if __name__=='__main__':
    if len(sys.argv)!=2:
        sys.exit('usage: fx129-chiodo-patch.py <restored-assets-dir>')
    apply(sys.argv[1])
