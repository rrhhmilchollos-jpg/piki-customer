# Portada de conversión de PIKI Customer

## Alcance y estado

Trabajo realizado exclusivamente en el repositorio existente `/home/ubuntu/piki-build/piki-customer`, partiendo de `origin/main` / `HEAD 5a3eb15`. Se revisaron la portada React, el HTML inicial, el generador SEO y sus dependencias, catálogo, rutas, medios, promociones y pruebas antes de los cambios. No se creó un proyecto Manus ni se cambió el hosting: se conserva Vercel y su configuración, añadiendo únicamente los rewrites explícitos de `/como-funciona`.

No se ha realizado commit, push ni despliegue. No se tocó Android, AAB, la API de flota ni otros repositorios. No se han hecho pedidos, pagos o escrituras de prueba en producción. El build final se encuentra en `dist/public` y el bundle Node existente en `dist/index.js`. La publicación y comprobación de `https://pikidelivery.com/` corresponden al padre.

## Experiencia nueva

La portada pasa de un bloque institucional/amarillo a una experiencia food-delivery naranja-rojo sobre blanco cálido. Incluye franja sticky, hero gastronómico fotográfico, buscador real de dirección/código postal, CTA «Pedir ahora» y «Descargar app», cinco categorías clicables, seis descubrimientos de restaurantes, catálogo operativo, ventajas de transparencia y bloque de instalación de app web. Se revisó en 1440 × 1000, 390 × 844 y 320 × 750, sin desbordamiento horizontal. La instalación móvil usa un layout específico para que el texto y CTA no queden apilados por falta de espacio.
En móvil, la foto abre el hero con un recorte compacto de 210 px, antes del copy y del comprobador, para que la comida sea visible en el primer viewport y no quede debajo de todo el formulario. En escritorio se mantiene la composición de dos columnas.

El hero usa la alternativa **«Tus restaurantes favoritos de Xàtiva y Algemesí, sin pagar de más»**, elegida durante la implementación para no publicar una comparación no acreditada. No se atribuye esta alternativa al texto solicitado por el usuario. No se utiliza «más baratos que en Glovo»: no se aportó evidencia comparable de productos, costes y condiciones. Tampoco se afirma un ahorro fijo de hasta 5 €, ni ETA o tasas inventadas. Se optó por explicar el total antes del pago, sin añadir un comparador de ahorro; no hay datos introducidos por el usuario que permitan una comparación verificable.

La franja usa **«🎁 ¡Tu primer pedido con descuento! Usa el código BIENVENIDA al pagar»**. En React se muestra cuando la campaña existente está vigente. Las condiciones visibles aclaran que la aplicación del descuento depende de la cuenta, cesta y condiciones actuales, y que se confirma en el resumen del pedido. No se modificaron campañas, elegibilidad, descuentos, importes, service fee, delivery fee, quote, creación de pedidos ni procesamiento de pagos.

## Funcionalidad y cobertura

El comprobador sigue siendo `ExpansionSearch`, con `resolveExpansion`, selección real de resultados, geolocalización, lista de espera y revisión de dirección. No se añadió un formulario decorativo ni se inventaron resultados. El HTML sin JavaScript no presenta un buscador falso: ofrece localidades/enlaces públicos y explica que la comprobación interactiva se activa al cargar PIKI.

Burgers, Sushi, Tacos, Pizza y Kebab filtran campos de cocina/categoría publicados mediante aliases explícitos. Los enlaces `/?category=…#restaurantes` inicializan el mismo filtro en React. Se conservan búsqueda textual y filtros originales, aislamiento municipal, catálogo de COSTERA-CORREDOR, validación de punto exacto, cobertura y revisión de dirección. Pizza puede mostrar cero resultados si el catálogo real no publica restaurantes en esa categoría.

Las seis tarjetas de descubrimiento son Kazoku Xàtiva, Eleven Burgers, Kings Tacos, Mr Rooster, Alibaba Kebab y Kazoku Algemesí. Si el restaurante está en el catálogo aplicable, la tarjeta abre la carta existente y muestra su disponibilidad publicada. Si no está disponible en esa localidad/contexto, enlaza a una página pública de su localidad y dice «Consulta disponibilidad». **Kazoku Algemesí no se incorpora al catálogo operativo de Xàtiva**. Las tarjetas editoriales no ofrecen tarifas ni tiempos inventados y no convierten un comercio cerrado en operativo. Los cerrados muestran su estado y el flujo de programación existente sigue separado de pedir inmediatamente.

En las tarjetas operativas, sin dirección confirmada, se muestra **«Comprueba envío con tu dirección»**, no una tarifa de entrega supuesto-exacta. Los ETA solo proceden del catálogo publicado y se ocultan para cerrados. Las promociones y el total de checkout siguen dependiendo de la cotización canónica existente.

