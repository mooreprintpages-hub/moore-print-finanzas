#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Android SDK required}}"
TOOLS="$SDK/build-tools/35.0.0"
JAR="$SDK/platforms/android-35/android.jar"
VERSION="0.1.0-test.1"
CODE=1
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p dist "$WORK/classes" "$WORK/dex"
node --input-type=module -e 'import fs from "node:fs";const c=JSON.parse(fs.readFileSync("android/test-runtime.json"));if(c.url!=="https://lpbtxosivhhdunyaqosl.supabase.co"||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.key))throw Error("Invalid test config");'
javac --release 8 -classpath "$JAR" -d "$WORK/classes" android/src/MainActivity.java
find "$WORK/classes" -name '*.class' -print0 | xargs -0 "$TOOLS/d8" --lib "$JAR" --min-api 26 --output "$WORK/dex"
keytool -genkeypair -keystore "$WORK/test.jks" -storepass android -keypass android -alias mp-test -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=Moore Print TEST ONLY" -noprompt >/dev/null 2>&1
for variant in public admin; do
  folder="$WORK/$variant"
  mkdir -p "$folder/assets/www"
  cp -R app/. "$folder/assets/www/"
  cp android/test-runtime.json "$folder/assets/www/config/runtime.json"
  if [[ "$variant" == public ]]; then
    pkg="mx.mooreprint.publica.pruebas"; label="Moore Print Pública PRUEBAS"; rm -rf "$folder/assets/www/admin"
  else
    pkg="mx.mooreprint.admin.pruebas"; label="Moore Print Admin PRUEBAS"; rm -rf "$folder/assets/www/public" "$folder/assets/www/solicitudes" "$folder/assets/www/index.html"
  fi
  cat > "$folder/AndroidManifest.xml" <<XML
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="$pkg" android:versionCode="$CODE" android:versionName="$VERSION">
<uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35"/>
<uses-permission android:name="android.permission.INTERNET"/>
<application android:label="$label" android:icon="@drawable/icon" android:allowBackup="false" android:usesCleartextTraffic="false" android:debuggable="false" android:theme="@android:style/Theme.Material.Light.NoActionBar">
<activity android:name="mx.mooreprint.testapp.MainActivity" android:exported="true" android:configChanges="orientation|screenSize|keyboardHidden">
<intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
</activity></application></manifest>
XML
  "$TOOLS/aapt2" compile --dir "android/res-$variant" -o "$folder/resources.zip"
  "$TOOLS/aapt2" link -I "$JAR" --manifest "$folder/AndroidManifest.xml" -A "$folder/assets" -R "$folder/resources.zip" -o "$folder/unsigned.apk"
  zip -q -j "$folder/unsigned.apk" "$WORK/dex/classes.dex"
  "$TOOLS/zipalign" -f 4 "$folder/unsigned.apk" "$folder/aligned.apk"
  out="dist/mooreprint-$variant-$VERSION.apk"
  "$TOOLS/apksigner" sign --ks "$WORK/test.jks" --ks-key-alias mp-test --ks-pass pass:android --key-pass pass:android --out "$out" "$folder/aligned.apk"
  "$TOOLS/apksigner" verify --verbose "$out"
  "$TOOLS/zipalign" -c 4 "$out"
  "$TOOLS/aapt" dump badging "$out" > "dist/$variant-manifest.txt"
  grep -F "name='$pkg'" "dist/$variant-manifest.txt"
  grep -F "versionName='$VERSION'" "dist/$variant-manifest.txt"
  unzip -p "$out" assets/www/config/runtime.json | node --input-type=module -e 'let s="";for await(const c of process.stdin)s+=c;const x=JSON.parse(s);if(x.url!=="https://lpbtxosivhhdunyaqosl.supabase.co"||!x.key.startsWith("sb_publishable_"))process.exit(1)'
  if [[ "$variant" == public ]]; then ! unzip -Z1 "$out" | grep -q '^assets/www/admin/'; else ! unzip -Z1 "$out" | grep -q '^assets/www/solicitudes/'; fi
done
(cd dist && sha256sum *.apk > SHA256SUMS.txt)
