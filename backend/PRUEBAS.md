# Checkout Pro: preparación de pruebas

El checkout está deshabilitado por defecto (`CHECKOUT_ENABLED=false`). Esta integración es experimental y no está lista para producción. El prefijo `APP_USR` no permite identificar con seguridad el entorno: corroborá que el token provenga de **Prueba**. Nunca cargues credenciales de producción. Los ensayos con Mercado Pago y D1 aún están pendientes.

1. Crear una cuenta en Cloudflare y comprobar el plan gratuito y sus límites actuales. No contratar servicios pagos. No crear otro repositorio.
2. Crear una aplicación Checkout Pro en Mercado Pago Developers. En Integraciones elegir **Prueba**, obtener el Access Token de prueba y crear una cuenta compradora de prueba. No pegar secretos en GitHub, en el navegador ni en el chat.
3. Instalar Wrangler siguiendo su documentación oficial; iniciar sesión y crear una base D1 de prueba cuando se autorice el despliegue. Sustituir `REPLACE_WITH_D1_ID` en `wrangler.jsonc` por el identificador de esa base y aplicar `schema.sql` a la base de prueba.
4. Para desarrollo local, crear manualmente `backend/.dev.vars` (ignorado por Git) con dos líneas: `MP_TEST_ACCESS_TOKEN="valor de prueba"` y `MP_WEBHOOK_SECRET="firma de prueba"`, reemplazando los textos entre comillas. No pegues los valores en el chat. Para un Worker aislado de prueba, ejecutar desde `backend` `npx wrangler secret put MP_TEST_ACCESS_TOKEN` y pegar el token cuando Wrangler lo solicite; repetir con `npx wrangler secret put MP_WEBHOOK_SECRET` y la firma. No ponerlos en `wrangler.jsonc` ni en comandos como argumentos.
5. En Mercado Pago, entrar a la aplicación → Webhooks → entorno **Prueba**, indicar la URL HTTPS del Worker de prueba terminada en `/api/webhook`, seleccionar el evento Order y guardar. La firma generada en esa pantalla es `MP_WEBHOOK_SECRET`. Para retorno al sitio se necesita un origen HTTPS público de prueba; `STORE_ORIGIN` debe coincidir exactamente y `/api/*` debe dirigirse al Worker desde ese mismo origen. Esto requiere configurar un entorno de prueba separado: no se debe asociar la ruta a la tienda pública.
6. Solo cuando se haya confirmado el entorno de prueba y revisado el aislamiento, cambiar `CHECKOUT_ENABLED` en el Worker de prueba. Verificar compras aprobadas, pendientes y rechazadas con la cuenta compradora y las tarjetas de prueba de Mercado Pago, además de notificaciones duplicadas, importes alterados y bloqueo de cadetería y portafotos. Las cuotas se eligen en el checkout oficial. La URL de retorno muestra el resultado consultado al servidor y no confía en los parámetros de Mercado Pago.

El importe de cadetería se coordina por WhatsApp y no se cobra automáticamente. Portafoto Mitsy queda excluido del pago automático porque la regla comercial de su promoción aún no está confirmada. Los precios de prueba están duplicados en `worker.mjs`; deben centralizarse en una fuente confiable y sincronizada antes de habilitar pagos.

## Recursos de prueba creados

- Worker: `hoshi-checkout-test`, con `CHECKOUT_ENABLED=false`.
- Base D1 independiente: `hoshi-checkout-test`, vinculada como `DB`.
- URL prevista para notificaciones: `https://hoshi-checkout-test.mikamaldonadosc.workers.dev/api/webhook`.

Cloudflare confirmó el despliegue, pero el acceso HTTPS desde este equipo falló durante la comprobación inicial. Verificar conectividad y certificado antes de configurar o probar webhooks. El Worker aún no tiene los secretos ni un sitio HTTPS de prueba asociado; `STORE_ORIGIN` conserva su valor local. No habilitar el checkout hasta resolver estos puntos y validar las credenciales de prueba.
