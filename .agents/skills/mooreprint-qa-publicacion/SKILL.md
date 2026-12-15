---
name: mooreprint-qa-publicacion
description: Preparar CI, pruebas, releases y publicación web o APK.
---

# Moore Print — qa-publicacion

Trabajar en rama de reconstrucción y PR revisable; main y web oficial no se modifican durante pruebas. Ejecutar lint, tipos, unitarias, integración, migraciones/RLS y build reproducible; probar flujo interno de pedidos, producción, comprobantes y pagos, folio único, reintentos exactos tras respuestas ambiguas (no liberar clave por rechazo posterior), precios, saldo, permisos y Android. GitHub Actions de mínimo privilegio y sin cron innecesario. No desplegar por push a rama de pruebas. Publicar web y APK oficiales solo con aprobación explícita de usuario, etiqueta inmutable y release notes; misma versión validada, configuraciones por entorno, sin cambios manuales en producción. Documentar rollback y resultados; si no se ejecutó una prueba decirlo.

## Antes de terminar
Revisar AGENTS.md y alcance; añadir o actualizar pruebas específicas, documentar decisiones y reportar verificaciones reales, pendientes y riesgos. No publicar producción sin aprobación.