Se conservan carrito/restauración de cesta, favoritos, cuenta, checkout invitado, pedidos, notificaciones, seguimiento, propinas, rutas profesionales y rutas existentes. «Descargar app» lleva al bloque de instalación de la PWA y a `/como-funciona#app`; no se inventa un enlace a App Store/Google Play. Se reutiliza `InstallAppBanner` y sus instrucciones reales del navegador.

### Corrección de seguridad detectada al ejecutar toda la suite

El test existente `customerCashAvailability.wiring.test.ts` descubrió un fallo **ya presente en HEAD 5a3eb15**: con una selección `stripe` no publicada y capacidades `[cash,bizum]`, el selector caía automáticamente en efectivo. La reproducción de la versión original está en `validation/customer-home-cash-baseline.log` y devolvió `cash`.

Por indicación del padre de resolver el fallo sin omitir tests, se corrigió únicamente `selectCustomerPaymentMethod`: preserva todo método explícito aún válido, incluido efectivo, y nunca elige efectivo como sustituto automático de tarjeta/Bizum no disponibles. Si no existe alternativa no-efectivo, falla cerrado con `null` y exige elección. Se mantienen sin cambios el test de seguridad original, condiciones del efectivo, garantías y quotes; se añaden tres casos de regresión cash-first/cash-only. No se realiza ninguna transacción.

## HTML y SEO

`client/index.html` incluye la misma portada gastronómica sin necesidad de ejecutar JS: hero, promoción con condiciones, categorías, seis tarjetas, ventajas, app y enlaces válidos. Title, description, Open Graph, Twitter Card, imagen social y canonical apuntan a los públicos reales. El viewport ya no bloquea el zoom.

El texto **«PIKI no es un simple directorio de restaurantes»** y el contenido institucional se trasladan a `/como-funciona`, con HTML generado, canonical propio, descripción, FAQs y ancla `#app`. La ruta también existe en React, en el servidor Express estático y en el sitemap request-time. El generador ya no tiene la landing institucional en `path: "/"`; su entrada es `/como-funciona`. Los tests del generador comprueban que el build no reintroduce el contenido viejo en Home y que permanece en la ruta informativa.

## Archivos exactos

### Implementación y assets

- `client/index.html`: portada inicial y metadata pública.
- `client/public/home-conversion.css`: diseño compartido entre HTML y React, responsive y accesibilidad.
- `client/src/pages/Home.tsx`: integración del nuevo hero, franja, filtros, ventajas y app; controles existentes preservados.
- `client/src/components/HomeConversion.tsx`: seis descubrimientos, ventajas y bloque PWA.
- `client/src/components/ExpansionSearch.tsx`: variante embebida; mantiene la lógica real de búsqueda/cobertura.
- `client/src/pages/ComoFunciona.tsx`: ruta institucional React.
- `client/src/App.tsx`: declaración de `/como-funciona`.
- `shared/customerHomeContent.ts`: contenido, categorías, aliases y selección editorial.
- `client/src/lib/restaurantMedia.ts`: WebP locales y distinción entre fotografía editorial y portada personalizada.
- `client/src/lib/customerPaymentMethods.ts`: corrección mínima de fallback automático a efectivo descrita arriba.
- `scripts/generate-seo-static.mjs`: traslado institucional, ruta/ancla app, documentos públicos y exclusión de originales fotográficos del build.
- `scripts/test-seo-static.mjs`: assertions de nueva Home y `/como-funciona` después de generación real.
- `server/_core/vite.ts`: metadata y ruta HTML informativa en servidor existente.
- `server/seo/hyperlocal.ts`: inclusión de `/como-funciona` en sitemap público.
- `vercel.json`: dos rewrites de la ruta informativa, sin cambiar proyecto ni hosting.
- `client/public/images/home/{burger-hero,burger-card,sushi-card,tacos-card,kebab-card,rooster-card,pizza-card,asian-card}.webp`: fotos locales optimizadas.
- `client/public/images/home/sushi-free-source.jpg`: original gratuito seleccionado en sustitución del archivo premium; los originales proporcionados permanecen intactos.

El build obligatorio también regenera los archivos existentes `client/public/{llms.txt,llms-full.txt,release.json,sw.js}` y `client/src/release-meta.ts`. `release.json` y `release-meta.ts` reflejan el commit base local; el build Vercel usa el SHA de la nueva publicación. `sw.js` se produce desde el template existente, sin editarlo ni activar force-update/Play-update.

### Tests y documentación

