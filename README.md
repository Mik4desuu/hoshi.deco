# hoshi.deco
sitio web catalogo de hoshi.deco

## Datos del catálogo

Los productos se mantienen en el arreglo `productos` de `script.js`. Cada entrada admite `id` estable, `nombre`, `precio`, `categoria`, `subcategoria`, `imagen`, `imagenes` (fotos adicionales), `descripcion`, `informacion`, `fechaAlta` (fecha ISO verificada), `destacado` y `variantes`. Cada variante disponible requiere `id`, `nombre`, `color` CSS, `imagen` real y `disponible: true`; opcionalmente puede incluir `imagenes` adicionales. No usar fotos de otra variante. Los enlaces compartibles usan `?producto=ID`.

El catálogo no contiene fechas de alta ni variantes con fotografías verificadas, por eso los controles correspondientes permanecen deshabilitados. Los importes existentes se consideran precios unitarios; la promoción de portafotos necesita confirmación antes de automatizarla. El envío por cadetería se cotiza por separado.

Los pedidos por WhatsApp usan el número proporcionado por Hoshi. Mercado Pago todavía no está integrado: requiere un servicio seguro con almacenamiento persistente que cree la orden con importes verificados, valide la firma de los webhooks y consulte el estado en Mercado Pago. No se deben poner credenciales privadas en el navegador ni considerar un retorno del cliente como comprobante de pago. También faltan modelos identificados, medidas verificadas, materiales, cuidados y fotografías por variante para completar las fichas.
