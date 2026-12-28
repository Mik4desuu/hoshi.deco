# Panel de administración: base privada en desarrollo

Este directorio no está desplegado. El Worker exige un contexto autenticado por Cloudflare Access y un correo autorizado; sin esas dos condiciones devuelve 403, también para los archivos estáticos. Debe tener su propia aplicación Access y su propia base D1, separada de la tienda y de la base de pruebas de pagos. `ADMIN_ORIGIN` es un marcador que debe configurarse tras crear y verificar el acceso. `ADMIN_EMAIL` se debe cargar como secreto del Worker, sin escribirlo en el repositorio. No usar recursos de Colegio Golden.

El avance actual permite crear, listar, editar, duplicar y archivar borradores privados con precio, categoría, descripción, stock y fabricación a pedido. No publica ni modifica el catálogo de la tienda. La integración con Hoshi Gestión, fotos/R2, variantes, pedidos, estadísticas y publicación aún no están implementadas. No cargar información real hasta completar y verificar el aislamiento y el control de acceso.

R2 Standard incluye un nivel gratuito, pero Cloudflare requiere completar la suscripción y factura los excedentes. No activar R2 ni contratar servicios sin autorización. El catálogo público y el cálculo del checkout deben leer únicamente una proyección de datos públicos revisada; jamás exponer `private_costs_json` ni vincular esta base al Worker público.
