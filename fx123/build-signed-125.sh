#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
OUT="$PWD/dist-fx125-signed"
mkdir -p "$OUT" .fx123-signing
UNSIGNED='.fx123-signing/fx123-sdk-unsigned.apk'
SIGNED="$OUT/NAPOLI_CARTE_FX_9_13_7_REWARDED_FX125_CANDIDATO_FIRMATO.apk"
SRC='https://napoli-fx125-reward-sdk-candidate.onrender.com/NAPOLI_CARTE_FX_9_13_7_REWARDED_FX125_UNSIGNED.apk'
python3 - <<'PY'
import json,hashlib,base64
from pathlib import Path
r=json.loads(Path('fx123/FX125_SIGN_REQUEST.json').read_text())
cert=base64.b64decode(Path('fx123/public-cert.der.b64').read_text().strip(),validate=True)
assert r['unsignedAPK_size']>1_000_000
assert r['certSHA1']=='bfdbf8bb1f967b8bd70055ea5812ffe8b933c3c9'
assert r['certSHA256']==hashlib.sha256(cert).hexdigest()=='e5cc0567a6c051bd16966433b292521ecbb9fcf9a4ffdbf319a182bb9c4f5668'
assert r['signingAlgorithm']=='APK v2 RSA_PKCS1_SHA256_0x0103'
print('Verifying exact signed build request:',r['unsignedAPK_SHA256'])
PY
curl --fail --location --retry 3 --retry-delay 3 --connect-timeout 20 --max-time 300 \
 --silent --show-error "$SRC" -o "$UNSIGNED"
python3 - "$UNSIGNED" <<'PY'
import sys,hashlib,json,zipfile
from pathlib import Path
b=Path(sys.argv[1]);r=json.loads(Path('fx123/FX125_SIGN_REQUEST.json').read_text())
assert b.stat().st_size==r['unsignedAPK_size'], 'Unsigned APK size mismatch'
assert hashlib.sha256(b.read_bytes()).hexdigest()==r['unsignedAPK_SHA256'], 'Unsigned APK digest mismatch'
with zipfile.ZipFile(b) as z:
 assert z.testzip() is None
 assert len(z.namelist())==r['entryCount']
 print('Unsigned APK integrity OK:',len(z.namelist()),'entries')
PY
python3 -m pip install --no-input --disable-pip-version-check --quiet 'cryptography==46.0.3'
python3 fx123/offline-v2-sign.py assemble \
 --apk "$UNSIGNED" --cert fx123/public-cert.der.b64 \
 --request fx123/FX125_SIGN_REQUEST.json --signature fx123/fx125_signature.b64 --out "$SIGNED"
python3 - "$SIGNED" "$UNSIGNED" <<'PY'
import sys,json,zipfile,hashlib
from pathlib import Path
signed=Path(sys.argv[1]);unsigned=Path(sys.argv[2]);req=json.loads(Path('fx123/FX125_SIGN_REQUEST.json').read_text())
with zipfile.ZipFile(signed) as z,zipfile.ZipFile(unsigned) as u:
 assert z.testzip() is None
 assert z.namelist()==u.namelist(), 'ZIP entries changed during signing'
 manifest=z.read('AndroidManifest.xml')
 def contains(s):return s.encode('utf-16le') in manifest or s.encode('utf-8') in manifest
 assert contains('it.napolicarte.fix1'), 'FX package missing'
 assert contains('ca-app-pub-3210480040948197~3001001493'), 'FX AdMob app ID missing'
 assert contains('9.13.7'), 'Wrong app version'
 dex=b''.join(z.read(n) for n in z.namelist() if n.startswith('classes') and n.endswith('.dex'))
 assert b'FxAdsController' in dex, 'Compiled ads class missing'
 assert b'ca-app-pub-3940256099942544/9214589741' in dex, 'Google test Banner unit missing'
 assert b'ca-app-pub-3940256099942544/1033173712' in dex, 'Google test Interstitial unit missing'
 assert b'ca-app-pub-3210480040948197/2741981193' in dex, 'FX production rewarded unit missing'
 assert b'ca-app-pub-3210480040948197/3818748399' not in dex, 'Legacy rewarded production unit persists'
 assert any('nc121-card-motion.js' in n for n in z.namelist()), 'FIX121 cartoon motion missing'
 assert any('nc122-ads-ui.js' in n for n in z.namelist()), 'FX125 Reward Demo frontend missing'
 wallet=z.read('assets/wallet.js').decode('utf-8')
 assert 'Ricompensa: 350 crediti virtuali.' in wallet
 assert 'Guarda un annuncio · +350 crediti' in wallet
 print('Verified: app identity, version, test Banner/Interstitial DEX, FIX121 assets, ZIP CRC')
summary={'ok':True,'package':'it.napolicarte.fix1','version':'9.13.7','versionCode':125,
 'apk':signed.name,'sha256':hashlib.sha256(signed.read_bytes()).hexdigest(),
 'sizeBytes':signed.stat().st_size,'originalUnsignedSha256':req['unsignedAPK_SHA256'],
 'signedWithExistingFXCertSHA256':req['certSHA256'],
 'adsMode':'GOOGLE_DEMO_BANNER_INTERSTITIAL_REAL_REWARDED','productionAdsEnabled':True,'rewardCreditsEnabled':'REQUIRES_GOOGLE_SSV_AND_REAL_DEVICE_TEST',
 'androidSdkCompiled':True,'source':'9.14 native foundation + FIX121 web assets + FX123 ads controller',
 'signedWithLocalPrivateKeyWithoutUploadingPrivateKey':True,
 'physicalDeviceTested':False,'googleSignInTested':False,'bannerInterstitialOnDeviceTested':False}
Path('dist-fx125-signed/QA_FX125.json').write_text(json.dumps(summary,indent=2)+'\n')
Path('dist-fx125-signed/README.txt').write_text('NAPOLI CARTE FX 9.13.7 (123) - SDK COMPILED AND SIGNED CANDIDATE\n'+
 'Package: it.napolicarte.fix1. Signer: existing FX certificate (matches Firebase).\n'+
 'RELEASE CANDIDATE: real Rewarded Ad /2741981193; Banner and Interstitial are test units.\n'+
 'Preserves FIX121 game web assets; native code rebuilt from 9.14 branch and NOT fully tested for feature parity.\n'+
 'Try only after backing up app data. Does not replace original it.napolicarte.game.\n'+
 'Physical installation, Google login and real-device adverts not verified.\n')
print('FX125_SIGNED_PACKAGE_READY '+json.dumps(summary))
PY