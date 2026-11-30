#!/usr/bin/env python3
"""Reconstruct FX123 Android SDK source on the nc82 9.14 foundation, with FIX121 assets.

Does not build/sign. Fails closed on unexpected source. Staged test ads only.
"""
import base64,hashlib,json,re,shutil,subprocess,tarfile,io
from pathlib import Path
BASE=Path.cwd()
ST=BASE/'fx123'
APP=BASE/'app'
assert (ST/'assets.01.b64').is_file() and (ST/'assets.02.b64').is_file()
chunks=''.join((ST/x).read_text('ascii').replace('\n','') for x in ('assets.01.b64','assets.02.b64'))
raw=base64.b64decode(chunks,validate=True)
checksum='dadffc0d49bc4a397c4427315c491651c67e9adf67af24ed4db4176cb6d1057c'
if hashlib.sha256(raw).hexdigest()!=checksum:
    raise RuntimeError('Cannot restore exact FIX121 source: archive SHA-256 mismatch')
assets=APP/'src/main/assets'
assets.mkdir(parents=True,exist_ok=True)
with tarfile.open(fileobj=io.BytesIO(raw),mode='r:gz') as t:
    for member in t.getmembers():
        if not member.isfile() or '/' in member.name or member.name.startswith('.') or member.size>5_000_000:
            raise RuntimeError('Unexpected archived asset: '+member.name)
    t.extractall(assets)
assert (assets/'index.html').is_file() and (assets/'nc121-card-motion.js').is_file()
# FX139: preserve the authentic studio boot as its own asset.
# MainActivity still reads studio.jpg (Neapolitan cards in delivered FX138);
# SplashActivity exclusively reads boot-original.jpg on the first app opening.
orig=assets/'studio.jpg'
if not orig.is_file() or orig.stat().st_size!=185843 or hashlib.sha256(orig.read_bytes()).hexdigest()!='9977694bfca6f65a3b568ad9a6bbaf08f3fe2e5f1aa72b15bd75a2451d669b03':
    raise RuntimeError('FX139 cannot recover authentic studio boot image')
shutil.copy2(orig,assets/'boot-original.jpg')

assert 'nc121-loader.css' in (assets/'index.html').read_text('utf-8')
# FX128: rewarded-video-only. The original MainActivity contains the secure
# rewarded video bridge; do not install the native banner/interstitial host.
# Do not load the banner/interstitial DOM observer and avoid blank ad spacing.
java_dir=APP/'src/main/java/it/napolicarte/game'
index=assets/'index.html'
web=index.read_text('utf-8')
if '</body>' not in web or 'nc121-card-motion.js' not in web:
    raise RuntimeError('Missing FIX121 web entrypoints')
# The reconstructed release must not package the old display-ad bridge.
for abandoned in ('FxAdsController.java','nc122-ads-ui.js'):
    target=(java_dir/abandoned if abandoned.endswith('.java') else assets/abandoned)
    if target.exists():target.unlink()
# FX126: add the standalone, presentation-only compact Cartoon Edition lobby.
# Preserve the FIX121 asset archive byte-for-byte and do not alter the games.
css_name='nc126-unified-lobby.css'
css_src=ST/css_name
if not css_src.is_file() or css_src.stat().st_size<8000:
    raise RuntimeError('FX126 lobby stylesheet missing or truncated')
shutil.copy2(css_src,assets/css_name)
css_tag='<link rel="stylesheet" href="nc126-unified-lobby.css?v=126">'
if web.count('</body>')!=1 or css_tag in web:
    raise RuntimeError('Cannot safely integrate the FX126 stylesheet')
web=web.replace('</body>',css_tag+'</body>',1)
# FX127: a non-invasive visual layer for the rewarded dialog.
extra_css=ST/'nc127-rewarded-dialog.css'
if not extra_css.is_file() or extra_css.stat().st_size<1500:
    raise RuntimeError('FX127 rewarded dialog style missing')
shutil.copy2(extra_css,assets/'nc127-rewarded-dialog.css')
web=web.replace('</body>','<link rel="stylesheet" href="nc127-rewarded-dialog.css?v=127"></body>',1)
# FX129: patch only Chiodo 121 on-device engine and online game settings.
# Safe restoration: preserve exact original game assets until this fail-closed patch.
from importlib.machinery import SourceFileLoader
patch129=SourceFileLoader('fx129_chiodo_patch',str(ST/'fx129-chiodo-patch.py')).load_module()
patch129.apply(assets)
css129=ST/'nc129-chiodo-settings.css'
if not css129.is_file() or css129.stat().st_size<2500:
    raise RuntimeError('Missing FX129 Chiodo settings stylesheet')
