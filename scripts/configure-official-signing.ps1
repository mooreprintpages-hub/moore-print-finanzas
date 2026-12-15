# Run locally in PowerShell, not in ChatGPT or GitHub Actions.
# Requires Java keytool and GitHub CLI, authenticated as repository owner.
# The encrypted keystore is retained locally. Do not place it in the Git repo.
$ErrorActionPreference = "Stop"
$repo = "mooreprintpages-hub/moore-print-finanzas"
if (!(Get-Command keytool -ErrorAction SilentlyContinue)) { throw "Instala Java JDK (keytool) primero." }
if (!(Get-Command gh -ErrorAction SilentlyContinue)) { throw "Instala GitHub CLI primero." }
$account = (gh api user --jq '.login')
if ($LASTEXITCODE -ne 0 -or $account -ne "mooreprintpages-hub") { throw "Inicia sesión en GitHub CLI con mooreprintpages-hub." }
$dir = Join-Path $env:LOCALAPPDATA "MoorePrint\Signing"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$key = Join-Path $dir "mooreprint-official.p12"
$cert = Join-Path $dir "mooreprint-official.der"
$secure = Read-Host "Contraseña de firma (16 caracteres ASCII o más; guárdala en tu gestor)" -AsSecureString
$pwd = [System.Net.NetworkCredential]::new("", $secure).Password
if ($pwd.Length -lt 16 -or $pwd -notmatch '^[!-~]+$') { throw "Usa al menos 16 caracteres ASCII imprimibles, sin espacios." }
try {
  $env:MP_LOCAL_KEY_PASSWORD = $pwd
  if (!(Test-Path $key)) {
    & keytool -genkeypair -storetype PKCS12 -keystore $key -alias mp-official -keyalg RSA -keysize 3072 -validity 10950 -dname "CN=Moore Print Negocio" -storepass:env MP_LOCAL_KEY_PASSWORD -noprompt
    if ($LASTEXITCODE -ne 0) { throw "No se creó la llave." }
  } else {
    Write-Host "Reutilizando la llave oficial existente; nunca se reemplaza."
  }
  & keytool -exportcert -keystore $key -alias mp-official -file $cert -storepass:env MP_LOCAL_KEY_PASSWORD
  if ($LASTEXITCODE -ne 0) { throw "No se pudo verificar la llave con esa contraseña." }
  $fingerprint = (Get-FileHash -Algorithm SHA256 $cert).Hash.ToLowerInvariant()
  Write-Host "Llave cifrada: $key"
  Write-Host "Haz una copia de seguridad del archivo .p12 fuera de esta computadora y guarda la contraseña por separado."
  if ((Read-Host "Escribe RESPALDADA después de hacer una copia segura") -cne "RESPALDADA") { throw "No se configuró GitHub." }
  [Convert]::ToBase64String([IO.File]::ReadAllBytes($key)) | gh secret set MP_OFFICIAL_KEYSTORE_BASE64 --repo $repo
  if ($LASTEXITCODE -ne 0) { throw "No se guardó el secreto de la llave." }
  $pwd | gh secret set MP_OFFICIAL_KEYSTORE_PASSWORD --repo $repo
  if ($LASTEXITCODE -ne 0) { throw "No se guardó el secreto de la contraseña." }
  gh variable set MP_OFFICIAL_CERT_SHA256 --body $fingerprint --repo $repo
  if ($LASTEXITCODE -ne 0) { throw "No se guardó la huella." }
  Write-Host "Firma configurada. No se compiló ni publicó una aplicación."
} finally {
  Remove-Item Env:MP_LOCAL_KEY_PASSWORD -ErrorAction SilentlyContinue
  $pwd = $null
  if ($secure) { $secure.Dispose() }
}
