---
name: mooreprint-admin-operacion
description: Implementar administración, cotizaciones, pedidos y producción.
---

# Moore Print — admin-operacion

Login real con Supabase Auth; roles jefe/empleado y permisos por acción. Prioridad: captura directa sencilla con cliente, descripción libre, precio acordado, entrega y anticipo. Cotizador opcional, no bloquear captura del propietario por tarifas. Pedidos directos en operación transaccional e idempotente. Un folio por pedido, filtros por folio y cliente. No depender de solicitudes públicas. UI simple; herramientas secundarias en Más. Cotización versionada, precio histórico, anticipo, saldo, fecha de entrega, aprobación de diseño, etapas de producción y entrega. Registrar responsables, cambios y auditoría; no marcar pagado por edición manual de estado. Evitar eliminaciones físicas de registros comerciales; distinguir cancelación y archivo.

## Antes de terminar
Revisar AGENTS.md y alcance; añadir o actualizar pruebas específicas, documentar decisiones y reportar verificaciones reales, pendientes y riesgos. No publicar producción sin aprobación.
