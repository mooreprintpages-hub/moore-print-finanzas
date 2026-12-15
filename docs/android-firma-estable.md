# Firma estable Android de PRUEBAS

No usar una llave de producción. No enviar contraseña ni llave por chat, Git, correo ni archivos de CI. Generar y conservar la llave en una ubicación privada fuera del repositorio, con copia de seguridad privada. Se requiere Java (keytool) y acceso de administración al repositorio.

## Windows PowerShell (una sola vez)
En una carpeta privada fuera del repositorio:

```powershell
keytool -genkeypair -storetype PKCS12 -keystore mooreprint-pruebas.p12 -alias mp-test -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Moore Print PRUEBAS ESTABLE"
keytool -exportcert -keystore mooreprint-pruebas.p12 -alias mp-test -file mooreprint-pruebas-public.der
(Get-FileHash .\mooreprint-pruebas-public.der -Algorithm SHA256).Hash.ToLower()
```

La contraseña se solicita de forma interactiva. Conserva la llave y contraseña por separado. El certificado DER es público. En Settings → Secrets and variables → Actions, configura:
- Secret MP_TEST_KEYSTORE_BASE64: contenido Base64 de la llave; para copiarlo al portapapeles local: `[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path .\mooreprint-pruebas.p12))) | Set-Clipboard`. Pegar solo en el campo de secret de GitHub y limpiar portapapeles.
- Secret MP_TEST_KEYSTORE_PASSWORD: contraseña de la llave.
- Variable MP_TEST_CERT_SHA256: huella SHA256 del DER en 64 caracteres hexadecimales.

No sobrescribir estos valores en cada actualización; solo la misma llave permite actualizar el mismo paquete.

## Compilar
Actions → Moore Print negocio APK → Run workflow → rama rebuild/moore-print-v1 → signing stable. Si no aparece Run workflow porque el workflow no está en la rama predeterminada, no modificar main sin autorización; preparar activación por el mecanismo autorizado de CI. La compilación stable requiere los tres valores; falla si falta alguno o la huella no coincide. Los pushes normales generan APK temporal. En el artefacto consultar signing-info.txt y SHA256SUMS.txt. No descargar una APK temporal para actualizar la estable.

Paquete estable mx.mooreprint.admin.pruebas.estable, separado de mx.mooreprint.admin.pruebas y de producción. Primera instalación puede coexistir con la temporal; los datos no se transfieren automáticamente. Respalda y restaura los pendientes con la misma cuenta y contraseña, verifica que se recuperaron antes de retirar la versión anterior. No mantengas dos copias activas de la misma bóveda. En posteriores versiones stable, mismo paquete, llave y versionCode creciente permiten actualización in situ (validar físicamente).