shutil.copy2(css129,assets/'nc129-chiodo-settings.css')
web=web.replace('</body>','<link rel="stylesheet" href="nc129-chiodo-settings.css?v=129"></body>',1)
# FX130: install a shared game toolbar without touching the playing engines.
import zlib
bundle_data=(ST/'nc130-gamebar-bundle.b64').read_text('ascii').strip()
if hashlib.sha256(bundle_data.encode('ascii')).hexdigest()!='1d465b13118b8208f8a21d64541e2ad0906d536c37602c38c70ca282249707e4':
    raise RuntimeError('FX130 toolbar asset checksum mismatch')
files=zlib.decompress(base64.b64decode(bundle_data,validate=True)).split(b'\n----CSS----\n')
if len(files)!=2 or not files[0].startswith(b'/* NAPOLI CARTE 3D FX130') or not files[1].startswith(b'/* NAPOLI CARTE FX130'):
    raise RuntimeError('FX130 bundle corrupt or incomplete')
for filename,raw in zip(('nc130-unified-gamebar.js','nc130-unified-gamebar.css'),files):
    (assets/filename).write_bytes(raw)
# The stylesheet and script are last so all game-specific rendering can finish first.
web=web.replace('</body>','<link rel="stylesheet" href="nc130-unified-gamebar.css?v=130"><script src="nc130-unified-gamebar.js?v=130"></script></body>',1)
# FX131: Emerald Royale table, Chiodo 121 offline/online ONLY.
# Reconstruct verified source scripts/styles, avoid modifying other games.
emerald_data=(ST/'nc131-emerald-bundle.b64').read_text('ascii').strip()
if hashlib.sha256(emerald_data.encode('ascii')).hexdigest()!='b22efc4326c4caf3d95f81b15cc9b88e538935b9afaace050e09919015ad037e':
    raise RuntimeError('FX131 Emerald Royale package SHA256 mismatch')
import types,zlib
emerald_blob=zlib.decompress(base64.b64decode(emerald_data,validate=True))
if not emerald_blob.startswith(b'FX131_SCENE_PATCH\n') or emerald_blob.count(b'\n---EMERALD_STYLE---\n')!=1:
    raise RuntimeError('FX131 visual source marker missing')
patch_source, emerald_css = emerald_blob[len(b'FX131_SCENE_PATCH\n'):].split(b'\n---EMERALD_STYLE---\n',1)
if len(patch_source)<2500 or len(emerald_css)<11000 or not emerald_css.startswith(b'/* FX131'):
    raise RuntimeError('FX131 renderer or stylesheet truncated')
# Use a separate module object; all modifications are fail-closed.
mod131=types.ModuleType('fx131_emerald_patch')
exec(compile(patch_source,'fx131-emerald-scene-patch.py','exec'),mod131.__dict__)
mod131.apply(assets)
(assets/'nc131-emerald-royale.css').write_bytes(emerald_css)
web=web.replace('</body>','<link rel="stylesheet" href="nc131-emerald-royale.css?v=131"></body>',1)
index.write_text(web,'utf-8')
# FX132: paced classic CPU turns and accessible turn ownership feedback.
for name in ('nc132-turn-feedback.js','nc132-turn-feedback.css'):
    src=ST/name
    if not src.is_file() or src.stat().st_size<700:
        raise RuntimeError('Missing FX132 turn-feedback asset: '+name)
    shutil.copy2(src,assets/name)
turn132=SourceFileLoader('fx132_turn_patch',str(ST/'fx132-turn-patch.py')).load_module()
turn132.patch(assets)
assert "nc132-turn-feedback.js?v=132" in (assets/'index.html').read_text('utf-8')
# FX133: add post-render decorative CSS only; never change settings handlers.
styles=('nc133-cartoon-menu.css','nc133-cartoon-internal.css')
for name in styles:
    path=ST/name
    if not path.is_file() or path.stat().st_size<3500:
        raise RuntimeError('Missing FX133 visual stylesheet: '+name)
    shutil.copy2(path,assets/name)
