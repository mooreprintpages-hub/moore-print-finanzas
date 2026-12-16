#!/usr/bin/env bash
# Source from build-test.sh. Stable mode must never fall back to a disposable key.
configure_signing() {
  SIGNING_MODE="${MP_SIGNING_MODE:-temporary}"
  SIGNING_ALIAS=mp-test
  case "$SIGNING_MODE" in
    temporary)
      TEST_PACKAGE="mx.mooreprint.admin.pruebas"
      TEST_LABEL="Moore Print PRUEBAS TEMPORAL"
      ;;
    stable)
      TEST_PACKAGE="mx.mooreprint.admin.pruebas.estable"
      TEST_LABEL="Moore Print Negocio PRUEBAS"
      if [[ -z "${MP_TEST_KEYSTORE_BASE64:-}" || -z "${MP_TEST_KEYSTORE_PASSWORD:-}" || ! "${MP_TEST_CERT_SHA256:-}" =~ ^[a-fA-F0-9]{64}$ ]]; then
        echo "Stable signing requires keystore, password and certificate fingerprint." >&2
        return 1
      fi
      ;;
    internal)
      if [[ "${MP_INTERNAL_APPROVED:-}" != yes || ! "${MP_INTERNAL_BUILD_ID:-}" =~ ^[0-9]+$ ]]; then
        echo "Internal production build requires explicit approval and a unique build ID." >&2; return 1
      fi
      TEST_PACKAGE="mx.mooreprint.gestion.interna.v${MP_INTERNAL_BUILD_ID}"
      TEST_LABEL="Moore Print Gestión Interna"
      ;;
    official)
      TEST_PACKAGE="mx.mooreprint.negocio"
      TEST_LABEL="Moore Print Gestión"
      SIGNING_ALIAS=mp-official
      if [[ "${MP_OFFICIAL_APPROVED:-}" != yes || -z "${MP_OFFICIAL_KEYSTORE_BASE64:-}" || -z "${MP_OFFICIAL_KEYSTORE_PASSWORD:-}" || ! "${MP_OFFICIAL_CERT_SHA256:-}" =~ ^[a-fA-F0-9]{64}$ ]]; then
        echo "Official build blocked: approval and dedicated signing key required." >&2; return 1
      fi
      ;;
    *) echo "Invalid signing mode." >&2; return 1 ;;
  esac
}
prepare_signing() {
  umask 077
  SIGNING_KEYSTORE="$WORK/test-signing.p12"
  if [[ "$SIGNING_MODE" == official ]]; then
    printf '%s' "$MP_OFFICIAL_KEYSTORE_BASE64" | base64 --decode > "$SIGNING_KEYSTORE"
    unset MP_OFFICIAL_KEYSTORE_BASE64
    export MP_SIGN_PASSWORD="$MP_OFFICIAL_KEYSTORE_PASSWORD"
    unset MP_OFFICIAL_KEYSTORE_PASSWORD
  elif [[ "$SIGNING_MODE" == stable ]]; then
    printf '%s' "$MP_TEST_KEYSTORE_BASE64" | base64 --decode > "$SIGNING_KEYSTORE"
    unset MP_TEST_KEYSTORE_BASE64
    export MP_SIGN_PASSWORD="$MP_TEST_KEYSTORE_PASSWORD"
    unset MP_TEST_KEYSTORE_PASSWORD
  else
    export MP_SIGN_PASSWORD=android
    keytool -genkeypair -storetype PKCS12 -keystore "$SIGNING_KEYSTORE" -storepass:env MP_SIGN_PASSWORD -alias mp-test -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=Moore Print TEMPORARY TEST ONLY" -noprompt >/dev/null 2>&1
  fi
}
verify_signing() {
  local apk="$1" result fingerprint
  result=$("$TOOLS/apksigner" verify --verbose --print-certs "$apk")
  printf '%s\n' "$result"
  fingerprint=$(printf '%s\n' "$result" | awk '/^Signer #1 certificate SHA-256 digest: / {print $NF}')
  [[ "$fingerprint" =~ ^[a-fA-F0-9]{64}$ ]] || { echo "Missing signer fingerprint." >&2; return 1; }
  if [[ "$SIGNING_MODE" == stable && "${fingerprint,,}" != "${MP_TEST_CERT_SHA256,,}" ]]; then
    echo "Certificate fingerprint mismatch. Refusing to publish artifact." >&2
    return 1
  fi
  if [[ "$SIGNING_MODE" == official && "${fingerprint,,}" != "${MP_OFFICIAL_CERT_SHA256,,}" ]]; then
    echo "Official certificate fingerprint mismatch." >&2; return 1
  fi
  printf 'mode=%s\npackage=%s\ncertificate_sha256=%s\n' "$SIGNING_MODE" "$TEST_PACKAGE" "$fingerprint" > dist/signing-info.txt
}
