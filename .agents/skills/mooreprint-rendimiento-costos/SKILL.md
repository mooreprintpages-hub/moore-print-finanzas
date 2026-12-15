---
name: mooreprint-rendimiento-costos
description: Diseñar rendimiento y controlar consumo de GitHub y Supabase.
---

# Moore Print — rendimiento-costos

Mantener servicios en plan gratuito, sin contratar ni activar cobros sin autorización. Paginar y seleccionar columnas, índices para filtros reales, evitar N+1, cachear catálogo con invalidación al cambiar tarifas, sin fotografías ni adjuntos; no descargar historial completo al inicio; paginar clientes e historial bajo demanda, contadores y saldos íntegros calculados en servidor bajo RLS; paginar también pendientes por fecha/ID, agenda bajo demanda; selector de pedidos en finanzas por demanda; comprobar consultas con 100000 pedidos y 10000 clientes sintéticos sin datos reales. Offline: descarga manual de páginas seleccionadas, copias mínimas cifradas con fecha visible, sin descargar historial completo ni asumir que los datos son actuales. Sincronización offline automática opt-in por sesión desbloqueada, por eventos online/visibilidad y captura autorizada, sin polling ni cron; cola paginada, parar ante red o sesión no válida. Realtime solo donde aporte valor y con suscripciones acotadas. Evitar polling constante, tareas programadas innecesarias y duplicar datos. Medir consumo y latencia; informar antes de cambios que impliquen cuotas o servicios de pago. No sacrificar seguridad ni exactitud para ahorrar.

## Antes de terminar
Revisar AGENTS.md y alcance; añadir o actualizar pruebas específicas, documentar decisiones y reportar verificaciones reales, pendientes y riesgos. No publicar producción sin aprobación.
