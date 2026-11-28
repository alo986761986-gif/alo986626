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
assert 'nc121-loader.css' in (assets/'index.html').read_text('utf-8')
# Add exact FX ads controller and JS.
java_dir=APP/'src/main/java/it/napolicarte/game'
shutil.copy2(ST/'FxAdsController.java',java_dir/'FxAdsController.java')
shutil.copy2(ST/'nc122-ads-ui.js',assets/'nc122-ads-ui.js')
index=assets/'index.html'
web=index.read_text('utf-8')
tag='<script src="nc122-ads-ui.js?v=123"></script>'
if '</body>' not in web or 'nc121-card-motion.js' not in web:raise RuntimeError('Missing FIX121 web entrypoints')
web=web.replace('</body>',tag+'</body>',1)
index.write_text(web,'utf-8')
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
s=re.sub(r'\bversionCode\s+104\b','versionCode 124',s,count=1)
s=re.sub(r"\bversionName '9.14.0'", "versionName '9.13.6'",s,count=1)
if not ('versionCode 124' in s and "versionName '9.13.6'" in s):raise RuntimeError('Gradle version not patched')
gradle.write_text(s,'utf-8')
# AdMob app ID belongs to FX only.
manifest=APP/'src/main/AndroidManifest.xml';s=manifest.read_text('utf-8')
s=swap(s,'ca-app-pub-3210480040948197~3571336388','ca-app-pub-3210480040948197~3001001493')
s=swap(s,'android:label="Napoli Carte 3D"','android:label="Napoli Carte FX"')
manifest.write_text(s,'utf-8')
# Integrate ads lifecycle and secure JS bridge.
main=java_dir/'MainActivity.java';s=main.read_text('utf-8')
s=swap(s,'    private boolean adBusy=false, adsInitialized=false;', '    private FxAdsController fxAds;\n    private boolean adBusy=false, adsInitialized=false;')
s=swap(s,'        setContentView(safeRoot);','        fxAds=new FxAdsController(this,web,safeRoot);\n        web.addJavascriptInterface(fxAds,"NCFxAdsNative");\n        setContentView(safeRoot);')
for marker in ('@Override public void onPause(){','@Override public void onResume(){','@Override protected void onDestroy(){'):
    action=marker.replace('{','{if(fxAds!=null)fxAds.'+('onDestroy' if 'onDestroy' in marker else 'onResume' if 'onResume' in marker else 'onPause')+'();')
    s=swap(s,marker,action)
# FIX124: FX rewarded video must use the official Google demo unit in TEST builds.
# Never mix an old live rewarded ID from it.napolicarte.game with the FX test banner.
old_reward='private final String adUnit="ca-app-pub-3210480040948197/3818748399";'
new_reward='private final String adUnit="ca-app-pub-3940256099942544/5224354917";'
# FX production rewarded unit confirmed by owner; do not activate until AdMob SSV
# callback URL and 350-credit reward settings are verified and backend deployed.
fx_reward_production='ca-app-pub-3210480040948197/2741981193'
assert fx_reward_production not in (new_reward,old_reward)

s=swap(s,old_reward,new_reward)
# Test videos must NEVER produce local or server-side virtual credit assignments.
s=swap(s,'ad.setServerSideVerificationOptions(new com.google.android.gms.ads.rewarded.ServerSideVerificationOptions.Builder().setUserId(user.getUid()).build());',
  '/* DEMO reward only; no SSV, no virtual credits on test units. */')
s=swap(s,'earned.get()?"pending":"idle",earned.get()?"Annuncio completato. Attendo la conferma sicura di Google…":"Annuncio chiuso: nessun premio locale assegnato");syncVerifiedRewards();',
  ' "idle",earned.get()?"Video AdMob TEST completato. Non vengono assegnati crediti.":"Video TEST chiuso. Nessun credito assegnato.");')
s=swap(s,'adEvent("pending","Ricompensa in verifica sul server. I crediti arriveranno dopo la conferma di Google.");\n                            syncVerifiedRewards();',
  'adEvent("idle","Video AdMob TEST completato. Nessun credito viene assegnato.");')
s=swap(s,'adEvent("showing","Pubblicità in corso")',
  'adEvent("showing","Video AdMob di TEST in corso: nessun credito assegnato")')
s=swap(s,'adEvent("error","Annuncio non disponibile. Riprova più tardi. ("+error.getCode()+")")',
  'adEvent("error",error.getCode()==3?"Nessun video disponibile (NO_FILL, errore 3).":"Errore caricamento video TEST ("+error.getCode()+").")')
# Wallet text must clearly say test/no reward before user taps the video.
wallet=assets/'wallet.js'
w=wallet.read_text('utf-8')
def ws(old,new):
 global w
 if w.count(old)!=1: raise RuntimeError('Expected unique wallet wording: '+old)
 w=w.replace(old,new,1)
ws("Ricompensa: 350 crediti virtuali.","Modalità TEST: nessun credito sarà assegnato.")
ws("Guarda un annuncio · +350 crediti","Guarda un VIDEO di prova · 0 crediti")
ws("Guarda un annuncio per ottenere crediti virtuali utilizzabili in tutti i giochi di carte.","Prova il video AdMob. Per ricevere 350 crediti reali serve l’unità premiata FX attiva e la conferma del server.")
ws("La durata dipende dall’annuncio. Puoi chiuderlo, ma il premio viene assegnato solo se Google conferma la ricompensa.","VIDEO DI TEST: nessun accredito. L’unità Con premio FX e la verifica Google saranno abilitate nella versione definitiva.")
wallet.write_text(w,'utf-8')
main.write_text(s,'utf-8')
# Check critical user-visible and native anchors.
assert 'nc122-ads-ui.js?v=123' in web and 'nc121-card-motion.js' in web
assert 'getCurrentOrientationAnchoredAdaptiveBannerAdSize' in (java_dir/'FxAdsController.java').read_text('utf-8')
assert 'private FxAdsController fxAds;' in s
assert 'ca-app-pub-3210480040948197~3001001493' in manifest.read_text('utf-8')
print('FX123 source reconstructed, AdMob test controller applied, Firebase FX OAuth selected, app 9.13.6(124) reward demo.')