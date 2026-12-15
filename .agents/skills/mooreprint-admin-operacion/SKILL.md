---
name: mooreprint-admin-operacion
description: Implementar administración, cotizaciones, pedidos y producción.
---

# Moore Print — admin-operacion

Login real con Supabase Auth; roles jefe/empleado y permisos por acción. Bandeja pendientes/historial/equipo, filtros por folio y cliente. Conservar folio de la solicitud al convertirla en pedido; un pedido por solicitud, operación transaccional e idempotente. Cotización versionada, precio histórico, anticipo, saldo, fecha de entrega, aprobación de diseño, etapas de producción y entrega. Registrar responsables, cambios y auditoría; no marcar pagado por edición manual de estado. Evitar eliminaciones físicas de registros comerciales; distinguir cancelación y archivo.

## Antes de terminar
Revisar AGENTS.md y alcance; añadir o actualizar pruebas específicas, documentar decisiones y reportar verificaciones reales, pendientes y riesgos. No publicar producción sin aprobación.