html_file=assets/'index.html'
html=html_file.read_text('utf-8')
if html.count('</body>')!=1:raise RuntimeError('FX133 entrypoint changed')
new_tags=''.join('<link rel="stylesheet" href="'+name+'?v=133">' for name in styles)
if any(name in html for name in styles):raise RuntimeError('FX133 stylesheet already included')
html=html.replace('</body>',new_tags+'</body>',1)
html_file.write_text(html,'utf-8')
assert 'nc76-overlay' in html and 'nc79-overlay' in html
# FX135: recover the original user-provided soundtrack from the repository's
# 20 verified chunks. The MP3 was ABSENT from FX134, causing silence.
audio_name='music/alfonso-neri-bass-on-fire.mp3'
subprocess.run(['bash',str(BASE/'server/restore_bass_audio.sh')],check=True,cwd=BASE)
audio_file=assets/audio_name
if audio_file.stat().st_size!=11464051 or hashlib.sha256(audio_file.read_bytes()).hexdigest()!='fa8d6915ed5cbbef467a345eae1cfeecf46e6fd84cba5fd07580d41715865226':
    raise RuntimeError('FX135 restored music checksum mismatch')
assert 'music/alfonso-neri-bass-on-fire.mp3' in (assets/'welcome74.js').read_text('utf-8')
# FX135: the new lobby design and controls load last. Music is played only
# by existing NC74_MUSIC, which stops during matches and honors preferences.
for name in ('nc135-cartoon-lobby.css','nc135-lobby-music.js'):
    src=ST/name
    if not src.is_file() or src.stat().st_size<1800:
        raise RuntimeError('FX135 presentation asset missing: '+name)
    shutil.copy2(src,assets/name)
html_file=assets/'index.html'
html=html_file.read_text('utf-8')
if html.count('</body>')!=1:raise RuntimeError('FX135 page entrypoint changed')
tag='<link rel="stylesheet" href="nc135-cartoon-lobby.css?v=135"><script src="nc135-lobby-music.js?v=135"></script>'
if tag in html:raise RuntimeError('FX135 assets already injected')
html_file.write_text(html.replace('</body>',tag+'</body>',1),'utf-8')


# Restore Firebase Android FX OAuth settings.
firebase=json.loads((ST/'google-services.json').read_text('utf-8'))
fx=[c for c in firebase['client'] if c['client_info']['android_client_info']['package_name']=='it.napolicarte.fix1']
if len(fx)!=1 or not any(v.get('client_type')==1 and v.get('android_info',{}).get('certificate_hash')=='bfdbf8bb1f967b8bd70055ea5812ffe8b933c3c9' for v in fx[0]['oauth_client']):
    raise RuntimeError('Firebase FX OAuth client missing')
shutil.copy2(ST/'google-services.json',APP/'google-services.json')
# Modify Gradle app id + version, retain namespace so native Java classes still resolve.
gradle=APP/'build.gradle';s=gradle.read_text('utf-8')
def swap(text,old,new):
    if text.count(old)!=1:raise RuntimeError('Expected exactly one source marker '+old)
    return text.replace(old,new,1)
s=re.sub(r"applicationId 'it.napolicarte.game'", "applicationId 'it.napolicarte.fix1'",s,count=1)
if "applicationId 'it.napolicarte.fix1'" not in s:raise RuntimeError('Gradle package marker missing')
s=re.sub(r'\bversionCode\s+104\b' ,'versionCode 139',s,count=1)
s=re.sub(r"\bversionName '9.14.0'", "versionName '9.15.1'",s,count=1)
if not ('versionCode 139' in s and "versionName '9.15.1'" in s):raise RuntimeError('Gradle version not patched')
gradle.write_text(s,'utf-8')
# AdMob app ID belongs to FX only.
manifest=APP/'src/main/AndroidManifest.xml';s=manifest.read_text('utf-8')
s=swap(s,'ca-app-pub-3210480040948197~3571336388','ca-app-pub-3210480040948197~3001001493')
s=swap(s,'android:label="Napoli Carte 3D"','android:label="Napoli Carte FX"')
manifest.write_text(s,'utf-8')
# FX128: no banner / interstitial bridge or native overlay.
# The MainActivity's existing rewarded video is the only ad format.
main=java_dir/'MainActivity.java'
s=main.read_text('utf-8')
# FX125 production candidate. DO NOT DISTRIBUTE before verifying live AdMob
# SSV URL, the unit's 350-credit reward amount, and backend deployment.
old_reward='private final String adUnit="ca-app-pub-3210480040948197/3818748399";'
new_reward='private final String adUnit="ca-app-pub-3210480040948197/2741981193";'
s=swap(s,old_reward,new_reward)
# Preserve Google-signed SSV, Firebase UID binding, callback-only verified wallet,
# and never grant virtual credits from the onUserEarnedReward client callback.
assert 'ad.setServerSideVerificationOptions(new com.google.android.gms.ads.rewarded.ServerSideVerificationOptions.Builder().setUserId(user.getUid()).build());' in s
assert 'syncVerifiedRewards();' in s and 'adEvent("pending","Ricompensa in verifica sul server.' in s
# FX127: finite 60-second NO_FILL cooldown, not an automatic load retry.
s=swap(s,'    private boolean adBusy=false, adsInitialized=false;',
  '    private boolean adBusy=false, adsInitialized=false;') if False else s
