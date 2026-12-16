# Moore Print Gestión — primera etapa

**0.1.0-test.30** · Android interno y web de pruebas. Sin publicar.

Cinco apartados: pedidos, producción, listos para entregar, cobros y notas. La agenda y ajustes son auxiliares; los clientes se reutilizan dentro del pedido. El propietario introduce el precio manual; el empleado conserva la calculadora de tarifa obligatoria por permisos existentes. Las etapas de diseño aprobadas se conservan para no cambiar el contrato de datos.

La versión completa queda intacta en `rebuild/moore-print-v1`, commit `490c80dcf1fc981abe2b04173eb9ee2fab1643f7`. Los módulos avanzados se preservan en código pero se excluyen de los paquetes de Gestión. No se ejecutan migraciones ni se alteran registros, roles o proyectos Supabase. Esta rama usa únicamente Supabase Pruebas y un identificador Android distinto; los pendientes locales de otras APK no se transfieren automáticamente. No desinstalar la anterior hasta sincronizar o exportar su respaldo cifrado. Esto no constituye una copia independiente de la base de datos.

Validación: `npm run check`, `npm test`, `npm run test:browser`, `npm run web:test` y APK por GitHub Actions. Usar datos ficticios. No habilitar módulos adicionales sin autorización. PDF se comparte desde Android; la web permite imagen/texto.
