# Moore Print Negocio

**0.1.0-test.29** · Android interno y web administrativa con Supabase Pruebas. No publicado. Utilizar datos ficticios.

- [Guía para la imprenta y validación](docs/test-29.md)
- [Investigación y decisiones](docs/referencias-operacion.md)
- [Preparación de producción](docs/official-preflight.md) y [firma privada](docs/cloud-signing.md). La preparación histórica de 1.0.0 no incluye las dos migraciones nuevas.
- Con Node 22 o posterior, ejecutar `npm run check`, `npm test` y `npm run test:browser` (Chrome). Ejecutar `tests/operations.sql` exclusivamente en Pruebas. El archivo usa una transacción revertida.
- `npm run web:test` prepara `dist/web-test`. Servir como raíz en localhost o un entorno privado de prueba, entrar en `/admin/`. No abrir por file://. No hay publicación al generar el paquete.
- La rama genera APK temporal y web de prueba en GitHub Actions. La firma estable y la oficial van por separado.
