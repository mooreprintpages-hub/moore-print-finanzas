# Moore Print Gestión — primera etapa

**0.1.0-test.30** · Android interno y web de pruebas. Sin publicar.

Cinco apartados: pedidos, producción, listos para entregar, cobros y notas. La agenda y ajustes son auxiliares; los clientes se reutilizan dentro del pedido. El propietario introduce el precio manual; el empleado conserva la calculadora de tarifa obligatoria por permisos existentes. Las etapas de diseño aprobadas se conservan para no cambiar el contrato de datos.

La versión completa queda intacta en `rebuild/moore-print-v1`, commit `490c80dcf1fc981abe2b04173eb9ee2fab1643f7`. Los módulos avanzados se preservan en código pero se excluyen de los paquetes de Gestión. No se ejecutan migraciones ni se alteran registros, roles o proyectos Supabase. Esta rama usa únicamente Supabase Pruebas y un identificador Android distinto; los pendientes locales de otras APK no se transfieren automáticamente. No desinstalar la anterior hasta sincronizar o exportar su respaldo cifrado. Esto no constituye una copia independiente de la base de datos.

Validación: `npm run check`, `npm test`, `npm run test:browser`, `npm run web:test` y APK por GitHub Actions. Usar datos ficticios. No habilitar módulos adicionales sin autorización. PDF se comparte desde Android; la web permite imagen/texto.

## Candidato oficial 1.0.0
Se habilita exclusivamente el empaquetado oficial firmado del mismo flujo simplificado, conservando el identificador oficial mx.mooreprint.negocio y el bloqueo por aprobación exacta, certificado y runtime oficial. La rama sigue siendo de pruebas en su ejecución normal. No se publica web ni se modifica main. El servidor oficial ya tiene las operaciones básicas; no necesita las migraciones de propuestas y metas para un pedido libre. No importar datos de prueba ni registros históricos sin conciliación. El propietario debe configurar la firma y respaldarla con el procedimiento privado en docs/cloud-signing.md; el tag y variable de aprobación se configuran solo sobre el commit validado. No usar datos reales hasta validar una instalación oficial y su acceso.

## Uso interno provisional 1.0.0
Autorizado para conectar al proyecto oficial con firma temporal y paquete independiente por ejecución de CI. No es la APK oficial definitiva. Requiere internet y sesión propietaria, no incluye offline ni módulos adicionales. No borrar ni migrar datos de versiones anteriores. La autenticación y RLS se mantienen. No se publica la web. Antes de registrar datos reales, comprobar acceso, pedidos existentes y conciliación con el historial antiguo. La firma definitiva conserva su flujo separado; una nueva APK temporal requerirá instalación aparte y no se comparte la bóveda local.
