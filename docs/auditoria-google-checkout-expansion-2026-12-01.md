# Auditoría PIKI Customer: Google Maps, checkout y expansión local

**Fecha:** 1 de diciembre de 2026
**Estado:** cambios locales sin commit ni despliegue. No se han creado pedidos ni se ha efectuado ningún pago real.

## Hallazgos confirmados

PIKI Customer ya usa Google Maps JavaScript API en los mapas de tracking, restaurantes y ajuste del pin. El cargador del navegador usa `VITE_GOOGLE_MAPS_API_KEY`, carga Places y Geocoding de forma diferida y evita registrar claves, direcciones o coordenadas en los errores. El build de producción termina correctamente.

El backend local no implementa directamente `/api/v1/locations/search` ni `/api/v1/locations/reverse`. Esas rutas se reenvían mediante `pikiApiProxy` a la API central configurada en despliegue. Por ello, la comprobación definitiva de que la API central no delega en un proveedor geográfico alternativo debe hacerse en el repositorio/servicio `piki-api`, no solo en `piki-customer`.

Se ha endurecido el contrato local de `customer.deliveryAddress.save`: ahora solo acepta `google_places` o `google_geocoding`. También se ha retirado de la interfaz el fallback de búsqueda alternativa y el flujo antiguo ya no guarda coordenadas con origen no Google. El tipo histórico `non_google` se conserva únicamente para compatibilidad y limpieza/migración de datos antiguos; no es una opción aceptada por el endpoint.

El cliente tiene exploración pública del catálogo y el registro no se exige para navegar. El checkout invitado permite pago online, mientras que el efectivo exige cuenta y condiciones adicionales. El pedido y el pago se someten a cotización/validación server-side, y la URL de retorno no se trata como prueba suficiente de pago.

## Google Maps: configuración que debe verificarse en Google Cloud

Google recomienda aplicar simultáneamente una restricción de aplicación y una o más restricciones de API. Para la aplicación web, la clave debe aceptar solo los referrers HTTPS reales de producción, como `https://pikidelivery.com/*`, `https://www.pikidelivery.com/*` y `https://app.pikidelivery.com/*` si ese subdominio sirve la aplicación. Los previews deben añadirse solo si se usan para probar Maps y deben eliminarse o sustituirse por una clave de staging cuando ya no sean necesarios. Google también recomienda separar claves por aplicación para limitar el impacto de una filtración.

Para la clave web de PIKI, la lista mínima que hay que validar es:

- Maps JavaScript API.
- Places API/Places Library usada por el autocomplete.
- Geocoding API.

La aplicación móvil/rider no debe reutilizar sin más la clave web. Android debe usar una clave restringida por nombre de paquete y certificado SHA-1; iOS, una clave restringida por bundle identifier. Si existe un backend que llama a servicios REST de Google, debe tener una clave separada con restricción por IP/CIDR y solo las APIs REST necesarias. Nunca deben introducirse claves secretas en `VITE_*` ni en el chat; una clave web restringida no es una clave secreta, pero sí debe limitarse por referrer y API.

La documentación oficial indica que el Geocoder JavaScript requiere activar Geocoding API en el mismo proyecto que Maps JavaScript API y que tanto geocoding como reverse geocoding son asíncronos. La geolocalización GPS requiere además permiso explícito del navegador o del sistema operativo; Google Geocoder convierte el punto autorizado a una dirección, pero no sustituye el consentimiento ni la política de retención.

## Seguimiento de cliente y rider

El rider ya usa `navigator.geolocation.watchPosition`, limita el envío a un intervalo mínimo de 20 segundos y aplica una ventana de frescura de 90 segundos. El cliente puede consultar la posición reciente del rider mediante `CustomerLiveTracking`.

No recomiendo activar un `watchPosition` continuo del cliente durante toda la navegación. El diseño correcto es solicitar GPS solo durante una acción explícita de dirección, mientras el cliente revisa el punto, o durante un pedido activo cuando exista una razón operativa concreta y consentimiento separado. Para el tracking operativo deben definirse en la API central: autorización por pedido y estado, precisión mínima/máxima, rate limit, timestamp del dispositivo, caducidad, borrado automático, acceso de soporte y exclusión de logs. La posición del cliente no debe compartirse con el rider salvo que sea imprescindible para la entrega y con una ventana temporal limitada.

## Checkout, Apple Pay, Google Pay y Bizum

La integración local crea una sesión Stripe Checkout alojada y actualmente fija `payment_method_types` a `card`, `bizum` o ambos. Esto permite tarjeta y Bizum según la configuración de Stripe, pero no es una integración explícita de botones Apple Pay/Google Pay en la pantalla propia de PIKI.

Stripe indica que en Checkout alojado Apple Pay puede funcionar sin configuración adicional de Elements; Google Pay en Checkout tampoco requiere código adicional, pero depende de que el método esté habilitado, de HTTPS y de la disponibilidad del navegador/dispositivo. Para Elements o Checkout embebido hay que registrar cada dominio que muestre el botón, incluyendo subdominios, tanto en test/sandbox como en live.

