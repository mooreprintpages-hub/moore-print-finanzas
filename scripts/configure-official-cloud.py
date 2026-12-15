#!/usr/bin/env python3
"""Owner-operated, browser Codespace signing bootstrap. Never run in CI."""
import base64
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import urllib.error

REPO = "mooreprintpages-hub/moore-print-finanzas"
ORIGIN = "https://iesiqptjarsvkgdkdedo.supabase.co"
BUCKET = "mp-official-signing-backup"
NAME = "mooreprint-official.p12"
LIMIT = 65536
ROOT = Path(__file__).resolve().parents[1]
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None
OPENER = urllib.request.build_opener(NoRedirect())
def request(path, headers, method="GET", data=None):
    req = urllib.request.Request(ORIGIN + path, data=data, headers=headers, method=method)
    try:
        with OPENER.open(req, timeout=45) as response:
            content = response.read(LIMIT + 1)
            if len(content) > LIMIT:
                raise RuntimeError("Respuesta demasiado grande.")
            return content
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"Supabase rechazó la operación (HTTP {e.code}).") from None

def run(args, data=None, env=None):
    result = subprocess.run(args, input=data, capture_output=True, env=env, check=False)
    if result.returncode:
        raise RuntimeError(f"Falló {args[0]}; verifica acceso y configuración. No se muestran secretos.")
    return result.stdout

def main():
    if not sys.stdin.isatty() or os.environ.get("GITHUB_ACTIONS"):
        raise RuntimeError("Ejecuta en una terminal privada interactiva, nunca en CI.")
    if not all(shutil.which(x) for x in ("gh", "keytool")):
        raise RuntimeError("Se necesitan gh y keytool en el entorno de desarrollo.")
    cfg = json.loads((ROOT / "android/official-runtime.json").read_text())
    if cfg.get("url") != ORIGIN or not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", cfg.get("key", "")):
        raise RuntimeError("Configuración oficial inválida.")
    env = os.environ.copy()
    for key in ("GH_TOKEN", "GITHUB_TOKEN"):
        env.pop(key, None)
    if json.loads(run(["gh", "api", "user", "--jq", "{login: .login}"], env=env))["login"] != "mooreprintpages-hub":
        raise RuntimeError("Autentica GitHub CLI con la cuenta propietaria.")
    variables = json.loads(run(["gh", "variable", "list", "--repo", REPO, "--json", "name,value"], env=env))
    pinned = next((x["value"] for x in variables if x["name"] == "MP_OFFICIAL_CERT_SHA256"), None)
    secrets = {x["name"] for x in json.loads(run(["gh", "secret", "list", "--repo", REPO, "--json", "name"], env=env))}
    email = input("Correo de tu cuenta propietaria de Moore Print: ").strip()
    login = getpass.getpass("Contraseña de acceso a Moore Print (no se muestra): ")
    auth = json.loads(request("/auth/v1/token?grant_type=password", {"apikey":cfg["key"],"Content-Type":"application/json"}, "POST", json.dumps({"email":email,"password":login}).encode()))
    del login
    token = auth["access_token"]
    headers = {"apikey":cfg["key"],"Authorization":"Bearer "+token}
    biz = json.loads(request("/rest/v1/mp2_businesses?code=eq.moore-print&select=id", headers))
    if len(biz) != 1:
        raise RuntimeError("Negocio no autorizado.")
    role = json.loads(request("/rest/v1/mp2_memberships?business_id=eq."+biz[0]["id"]+"&user_id=eq."+auth["user"]["id"]+"&select=role", headers))
    if role != [{"role":"owner"}]:
        raise RuntimeError("Solo el propietario puede configurar la firma.")
    listing = json.loads(request("/storage/v1/object/list/"+BUCKET, {**headers,"Content-Type":"application/json"}, "POST", json.dumps({"prefix":"","search":NAME,"limit":2,"offset":0}).encode()))
    if not isinstance(listing, list) or any(x.get("name") != NAME for x in listing) or len(listing)>1:
        raise RuntimeError("Listado de respaldo inesperado.")
    existing = bool(listing)
    if not existing and (pinned is not None or secrets.intersection({"MP_OFFICIAL_KEYSTORE_BASE64","MP_OFFICIAL_KEYSTORE_PASSWORD"})):
        raise RuntimeError("Ya hay configuración de firma pero no respaldo: no se generará una llave distinta.")
    password = getpass.getpass("Contraseña de FIRMA (nueva si no existe respaldo; guárdala aparte): ")
    if not re.fullmatch(r"[!-~]{16,}", password):
        raise RuntimeError("Usa al menos 16 caracteres ASCII imprimibles sin espacios.")
    if not existing and password != getpass.getpass("Repite la contraseña de firma: "):
        raise RuntimeError("Las contraseñas no coinciden.")
    if not existing and input("Guarda esta contraseña en un gestor seguro. Escribe GUARDADA: ") != "GUARDADA":
        raise RuntimeError("No se generó la llave.")
    env["MP_LOCAL_KEY_PASSWORD"] = password
    with tempfile.TemporaryDirectory(prefix="mp-sign-") as tmp:
        os.chmod(tmp, 0o700)
        key = Path(tmp)/NAME
        cert = Path(tmp)/"cert.der"
        object_path = "/storage/v1/object/authenticated/"+BUCKET+"/"+NAME
        if existing:
            key.write_bytes(request(object_path, headers))
        else:
            run(["keytool","-genkeypair","-storetype","PKCS12","-keystore",str(key),"-alias","mp-official","-keyalg","RSA","-keysize","3072","-validity","10950","-dname","CN=Moore Print Negocio","-storepass:env","MP_LOCAL_KEY_PASSWORD","-noprompt"], env=env)
        os.chmod(key, 0o600)
        run(["keytool","-exportcert","-keystore",str(key),"-alias","mp-official","-file",str(cert),"-storepass:env","MP_LOCAL_KEY_PASSWORD"], env=env)
        fingerprint = hashlib.sha256(cert.read_bytes()).hexdigest()
        if pinned is not None and pinned.lower() != fingerprint:
            raise RuntimeError("Huella distinta: no se reemplazará la firma existente.")
        raw = key.read_bytes()
        if not 0 < len(raw) <= LIMIT:
            raise RuntimeError("Tamaño de llave inválido.")
        if not existing:
            request("/storage/v1/object/"+BUCKET+"/"+NAME, {**headers,"Content-Type":"application/x-pkcs12","x-upsert":"false"}, "POST", raw)
        if request(object_path, headers) != raw:
            raise RuntimeError("No se verificó el respaldo remoto. No se configuraron secretos.")
        print("Respaldo cifrado en Supabase verificado.")
        run(["gh","secret","set","MP_OFFICIAL_KEYSTORE_BASE64","--repo",REPO], base64.b64encode(raw), env)
        run(["gh","secret","set","MP_OFFICIAL_KEYSTORE_PASSWORD","--repo",REPO], password.encode(), env)
        run(["gh","variable","set","MP_OFFICIAL_CERT_SHA256","--body",fingerprint,"--repo",REPO], env=env)
        print("Firma configurada. Huella pública SHA256:",fingerprint)
    print("No se generó ni publicó APK. Elimina el Codespace al terminar; conserva tu contraseña.")
if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, KeyError, ValueError) as e:
        print("Configuración detenida:", str(e) if isinstance(e, RuntimeError) else "Error de configuración.", file=sys.stderr)
        sys.exit(1)
