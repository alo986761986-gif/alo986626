#!/usr/bin/env bash
set -euo pipefail
# Isolated, unsigned Android release build for testing only. Signing key remains local.
cd "$(dirname "${BASH_SOURCE[0]}")/.."
ROOT="$PWD"; TOOLS="$ROOT/.fx123-tools"; OUT="$ROOT/dist-fx123"; mkdir -p "$TOOLS" "$OUT"
fetch_pin(){
 local url="$1" dest="$2" sha="$3"
 if [[ ! -s "$dest" ]] || ! printf '%s  %s\n' "$sha" "$dest" | sha256sum -c --status; then
   curl -fL --connect-timeout 20 --max-time 900 --retry 3 --retry-delay 4 "$url" -o "$dest.tmp"
   printf '%s  %s\n' "$sha" "$dest.tmp" | sha256sum -c --status
   mv "$dest.tmp" "$dest"
 fi
}
python3 fx123/prepare.py
# JDK17, Android command line, Gradle pinned to previously used known versions.
fetch_pin 'https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.21.1%2B2/OpenJDK17U-jdk_x64_linux_hotspot_17.0.21.1_2.tar.gz' "$TOOLS/jdk17.tar.gz" '0b0ac5eab6db6abaec68c9913bcddb31321e5da411c45073d520d9c125e6f7b4'
if [[ ! -e "$TOOLS/jdk17/bin/javac" ]];then mkdir -p "$TOOLS/jdk17";tar -xzf "$TOOLS/jdk17.tar.gz" -C "$TOOLS/jdk17" --strip-components=1;fi
export JAVA_HOME="$TOOLS/jdk17";export PATH="$JAVA_HOME/bin:$PATH"
fetch_pin 'https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip' "$TOOLS/cmdline-tools.zip" '7ec965280a073311c339e571cd5de778b9975026cfcbe79f2b1cdcb1e15317ee'
export ANDROID_HOME="$TOOLS/android-sdk";export ANDROID_SDK_ROOT="$ANDROID_HOME"
if [[ ! -f "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" ]];then mkdir -p "$TOOLS/unpack" "$ANDROID_HOME/cmdline-tools";unzip -q -o "$TOOLS/cmdline-tools.zip" -d "$TOOLS/unpack";mv "$TOOLS/unpack/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest";fi
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/build-tools/35.0.0:$PATH"
(yes || true)|sdkmanager --sdk_root="$ANDROID_HOME" --licenses >/dev/null
sdkmanager --sdk_root="$ANDROID_HOME" 'platforms;android-36' 'build-tools;35.0.0'
printf 'sdk.dir=%s\n' "$ANDROID_HOME" > "$ROOT/local.properties"
fetch_pin 'https://services.gradle.org/distributions/gradle-8.11.1-bin.zip' "$TOOLS/gradle-8.11.1.zip" 'f397b287023acdba1e9f6fc5ea72d22dd63669d59ed4a289a29b1a76eee151c6'
if [[ ! -x "$TOOLS/gradle-8.11.1/bin/gradle" ]];then unzip -q "$TOOLS/gradle-8.11.1.zip" -d "$TOOLS";fi
export PATH="$TOOLS/gradle-8.11.1/bin:$PATH"
# Unsigned release only: TEST_ADS=true, no real impressions, no keystore on Render.
export UPLOAD_KEYSTORE= UPLOAD_KEYSTORE_BASE64= UPLOAD_STORE_PASSWORD= UPLOAD_KEY_ALIAS= UPLOAD_KEY_PASSWORD=
# FX123 restores the final FIX121 index.html verbatim. Never re-run the 9.2->9.3 transformer,
# which deliberately refuses to rewrite a newer index and would corrupt the cartoon UI.
gradle --no-daemon --console=plain --max-workers=2 :app:assembleRelease -x :app:prepareExpansionIndex
apk="$ROOT/app/build/outputs/apk/release/app-release-unsigned.apk"
test -s "$apk"
cp "$apk" "$OUT/NAPOLI_CARTE_FX_9_13_7_REWARDED_PROD_CANDIDATE_UNSIGNED.apk"
sha256sum "$OUT/"*.apk > "$OUT/SHA256SUMS.txt"
cat > "$OUT/README.txt" <<'EOF'
Napoli Carte FX 9.13.7 FX125: compiled Android SDK unsigned TEST BUILD.
THE APK IS NOT INSTALLABLE until signed with the original FX keystore (not uploaded to Render).
Rewarded unit is the user's real FX AdMob unit. Banner and Interstitial use demo IDs. This UNSIGNED build is not installable and is NOT approved for distribution. Do not enable live rewards until Google SSV callback and backend are verified.
Base native code restored from 9.14 source branch; user-facing FIX121 assets restored from exact source archive.
Not yet verified on real Android devices. Does not assert full behavior parity with original FX122 DEX.
EOF
printf 'APK_TEST_BUILD_COMPLETE\n'
# Expose ONLY a public-key signing request. Never upload the private keystore.
python3 fx123/offline-v2-sign.py request --apk "$OUT/NAPOLI_CARTE_FX_9_13_7_REWARDED_PROD_CANDIDATE_UNSIGNED.apk" --cert fx123/public-cert.der.b64 --out "$OUT/FX123_SIGN_REQUEST.json"
echo 'BEGIN_FX123_SIGN_REQUEST'
cat "$OUT/FX123_SIGN_REQUEST.json"
echo 'END_FX123_SIGN_REQUEST'