- `client/src/lib/customerHome.wiring.test.ts`: se mantienen los casos existentes y se actualizan las expectativas de copy/estructura obsoletas; se añade navegación por categoría y PWA.
- `client/src/lib/customerCatalogueView.test.ts` y `nationalExpansion.wiring.test.ts`: expectativas legítimas del nuevo filtro; se conservan todos los controles municipales/de cobertura y seguridad.
- `client/src/lib/restaurantMedia.test.ts`: rutas WebP actualizadas, sin retirar pruebas.
- `client/src/components/ExpansionSearch.test.tsx`: cambio de heading sin prometer «en minutos»; conserva sus 14 casos.
- `client/src/components/HomeConversion.test.tsx`: 11 casos de categorías reales, seis tarjetas, closed/unknown, stock disclosure, fotografía personalizada y aislamiento Algemesí/Xàtiva.
- `client/src/lib/customerPaymentMethods.test.ts`: tres regresiones añadidas; no se eliminan ni modifican los tests de seguridad existentes.
- `scripts/validate-customer-home-ui.py`: validación Playwright finita de build local con APIs interceptadas, tráfico externo bloqueado y cero llamadas a checkout/pagos.
- `docs/customer-home-asset-sources.md`: fuentes, licencia y limitaciones de fotografía.
- `docs/customer-home-previews/`: capturas WebP de desktop, móvil, consulta CP y HTML sin JS.
- `docs/customer-conversion-home.md`: este informe.

## Fotografías y limitaciones

Se revisaron primero las fotos reales de catálogo Kazoku. Son extracciones elípticas de una carta PDF de 256 px, no adecuadas para hero o tarjetas de 900 px; se conservan en el catálogo y no se amplían. El hero usa `burger-source.jpg` facilitado por el padre y optimizado a **1600 × 1067, 164.454 bytes**. Las tarjetas están a ancho **900 px** preservando proporción. No se generan imágenes con IA ni se dibujan platos/carteles.

La foto de sushi facilitada inicialmente lleva watermark Unsplash+ y **no se usa ni se elimina su marca de agua**. Se sustituyó por la foto gratuita de Ömer Taha Çetin, https://unsplash.com/photos/a-close-up-of-a-sushi-roll-on-a-table-quOZwIpGm58, tras revisar su página y https://unsplash.com/license. Su WebP final pesa **37.034 bytes**. Los activos stock/editoriales siempre llevan leyenda **«Foto ilustrativa»**; nunca se adjudica el hero a un plato de restaurante concreto. Las portadas personalizadas reales del catálogo tienen prioridad.

Los antiguos activos locales editorial/kebab/pollo/pizza/asiática no documentan autor ni prueban correspondencia exacta con platos del comercio; se reutilizan conforme al encargo, con disclosure ilustrativo. Las URL originales de las fotografías de burger/tacos facilitadas por el padre no venían en el encargo y no se inventan. La documentación separa estas limitaciones de las fuentes verificadas. El build sirve WebP usados, no originales `*-source.jpg`.

## Validación final

| Comando / comprobación | Resultado |
|---|---|
| `pnpm check` | Correcto, salida 0 |
| `pnpm test` | **102 archivos, 1.021 tests aprobados, 0 fallos** |
| `pnpm build` | Correcto, salida 0, HTML nuevo conservado |
| `pnpm test:seo-static` | Correcto, salida 0; genera y comprueba portada e informativa |
| `pnpm test:seo-node-esm` | Correcto, salida 0; import Node, 405/404, GET fixture y sitemap |
| UI local de producción | 1440/390/320 px, categorías reales y consulta CP; sin desbordamiento |
| HTML sin JavaScript | Nueva Home con seis tarjetas; `/como-funciona` con texto antiguo y canonical propio |
| Seguridad de validación UI | 16 llamadas API interceptadas; cero pedidos/pagos/datos reales |
| `git diff --check` | Sin errores de whitespace |

Logs solicitados en `/home/ubuntu/piki-build/validation/customer-home*.log`: `customer-home-check.log`, `customer-home-tests.log`, `customer-home-build.log`, `customer-home-seo-static.log`, `customer-home-seo-node-esm.log` y `customer-home-ui.log`. Los logs iniciales se conservan para trazabilidad del fallo corregido y la instalación de dependencias exactas con `pnpm install --frozen-lockfile`.

El build emite warnings no bloqueantes existentes de chunks grandes (>500 kB) y anotaciones `PURE` en dependencias. No se añadieron nuevas dependencias ni se cambió el lockfile. El snapshot de catálogo usado en las capturas es **fixture exclusivamente offline**, no afirma horarios/tarifas actuales de restaurantes reales ni cambia datos del servidor. La disponibilidad efectiva, el envío, la promoción aplicable y el pago se validan siempre con el catálogo y la cotización de producción al usar la web real.
