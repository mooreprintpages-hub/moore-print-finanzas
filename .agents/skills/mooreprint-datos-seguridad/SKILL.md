---
name: mooreprint-datos-seguridad
description: "Trabaja con Supabase y datos de Moore Print: esquema, roles, panel privado, archivos, respaldos y migraciones."
---

# mooreprint-datos-seguridad

- Comprueba destino exacto: Moore Print Finanzas y su repositorio. Nunca cruces credenciales, cambios o datos con SHALOM. Verifica qué base usa la versión a probar; no cambies el piloto a la base real sin validar permisos y datos.
- Auth e identidad verificadas en servidor. RLS y permisos mínimos; prueba lo que puede hacer un visitante, un usuario Equipo y Dueña por la API, no solo si un botón aparece. Secretos del servidor nunca en GitHub, navegador, chat o logs.
- Los diseños, pedidos, teléfonos y comprobantes son privados. El catálogo puede mostrar solo material autorizado. No uses un folio consecutivo como control de acceso.
- Usa datos ficticios en pruebas. Para migrar, define plan, comprueba respaldo y reversión. No borres tablas, datos o cuentas, no cambies accesos ni apliques cambios reales fuera del alcance aprobado.
- Mantén control de versión para evitar perder actualizaciones simultáneas; solicitudes y pagos deben tolerar reintentos sin duplicarse.
