#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
OUT="$PWD/dist-fx125-signed"
mkdir -p "$OUT" .fx125-signing
UNSIGNED='.fx125-signing/fx125-sdk-unsigned.apk'
SIGNED="$OUT/NAPOLI_CARTE_FX_9_13_7_REWARDED_FX125_FIRMATO.apk"
SRC='https://napoli-fx125-reward-prod-candidate-sdk.onrender.com/NAPOLI_CARTE_FX_9_13_7_REWARDED_PROD_CANDIDATE_UNSIGNED.apk'
python3 - <<'PY'
import json,hashlib,base64
from pathlib import Path
r=json.loads(Path('fx123/FX125_SIGN_REQUEST.json').read_text())
cert=base64.b64decode(Path('fx123/public-cert.der.b64').read_text().strip(),validate=True)
assert r['unsignedAPK_SHA256']=='50fbe752d5b3697c2adb9e96b3f14ae5f47d65bf0c5d645e45c52d2d2f62eba7'
assert r['unsignedAPK_size']==8803209
assert r['certSHA1']=='bfdbf8bb1f967b8bd70055ea5812ffe8b933c3c9'
assert r['certSHA256']==hashlib.sha256(cert).hexdigest()=='e5cc0567a6c051bd16966433b292521ecbb9fcf9a4ffdbf319a182bb9c4f5668'
assert r['signingAlgorithm']=='APK v2 RSA_PKCS1_SHA256_0x0103'
assert r['entryCount']==329
print('FX125 exact signed request checked:',r['unsignedAPK_SHA256'])
PY
curl --fail --location --retry 3 --retry-delay 2 --connect-timeout 20 --max-time 300 \
 --silent --show-error "$SRC" -o "$UNSIGNED"
python3 - "$UNSIGNED" <<'PY'
import sys,json,hashlib,zipfile
from pathlib import Path
p=Path(sys.argv[1]);r=json.loads(Path('fx123/FX125_SIGN_REQUEST.json').read_text())
assert p.stat().st_size==r['unsignedAPK_size'],'Unsigned APK size differs from signed request'
assert hashlib.sha256(p.read_bytes()).hexdigest()==r['unsignedAPK_SHA256'],'Unsigned APK SHA256 differs from signed request'
with zipfile.ZipFile(p) as z:
 assert z.testzip() is None
 assert len(z.namelist())==r['entryCount']
print('Unsigned FX125 archive verified:',r['entryCount'],'files')
PY
python3 -m pip install --no-input --disable-pip-version-check --quiet 'cryptography==46.0.3'
python3 fx123/offline-v2-sign.py assemble \
 --apk "$UNSIGNED" --cert fx123/public-cert.der.b64 \
 --request fx123/FX125_SIGN_REQUEST.json --signature fx123/fx125_signature.b64 --out "$SIGNED"
python3 - "$SIGNED" "$UNSIGNED" <<'PY'
import sys,json,zipfile,hashlib
from pathlib import Path
signed=Path(sys.argv[1]);unsigned=Path(sys.argv[2]);r=json.loads(Path('fx123/FX125_SIGN_REQUEST.json').read_text())
with zipfile.ZipFile(signed) as z,zipfile.ZipFile(unsigned) as u:
 assert z.testzip() is None
 assert z.namelist()==u.namelist(), 'ZIP entries changed during signing'
 manifest=z.read('AndroidManifest.xml')
 def has(s):return s.encode('utf-16le') in manifest or s.encode('utf-8') in manifest
 assert has('it.napolicarte.fix1'), 'Incorrect package ID'
 assert has('ca-app-pub-3210480040948197~3001001493'), 'Incorrect FX AdMob App ID'
 assert has('9.13.7'), 'Incorrect versionName'
 dex=b''.join(z.read(n) for n in z.namelist() if n.startswith('classes') and n.endswith('.dex'))
 assert b'FxAdsController' in dex, 'Native Ads class absent'
 assert b'ca-app-pub-3210480040948197/2741981193' in dex, 'Real rewarded FX unit absent'
 assert b'ca-app-pub-3940256099942544/5224354917' not in dex, 'Old test rewarded unit remains'
 assert b'ca-app-pub-3210480040948197/3818748399' not in dex, 'Legacy rewarded unit remains'
 assert b'ca-app-pub-3940256099942544/9214589741' in dex, 'Banner test unit absent'
 assert b'ca-app-pub-3940256099942544/1033173712' in dex, 'Interstitial test unit absent'
 assert 'assets/nc121-card-motion.js' in z.namelist(), 'FIX121 card animations absent'
 assert 'assets/nc122-ads-ui.js' in z.namelist(), 'Ads UI absent'
 wallet=z.read('assets/wallet.js').decode('utf-8')
 assert 'Ricompensa: 350 crediti virtuali.' in wallet
 assert 'Guarda un annuncio · +350 crediti' in wallet
summary={
 'ok':True,'package':'it.napolicarte.fix1','version':'9.13.7','versionCode':125,
 'apk':signed.name,'sha256':hashlib.sha256(signed.read_bytes()).hexdigest(),
 'sizeBytes':signed.stat().st_size,'originalUnsignedSha256':r['unsignedAPK_SHA256'],
 'signingCertSHA1':r['certSHA1'],'signingCertSHA256':r['certSHA256'],
 'sdkCompiled':True,'signatureVerified':True,'assetIntegrityVerified':True,
 'rewardedAdUnit':'ca-app-pub-3210480040948197/2741981193',
 'rewardedMode':'REAL_ADMOB_REWARDED_SSV_SERVER_CONFIRMATION_ONLY',
 'bannerMode':'GOOGLE_TEST','interstitialMode':'GOOGLE_TEST',
 'userConfirmedAdMobVerifyUrl':True,
 'physicalDeviceTested':False,'googleSignInTested':False,'actualRewardReceived':False,
 'note':'Release candidate only, no user-device validation. Do not generate invalid traffic by clicking your own live ads.'}
out=Path('dist-fx125-signed')
(out/'QA_FX125.json').write_text(json.dumps(summary,indent=2,ensure_ascii=False)+'\n')
(out/'README.txt').write_text(
 'NAPOLI CARTE FX 9.13.7 (125), Android SDK compiled and signed with existing FX certificate.\n'
 'PACKAGE: it.napolicarte.fix1. Does not replace original package it.napolicarte.game.\n'
 'Rewarded: real FX unit /2741981193 with server-side signature verified +350 credits only.\n'
 'Banner and Interstitial use Google demo IDs and do not earn revenue.\n'
 'Requires verified AdMob SSV URL, correct 350-credit reward configuration, consent and AdMob serving status.\n'
 'Do NOT click own live ads unless device is registered as an AdMob test device.\n'
 'On-device installation, Google login, SSV 350-credit transfer and complete app feature parity NOT VERIFIED.\n')
print('FX125_SIGNED_PACKAGE_READY '+json.dumps(summary,ensure_ascii=False))
PY