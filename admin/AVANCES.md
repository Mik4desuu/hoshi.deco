# Registro del panel de prueba

## Implementado

- Acceso GitHub OAuth con comprobación del identificador de cuenta y correo verificado, estado de un uso, PKCE, sesión con vencimiento y cierre de sesión. Las llamadas a GitHub no siguen redirecciones.
- Gestión privada de borradores, duplicación, archivado y restauración como borrador; vista previa básica, carga de fotos a KV, portada, orden, borrado y variantes con foto y stock, e importación individual desde una copia de Hoshi Gestión.
- Consulta de los últimos 100 pedidos de prueba, búsqueda por producto o identificador, filtro de pago y edición de estados básicos de producción y entrega.
- Resumen de pedidos de prueba con ventas aprobadas por día, semana y mes, filtros por fecha, gráfico diario, artículos más vendidos y productos con stock bajo. La ganancia permanece sin calcular cuando faltan costos y comisiones vinculados a las ventas.
- Exportación privada JSON de productos, costos, referencias de fotos, variantes, pedidos y estados. No incluye los archivos de imágenes, sesiones ni credenciales; no implementa restauración y no garantiza una instantánea transaccional entre ambas bases.

## Probado

Pruebas automatizadas con servicios simulados y SQLite, incluida validación de identidad, denegación de acceso sin autenticación y cálculo del resumen con pedidos de distintos estados y fechas. En Safari se verificó el acceso real con Mik4desuu, la carga de dos fotografías a KV, dos variantes con fotos independientes y su persistencia tras recargar. El borrador de prueba quedó archivado. La exportación desde el navegador autenticado aún no se ha probado.

## Pendiente

Restauración de imágenes desde respaldo (R2 no activado), publicación y sincronización del catálogo y precios del checkout, baja de productos, configuración y validación de promociones, protección operativa adicional, copias completas de imágenes, gestión comercial completa, rentabilidad y pruebas responsive integrales. No habilitar cobros reales ni publicar en producción. Las diferencias por medio de pago requieren revisión legal y comercial antes de habilitarse.

## Conexión de catálogo en construcción

Se preparó y probó una proyección de productos y una lista de fotos públicas separadas de la base administrativa. La proyección excluye costos internos y exige una portada y fotos pertenecientes al producto para sus variantes. Hay rutas de lectura de catálogo e imágenes en código, pero todavía no están conectadas a la tienda ni desplegadas: faltan publicación desde el panel, importación de productos existentes, sincronización de precios, manejo de stock concurrente y la prueba completa del carrito. No utilizar esta base como catálogo publicado todavía.
