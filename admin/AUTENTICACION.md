# Acceso al panel de prueba con GitHub

El panel tiene una implementación de OAuth para la cuenta de GitHub autorizada y un correo verificado permitido. La aplicación solicita únicamente `user:email`, sin permisos de repositorio. Verifica el identificador numérico de GitHub y el correo en el servidor; utiliza estado de un solo uso, PKCE, cookies seguras y sesiones con vencimiento. Los tokens de GitHub no se guardan en la base de datos.

Para configurar el entorno aislado de prueba se necesita crear una OAuth App en GitHub, con callback exacto `https://hoshi-admin-test.mikamaldonadosc.workers.dev/auth/callback`. Configurar `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_USER_ID` y `ADMIN_EMAIL` como secretos del Worker. No compartir secretos por chat ni agregarlos a archivos o commits. El Worker rechaza el acceso si falta configuración. La implementación tiene pruebas automatizadas con respuestas simuladas; falta probar el inicio de sesión real y revisar el despliegue antes de cargar datos privados o habilitar producción.

Cloudflare Access no fue activado: el alta ofrecida para esta cuenta exige un medio de pago y autorización de excedentes. No se aceptaron esas condiciones. Antes de producción también falta revisar los límites de intentos y el endurecimiento operativo.
