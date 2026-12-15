# Alcance de reconstrucción

## Decisiones recuperadas de Dot
- Pública: catálogo, búsqueda, precios de venta visibles, cotizador por medidas/cantidad, solicitud con folio y WhatsApp explícito.
- Admin: autenticación, jefe/empleado, bandeja pendientes/historial/equipo, búsqueda por folio/cliente; convertir solicitud al mismo folio; cotizaciones, pedidos, anticipo, saldo, entrega y producción.
- Pruebas sin datos reales, sin mensajes reales. Supabase Pruebas separado de Finanzas. Lona de referencia 1 × 1.75 m = $150 MXN con tarifa de $85/m² y redondeo hacia arriba a $5. Tazas requieren tarifa autorizada.
- Identidad Moore Print negro y amarillo. Web pública y panel privado; APK pública y administrativa con variantes de prueba aisladas. Precios internos privados.

## Orden de implementación
1. Arquitectura, identidad, navegación, configuración de ambientes, CI sin deploy.
2. Núcleo de datos, roles, permisos, RLS, catálogo y tarifas; migraciones revisadas solo en pruebas.
3. Catálogo y cotizador público; solicitud y bandeja admin con folio único.
4. Clientes, cotizaciones versionadas, pedidos, artes, producción, pagos y entrega.
5. Inventario, proveedores, compras, gastos, caja, reportes y rentabilidad.
6. APK de prueba instalable y validación real. Solo después de aprobación, versión oficial web y Android.

## Estado actual
Solo documentación y skills. No se ha creado APK, aplicado migración ni publicado web. Las versiones, framework, identificadores definitivos y esquema detallado se decidirán al implementar la base; no se presupone compatibilidad con tablas anteriores. No eliminar historial ni datos reales.
