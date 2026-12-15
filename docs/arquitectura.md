# Arquitectura inicial — 0.1.0-dev.1

Se elige una base estática modular de HTML, CSS y ES modules nativos, sin dependencias externas ni compilación, para validar interfaz y reglas antes de seleccionar SDK de autenticación y empaquetado Android. La interfaz pública y la administración tienen entradas separadas; dominio, estilos y configuración son compartidos. El cálculo de lona usa enteros de centavos y milímetros, sin redondeo flotante. La tarifa de referencia no está conectada a datos reales. El catálogo de pruebas no contiene costos internos ni clientes. El administrador está bloqueado, no tiene login simulado.

## Siguiente etapa
Inspeccionar exclusivamente Supabase Pruebas; diseñar contratos y esquema con RLS, roles verificados por servidor, catálogo versionado, solicitudes idempotentes y folio persistente. El servidor recalculará importes antes de persistir. Separar la configuración por ambiente y garantizar que producción no pueda consumir fixtures. Elegir wrapper Android tras validar UI y navegación. La web oficial requerirá aprobación y etiqueta estable. No hay despliegue ni APK en esta etapa.

## Comprobaciones
npm run check; npm test. CI sin despliegue. Vista local: npm run dev, abrir / y /admin/. Se requieren Node 22+ y navegador moderno. Las pruebas de navegador, CI, autenticación, integración y dispositivo deben verificarse por separado.
