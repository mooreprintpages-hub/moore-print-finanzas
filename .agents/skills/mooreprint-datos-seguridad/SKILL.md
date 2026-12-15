---
name: mooreprint-datos-seguridad
description: Crear esquema, migraciones, acceso y consultas Supabase.
---

# Moore Print — datos-seguridad

Proyectos de pruebas y producción aislados; inspeccionar esquema antes de migrar. No borrar tablas ni datos existentes sin autorización explícita. Versionar SQL, constraints, índices, funciones y RLS; aplicar cambios a pruebas primero. business_id y membresía verificadas en servidor; denegar por defecto y probar acceso anónimo, cliente, empleado y jefe. Claves service_role solo backend seguro; no almacenar credenciales en GitHub ni cliente. Storage privado para diseños y datos personales, URL firmada de corta duración. Validar entrada y proteger contra reintentos, carreras y acceso cruzado. No copiar datos reales a pruebas.

## Antes de terminar
Revisar AGENTS.md y alcance; añadir o actualizar pruebas específicas, documentar decisiones y reportar verificaciones reales, pendientes y riesgos. No publicar producción sin aprobación.
