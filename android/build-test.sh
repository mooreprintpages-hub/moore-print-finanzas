#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source android/test-signing.sh
configure_signing
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Android SDK required}}"
TOOLS="$SDK/build-tools/35.0.0"
JAR="$SDK/platforms/android-35/android.jar"
VERSION="0.1.0-test.30"
CODE=30
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p dist "$WORK/classes" "$WORK/dex"
# Never mix earlier packages or signature reports with this build.
rm -f dist/mooreprint-negocio-*.apk dist/mooreprint-gestion-*.apk dist/SHA256SUMS.txt dist/signing-info.txt dist/admin-manifest.txt
variant=admin
folder="$WORK/admin"
mkdir -p "$folder/assets/www"
cp -R app/. "$folder/assets/www/"
rm -rf "$folder/assets/www/index.html"
mode=test
runtime=android/test-runtime.json
if [[ "$SIGNING_MODE" == official || "$SIGNING_MODE" == internal ]]; then
  mode=official
  VERSION=1.0.0
  CODE=10000
  runtime="${MP_OFFICIAL_RUNTIME_FILE:?Official runtime file required}"
fi
if [[ "$SIGNING_MODE" == internal ]]; then
  echo "Internal build: production data, disposable signing, no offline."
fi
node scripts/prepare-android-environment.mjs "$folder/assets/www" "$WORK/generated" "$mode" "$VERSION" "$runtime"
if [[ "$SIGNING_MODE" == internal ]]; then
  sed -i 's/>GESTIÓN<\//>INTERNA<\//g; s/Uso interno de Moore Print\./Base real · Firma temporal · Mantén conexión a internet./g' "$folder/assets/www/admin/index.html"
fi
javac --release 8 -classpath "$JAR" -d "$WORK/classes" android/src/*.java "$WORK/generated/BuildEnvironment.java"
find "$WORK/classes" -name '*.class' -print0 | xargs -0 "$TOOLS/d8" --lib "$JAR" --min-api 26 --output "$WORK/dex"
prepare_signing
if [[ "$SIGNING_MODE" == temporary ]]; then
  # Each disposable key needs an independent package. Never force removal of a prior offline vault.
  TEST_PACKAGE="mx.mooreprint.gestion.pruebas.v$CODE"
  TEST_LABEL="Moore Print Gestión $CODE"
fi
if [[ "$SIGNING_MODE" == stable ]]; then TEST_PACKAGE="mx.mooreprint.gestion.pruebas.estable"; TEST_LABEL="Moore Print Gestión PRUEBAS"; fi
rm -rf "$folder/assets/www/admin/"{finanzas,costos,tarifas,preprensa}
pkg="$TEST_PACKAGE"
label="$TEST_LABEL"
cat > "$folder/AndroidManifest.xml" <<XML
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="$pkg" android:versionCode="$CODE" android:versionName="$VERSION">
<uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35"/>
<uses-permission android:name="android.permission.INTERNET"/>
<application android:label="$label" android:icon="@drawable/icon" android:allowBackup="false" android:usesCleartextTraffic="false" android:debuggable="false" android:theme="@android:style/Theme.Material.Light.NoActionBar">
<activity android:name="mx.mooreprint.testapp.MainActivity" android:exported="true" android:configChanges="orientation|screenSize|keyboardHidden">
<intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
</activity><provider android:name="mx.mooreprint.testapp.ReceiptProvider" android:authorities="$pkg.receipts" android:exported="false" android:grantUriPermissions="true"/></application></manifest>
XML
  "$TOOLS/aapt2" compile --dir "android/res-$variant" -o "$folder/resources.zip"
  "$TOOLS/aapt2" link -I "$JAR" --manifest "$folder/AndroidManifest.xml" -A "$folder/assets" -o "$folder/unsigned.apk" "$folder/resources.zip"
  zip -q -j "$folder/unsigned.apk" "$WORK/dex/classes.dex"
  "$TOOLS/zipalign" -f 4 "$folder/unsigned.apk" "$folder/aligned.apk"
  out="dist/mooreprint-negocio-$VERSION-$SIGNING_MODE.apk"
  if [[ "$SIGNING_MODE" == internal ]]; then out="dist/mooreprint-gestion-$VERSION-interna.apk"; fi
  "$TOOLS/apksigner" sign --ks "$SIGNING_KEYSTORE" --ks-key-alias "$SIGNING_ALIAS" --ks-pass env:MP_SIGN_PASSWORD --key-pass env:MP_SIGN_PASSWORD --out "$out" "$folder/aligned.apk"
  unset MP_SIGN_PASSWORD
  verify_signing "$out"
  "$TOOLS/zipalign" -c 4 "$out"
  "$TOOLS/aapt" dump badging "$out" > "dist/$variant-manifest.txt"
  grep -F "name='$pkg'" "dist/$variant-manifest.txt"
  grep -F "versionCode='$CODE'" "dist/$variant-manifest.txt"
  grep -F "versionName='$VERSION'" "dist/$variant-manifest.txt"
  unzip -p "$out" assets/www/config/runtime.json | node --input-type=module -e 'let s="";for await(const c of process.stdin)s+=c;const x=JSON.parse(s);if(x.url!==process.argv[1]||!x.key.startsWith("sb_publishable_"))process.exit(1)' "$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).url' "$runtime")"
  unzip -Z1 "$out" > "$WORK/entries"
  if grep -Eq '^assets/www/(public|solicitudes|admin/(finanzas|costos|tarifas|preprensa))/' "$WORK/entries"; then exit 1; fi
  for page in admin/index.html; do
    grep -Fx "assets/www/$page" "$WORK/entries"
  done
(cd dist && sha256sum *.apk > SHA256SUMS.txt)
