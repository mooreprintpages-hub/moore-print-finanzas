# Moore Print — instrucciones obligatorias

- Reconstrucción desde cero: no copiar código del piloto anterior. Corregir causas raíz, no parches ni lógica duplicada.
- Leer la skill correspondiente en `.agents/skills/mooreprint-*/SKILL.md` antes de modificar cada módulo; combinar las aplicables. `docs/alcance.md` define alcance inicial y criterios.
- Mantener pruebas y producción aisladas. No modificar main, web oficial, datos reales, WhatsApp ni accesos sin autorización específica. No publicar ninguna prueba. Mantener funciones avanzadas fuera del flujo diario. No agregar fotografías ni archivos adjuntos a pedidos, ni almacenamiento de diseños; sí permitir exportar comprobantes.
- App exclusivamente interna para el negocio; sin app pública ni solicitudes de clientes. Sin límites artificiales en cantidad de clientes/pedidos ni historial truncado; consultas paginadas y búsquedas completas. Un folio por pedido; precios aprobados, no inventados; centavos MXN, redondeo por pieza; roles y RLS reales. Nunca guardar secretos ni datos personales en Git.
- Plan gratuito; no activar facturación. No afirmar que un build, despliegue o prueba se ejecutó sin evidencia.
- PR revisable; pruebas automatizadas y APK instalable independiente, aprobación explícita antes de release oficial de web o Android. Entregar enlaces directos cuando existan.
