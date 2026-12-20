# Customer: banco local de fotografías de producto

Los archivos se sirven desde `/images/customizer/` (no `/assets/`). Tras publicar este mismo Customer, las URL estables para Android son `https://pikidelivery.com/images/customizer/<archivo>`. No requieren hotlinks de terceros ni cambios de infraestructura.

| Archivo | Correspondencia |
| --- | --- |
| `coca-cola.webp` | Coca-Cola original, no Pepsi ni otras colas |
| `coca-cola-zero.webp` | Coca-Cola Zero/cero/sin azúcar, con prioridad sobre original |
| `fanta-naranja.webp` | Fanta naranja |
| `fanta-limon.webp` | Fanta limón |
| `nestea-limon.webp` | Nestea limón original |
| `aquarius-limon.webp` | Aquarius original/limón |
| `aquarius-naranja.webp` | Aquarius naranja |
| `agua.webp` | Agua natural sin gas, referencia sin marca |
| `patatas.webp` | Patatas fritas, referencia fotográfica |
| `mayonesa.webp` | Mayonesa/mahonesa |
| `salsa.webp` | Ketchup/salsa de tomate; no barbacoa ni otras salsas |

`client/src/lib/productImages.ts` contiene la normalización de nombres y las exclusiones conservadoras de sabores/variantes desconocidos. Las fotos publicadas por el partner (`image`, `imageUrl`, `photoUrl`) tienen prioridad; si fallan se intenta el catálogo compatible. En cabecera se permite una fotografía gastronómica de categoría del banco existente, siempre rotulada «Fotografía ilustrativa»; nunca se presenta como foto propia del plato. Si tampoco hay categoría segura se mantiene el estado sin foto. Las imágenes no añaden modificadores, no alteran precio ni disponibilidad.

Fuentes, autores y licencias están en `/images/customizer/sources.html`, accesible desde el modal. Los packshots son reales; no se han generado ni redibujado marcas. Las fotos Creative Commons se reducen proporcionalmente y convierten a WebP, conservando sus licencias. El packshot de Nestea solo elimina margen blanco exterior.

## Notas y precio

El modal devuelve `(selections, quantity, notes)`. Home conserva los tres valores. La cesta y su persistencia separan líneas con instrucciones distintas. El transporte incorpora la nota opcional en `items[].notes` (máximo 500 caracteres), sin reutilizar `deliveryNote`, que sigue destinado al Rider. El contrato local de `server/routers.ts` acepta ese campo como metadato; los precios se siguen recalculando desde el catálogo y la API de checkout sigue siendo autoritativa.

La API central conserva y valida `items[].notes` en cotización, checkout, relectura transaccional y esquema de línea; 74 pruebas focales verifican también el contrato de cocina/archivo Partner y su aislamiento. Esto no demuestra por sí solo representación visual en todas las versiones Partner ni entrega de un pedido real; no se han creado pedidos de prueba en producción.

## Validación local reproducible

- `node_modules/.bin/vitest run --root . --config vitest.customer-product.config.mjs`: 116 pruebas de componente React real, SSR de alérgenos, precios, límites, imágenes, cesta y catálogo, incluidas referencias ilustrativas. La comparación con la base confirma siete fallos heredados; la exposición documental a analítica se corrige por separado antes de publicar, sin presentar los demás como suite global verde.
- `python3 scripts/test-customer-product-browser.py`: arranca y detiene su propio Vite y Chromium en localhost; bloquea las solicitudes externas y no conecta con ninguna API. Fixture sintético de pruebas, no una web nueva ni una ruta de producción.
- `pnpm check` (equivalente `tsc --noEmit --incremental false` para no escribir caché en dependencias enlazadas) y `pnpm build`: conservan los scripts existentes. El estado de publicación se acredita mediante el commit/despliegue, no mediante estas pruebas locales.