s=swap(s,'    private final String adUnit="ca-app-pub-3210480040948197/2741981193";',
  '    private final String adUnit="ca-app-pub-3210480040948197/2741981193";\n    private long rewardedNoFillUntil=0L;')
s=swap(s,'        adBusy=true;adEvent("loading","Verifica consenso e caricamento pubblicità…");',
  '        long remaining=rewardedNoFillUntil-android.os.SystemClock.elapsedRealtime();\n        if(remaining>0){adEvent("cooldown","Nessun video disponibile ora. Riprova fra "+Math.max(1,(remaining+999)/1000)+" secondi.");return;}\n        adBusy=true;adEvent("loading","Verifica consenso e caricamento pubblicità…");')
s=swap(s,'adBusy=false;adEvent("error","Annuncio non disponibile. Riprova più tardi. ("+error.getCode()+")");',
  'adBusy=false;\n                    if(error.getCode()==3){rewardedNoFillUntil=android.os.SystemClock.elapsedRealtime()+60000L;adEvent("cooldown","Nessun video premiato disponibile ora. Riprova fra 60 secondi.");}\n                    else adEvent("error","Impossibile caricare il video premiato ("+error.getCode()+"). Riprova più tardi.");')
# Exact FIX121 wallet contains user-facing 350-credit reward text. The client
# displays "pending", never credits anything before Google SSV and database grant.
wallet=assets/'wallet.js'
w=wallet.read_text('utf-8')
# On NO_FILL disable the dialog button temporarily, without granting credits.
old_handler="if(b)b.disabled=status==='loading'||status==='showing';"
new_handler="""if(b){
 const busy=status==='loading'||status==='showing';
 const locked=status==='cooldown';
 b.disabled=busy||locked;
 if(locked){
  const match=String(message||'').match(/(\\d+) secondi/);
  const wait=Math.max(1,Math.min(60,Number(match?.[1]||60)));
  window.setTimeout(()=>{const current=document.getElementById('nc-wallet-ad');if(current&&current===b){current.disabled=false;}},wait*1000);
 }
}"""
if w.count(old_handler)!=1:raise RuntimeError('FX127 wallet event handler has changed')
w=w.replace(old_handler,new_handler)
wallet.write_text(w,'utf-8')
assert 'Ricompensa: 350 crediti virtuali.' in w
assert 'Guarda un annuncio · +350 crediti' in w
main.write_text(s,'utf-8')
# Check critical user-visible and native anchors.
assert 'nc121-card-motion.js' in web and css_tag in web and 'nc127-rewarded-dialog.css?v=127' in web and 'nc129-chiodo-settings.css?v=129' in web
assert 'nc122-ads-ui.js' not in web
assert 'NCFxAdsNative' not in s and 'FxAdsController' not in s
assert not (java_dir/'FxAdsController.java').exists()
assert not (assets/'nc122-ads-ui.js').exists()
assert 'com.google.android.gms.ads.rewarded.RewardedAd.load' in s
assert 'NCRewardNative' in s
assert 'ca-app-pub-3210480040948197~3001001493' in manifest.read_text('utf-8')
print('FX123 source reconstructed, AdMob test controller applied, Firebase FX OAuth selected, app 9.15.1(139) all-games turn-feedback candidate (NOT APPROVED FOR RELEASE).')