---
name: mooreprint-datos-seguridad
description: Crear esquema, migraciones, acceso y consultas Supabase.
---

# Moore Print — datos-seguridad

Proyectos de pruebas y producción aislados; inspeccionar esquema antes de migrar. No borrar tablas ni datos existentes sin autorización explícita. Versionar SQL, constraints, índices, funciones y RLS; aplicar cambios a pruebas primero. business_id y membresía verificadas en servidor; denegar por defecto y probar acceso anónimo, cliente, empleado y jefe. Claves service_role solo backend seguro; no almacenar credenciales en GitHub ni cliente. No adjuntos ni fotografías de pedidos. Borradores de sesión por cuenta y negocio; modo offline Android con IndexedDB privado y cifrado AES-GCM por registro, contraseña local PBKDF2, sin tokens ni contraseñas almacenados; sincronizar únicamente tras revalidar propietario y conservar UUID y payload exactos. Respaldo local cifrado autenticado de colas pendientes, no tokens ni copias históricas, restaurar únicamente a instalación vacía y cuenta propietaria verificada, preservar claves y atomicidad. Distinguir no confirmado de pedido guardado. Validar entrada y proteger contra reintentos, carreras y acceso cruzado. No copiar datos reales a pruebas.

## Antes de terminar
Revisar AGENTS.md y alcance; añadir o actualizar pruebas específicas, documentar decisiones y reportar verificaciones reales, pendientes y riesgos. No publicar producción sin aprobación.
