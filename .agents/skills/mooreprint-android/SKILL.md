---
name: mooreprint-android
description: Crear o modificar builds Android internos de negocio.
---

# Moore Print — android

Compilar una sola app interna; separar ambientes con identificadores distintos de prueba y producción; nombre visible PRUEBAS y credenciales de pruebas. Firmas oficiales protegidas, nunca en repositorio; pruebas estables con paquete independiente, keystore secreto y huella SHA256 fijada, sin caída silenciosa a firma temporal; registrar tipo de firma y huella en artefacto; versionCode creciente y versionName coherente por aplicación. Generar APK instalable de prueba, verificar manifiesto, checksum y que apunta al entorno correcto. Entregar enlace directo autorizado, nunca publicar APK de pruebas como oficial. Validar instalación independiente, actualización, login, navegación, permisos y conectividad en dispositivo. No declarar instalación realizada sin comprobación del usuario.

## Antes de terminar
Revisar AGENTS.md y alcance; añadir o actualizar pruebas específicas, documentar decisiones y reportar verificaciones reales, pendientes y riesgos. No publicar producción sin aprobación.
