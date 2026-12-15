---
name: mooreprint-arquitectura
description: Diseñar o modificar arquitectura, módulos y código compartido.
---

# Moore Print — arquitectura

Una sola aplicación interna de negocio, con dominio, datos y UI compartidos. No recuperar app pública sin autorización. Una sola fuente de verdad por regla; no copiar calculadoras ni componentes. Diseñar módulos con contratos tipados y dependencias explícitas. Elegir dependencias mantenidas y gratuitas; documentar decisiones y migraciones. No reutilizar código legado de la reconstrucción. Ante un defecto corregir la causa, retirar código obsoleto y añadir regresión; sin parches ni excepciones temporales ocultas. Mantener web y Android desde la misma lógica de negocio.

## Antes de terminar
Revisar AGENTS.md y alcance; añadir o actualizar pruebas específicas, documentar decisiones y reportar verificaciones reales, pendientes y riesgos. No publicar producción sin aprobación.
