# Moore Print · base nueva

Web privada de prueba e instalable en Android desde Chrome como PWA. No es una APK. Catálogo y cotización de ejemplo, más Admin con el mismo folio y roles simulados. El piloto no cobra, no envía WhatsApp y no debe recibir datos reales.

La web de prueba se ejecuta como Worker. Usa una base D1 nueva mientras no esté configurado Supabase. El adaptador Supabase y el SQL están separados en src y supabase/. No reemplazar main ni activar una base existente sin respaldo y autorización del alcance.

Pruebas: npm run build && npm test. Vista de desarrollo: npm run dev. El servidor local simula inicio de sesión y guarda datos en una base SQLite en memoria. Los archivos del sitio y la API no se guardan fuera de línea.