Para el siguiente ciclo recomiendo mantener Checkout Sessions, activar métodos dinámicos en Stripe Dashboard y dejar de fijar `payment_method_types` salvo que exista un requisito comercial concreto. Stripe recomienda métodos dinámicos para que determine la elegibilidad por moneda, importe y ubicación. Hay que registrar y comprobar, como mínimo, `pikidelivery.com`, `www.pikidelivery.com` y `app.pikidelivery.com` si muestran el checkout; añadir dominios de preview solo temporalmente. El resultado debe verificarse con cuentas de prueba y dispositivos reales, sin crear pedidos de producción.

Bizum requiere importes en EUR y una sesión compatible. Stripe documenta un intervalo de 0,50 € a 5.000 €. El estado final debe venir de webhook/eventos server-side, no de `success_url`. La API central debe ser la autoridad única para `payment_intent.succeeded`, fallos, expiración y reembolsos antes de marcar un pedido como pagado o enviarlo a operación.

## Despliegue y configuración externa

En la cuenta Vercel consultada no aparece ningún proyecto vinculado al repositorio `rrhhmilchollos-jpg/piki-customer`, por lo que no se han leído ni modificado variables de Vercel.

En Render sí aparecen los servicios relevantes del workspace consultado:

- `piki-customer`: servicio web Node, rama `main`, Frankfurt, despliegue automático por commit.
- `piki-api`: API central Docker, rama `main`, Frankfurt, con endpoint de readiness `/ready`.
- `piki-riders`: sitio estático separado para riders.

No se han solicitado valores descifrados de variables ni se han mostrado secretos. Queda pendiente una revisión autorizada de las variables no sensibles por nombre y de los dominios efectivos en Render/API central, especialmente `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_PLACES_ENABLED`, `PIKI_API_URL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` y las URLs públicas. La clave Stripe secreta y la clave Google no deben pegarse en el chat.

## Expansión comercial

No debe publicarse un supermercado, Kiwoko, Decathlon, Leroy Merlin, parafarmacia o bazar como partner activo hasta tener disponibilidad, cobertura, catálogo, precios, horarios y acuerdo comercial confirmados. El modelo recomendado es separar tres estados:

1. **Directorio local:** ficha pública con dirección, categoría y estado “solicitar incorporación”, sin prometer compra.
2. **Partner en preparación:** comercio verificado, catálogo pendiente o cobertura limitada.
3. **Partner activo:** catálogo y precios sincronizados, disponibilidad confirmada, método de pago publicado y SLA operativo.

Para Xàtiva, Canals y l’Alcúdia de Crespins, las categorías con mayor potencial para ampliar cesta son supermercados y alimentación urgente, mascotas, parafarmacia y cuidado personal, ferretería/bricolaje, hogar, papelería, floristerías, panaderías y pastelerías, bebidas y hielo, tiendas de conveniencia, ópticas y regalos. La prioridad debe basarse en margen, frecuencia, urgencia y facilidad de picking; no en copiar marcas de terceros sin acuerdo.

## Próximas acciones recomendadas

1. En `piki-api`, auditar y sustituir cualquier proveedor no Google usado por `/api/v1/locations/search` y `/api/v1/locations/reverse`; después añadir una prueba de bloqueo que falle si aparece un proveedor alternativo.
2. En Google Cloud, crear claves separadas para web, rider Android y rider iOS; aplicar restricciones de aplicación y API, configurar cuotas y alertas, y comprobar los dominios reales.
3. En Stripe, activar métodos dinámicos, registrar dominios de producción y staging, verificar Apple Pay/Google Pay/Bizum en sandbox y revisar webhooks idempotentes.
4. Implementar en la API central un contrato de tracking de ubicación con consentimiento, autorización por pedido, throttling, frescura, retención y auditoría de acceso.
5. Incorporar catálogo por partner y por municipio, empezando por comercios con acuerdo confirmado; no publicar nombres como activos solo por estar en una lista de expansión.
6. Repetir TypeScript, las 99 suites/992 pruebas y el build antes de cualquier commit, push o despliegue autorizado.

## Referencias

[1]: https://developers.google.com/maps/api-security-best-practices "Google Maps Platform API Security Best Practices"
[2]: https://developers.google.com/maps/documentation/javascript/geocoding "Google Maps JavaScript API Geocoding"
[3]: https://docs.stripe.com/payments/bizum/accept-a-payment.md?payment-ui=checkout "Stripe Bizum with Checkout"
[4]: https://docs.stripe.com/payments/payment-methods/pmd-registration "Stripe Register Domains for Payment Methods"
[5]: https://docs.stripe.com/elements/express-checkout-element "Stripe Express Checkout Element"
[6]: https://docs.stripe.com/google-pay?platform=web "Stripe Google Pay on the Web"
[7]: https://docs.stripe.com/apple-pay.md?platform=web "Stripe Apple Pay on the Web"
