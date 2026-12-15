---
name: mooreprint-finanzas-inventario
description: Implementar inventario, compras, gastos, pagos, caja y reportes.
---

# Moore Print — finanzas-inventario

Inventario basado en movimientos, lotes, reservas, tránsito, mermas y unidades coherentes. Compras con proveedor y costo histórico. Pagos, reembolsos, gastos y transferencias en cuentas, separados de ventas; calcular saldo desde movimientos válidos. Conciliar caja, no duplicar ingresos al convertir cotización ni registrar anticipo dos veces. Rentabilidad por pedido con costo real y estimado separados. Operaciones atómicas, auditoría, reversión en lugar de borrar movimientos y permisos específicos. Recibo individual: importe, fecha, método y referencia del movimiento persistido; no inventar saldo histórico ni confundir acumulado con pago individual. Consultar pagos por pedido bajo RLS y sin cargar todos al inicio. No presentar indicadores sin datos reales. Pagos offline cifrados, un pendiente por pedido existente, clave inmutable, registrar solo dinero recibido, sincronización manual propietario, reintentar con misma clave incluso saldo cero. Anticipo local se confirma junto con creación atómica del pedido. No emitir recibo oficial hasta confirmación; distinguir fecha local de fecha servidor.

## Antes de terminar
Revisar AGENTS.md y alcance; añadir o actualizar pruebas específicas, documentar decisiones y reportar verificaciones reales, pendientes y riesgos. No publicar producción sin aprobación.
