# Fotos del panel de prueba

El espacio `hoshi-admin-test-photos` de Workers KV está conectado únicamente al Worker administrativo de prueba. El panel guarda imágenes optimizadas con nombres aleatorios; los metadatos y las asociaciones a productos y variantes se guardan en D1. Las rutas de fotos exigen la misma sesión privada que el panel. Todavía no existe exposición de fotos en el catálogo público.

Workers KV está incluido en el plan Workers Free, con 1 GB por cuenta, 100.000 lecturas y 1.000 escrituras diarias entre los límites publicados; si se agota una cuota gratuita, las operaciones correspondientes fallan. Las cuotas son compartidas por la cuenta, por lo que otros recursos de la cuenta también pueden verse afectados. KV tiene consistencia eventual: los cambios o las lecturas negativas en ubicaciones distintas pueden tardar en reflejarse. Consultar https://developers.cloudflare.com/kv/platform/limits/ y https://developers.cloudflare.com/kv/platform/pricing/.

R2 requiere suscripción y puede generar cargos al superar su franquicia; no fue activado. D1 permite BLOB de hasta 2 MB por fila, pero consumiría la cuota de base de datos y no es el almacenamiento elegido para imágenes. Ver https://developers.cloudflare.com/r2/get-started/ y https://developers.cloudflare.com/d1/platform/limits/.

La descarga JSON actual no incluye los archivos de fotos. Antes de almacenar material importante hay que comprobar la carga de extremo a extremo con la cuenta autorizada y definir copia de seguridad y restauración para los objetos KV. La tienda no publica ni sirve estas fotografías todavía.
