#!/usr/bin/env bash
set -euo pipefail
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/android-sdk}}"
mkdir -p "$SDK"
if [[ -x "$SDK/build-tools/35.0.0/aapt2" && -f "$SDK/platforms/android-35/android.jar" ]]; then
  echo "Android SDK 35 already installed."
else
  WORK="$(mktemp -d)"
  trap 'rm -rf "$WORK"' EXIT
  curl --fail --location --retry 3 --silent --show-error https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip -o "$WORK/tools.zip"
  echo "2d2d50857e4eb553af5a6dc3ad507a17adf43d115264b1afc116f95c92e5e258  $WORK/tools.zip" | sha256sum -c -
  unzip -q "$WORK/tools.zip" -d "$WORK/unpacked"
  mkdir -p "$SDK/cmdline-tools"
  mv "$WORK/unpacked/cmdline-tools" "$SDK/cmdline-tools/12.0"
  MANAGER="$SDK/cmdline-tools/12.0/bin/sdkmanager"
  # sdkmanager exits after reading answers; yes can receive SIGPIPE.
  set +o pipefail
  yes | "$MANAGER" --sdk_root="$SDK" --licenses >/dev/null
  set -o pipefail
  "$MANAGER" --sdk_root="$SDK" --install 'platforms;android-35' 'build-tools;35.0.0'
fi
test -f "$SDK/platforms/android-35/android.jar"
test -x "$SDK/build-tools/35.0.0/apksigner"
if [[ -n "${GITHUB_ENV:-}" ]]; then printf 'ANDROID_SDK_ROOT=%s\nANDROID_HOME=%s\n' "$SDK" "$SDK" >> "$GITHUB_ENV"; fi
