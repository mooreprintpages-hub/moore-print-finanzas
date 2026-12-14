# Preparación de la base PostgreSQL
SQL aislado en pending/ para crear únicamente mp_v2_orders y mp_v2_settings. No contiene DROP, TRUNCATE ni migración de pedidos anteriores. No aplicar en un proyecto compartido o equivocado. Procesar como migración revisada usando Supabase CLI y verificar acceso en la base al activar.

El Worker requiere SUPABASE_URL y SUPABASE_SECRET_KEY (preferida) o SUPABASE_SERVICE_ROLE_KEY, únicamente como secretos del servidor, nunca en GitHub ni en el navegador. Supabase no está activo por el simple hecho de desplegar el piloto. Con ambas configuraciones ausentes, el piloto usa la base D1 aislada. Con configuración parcial rechaza la operación en vez de guardar en otra base.
