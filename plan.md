# Plan: PIKI Customer Cero Fricción

## Alcance y diseño

La web de escritorio conserva su composición y estilo actuales; la experiencia móvil nativa de PIKI Customer recibe una interfaz de descubrimiento más directa y táctil. Se toman como referencia funcional los flujos públicos de descubrimiento, coste y seguimiento de Glovo, sin copiar marca, textos, pantallas ni activos. Se mantiene la identidad propia de PIKI: amarillo cálido, tinta oscura y coral, bordes generosos, DM Sans/Fraunces y fotografía real del catálogo.

- **Movimiento visual:** marketplace editorial de comida para móvil, con jerarquía de producto, tarjetas compactas y acciones persistentes.
- **Principios:** escaparate inmediato sin dirección obligatoria; coste y disponibilidad transparentes; accesibilidad táctil; checkout seguro con cotización real.
- **Color y tipografía:** conservar amarillo PIKI como señal de acción, verde oscuro para confianza y coral para acentos; usar las familias y jerarquías existentes.
- **Estructura:** botón opcional de ubicación, categorías desplazables, platos con imágenes publicadas cuando existan, comercios y menú, con navegación móvil inferior. Desktop conserva la estructura y distribución existentes.
- **Interacción:** el GPS solo se solicita al tocar «Detectar mi ubicación» y sirve para explorar; no establece una dirección de entrega confirmada. El checkout pide dirección verificada, nombre y móvil en el paso final junto al pago; no exige registro previo y conserva la cotización y validación del servidor.
- **Movimiento:** microtransiciones breves; respetar `prefers-reduced-motion`.
- **Voz de marca:** local, clara y cercana. No atribuir popularidad, cobertura, horarios, ETA, fotos o precios que el catálogo no publique.
- **Promoción:** mantener `BIENVENIDA` con su descuento de 5 €, elegibilidad y ventana vigentes, y ajustar su mínimo promocional a 8 €; no crear ni anunciar `PIKI1`. El banner de campaña no afirma que el código esté aplicado a todos, ya que el backend decide la elegibilidad.
- **Datos de imágenes:** el catálogo público guardado (23-11-2026) incluye fotos de los comercios, pero 0 platos con foto de producto publicada. El carrusel está preparado para usar solo pares plato-foto reales y disponibles; no se mostrarán imágenes de restaurante como si fueran platos ni imágenes inventadas.

## Implementación y estructura

El repositorio es React/TypeScript/Vite con Capacitor. `client/src/pages/Home.tsx` contiene la portada, catálogo, cesta, checkout y seguimiento; `client/src/index.css` controla estilos globales y móviles; `client/src/lib` contiene reglas y pruebas de catálogo/promoción; `shared/catalogGeography.ts` define filtros compartidos del catálogo. La API pública `trpc.catalog.list` alimenta el escaparate. Las tarjetas muestran imágenes reales de comercio, tarifa publicada y ETA solo si la API la publica.

La dirección arranca vacía. Sin localidad seleccionada, se listan todos los comercios publicados. La detección GPS usa reverse-geocoding para seleccionar localidad de exploración, pero no escribe dirección, punto de entrega ni datos guardados. El pedido mínimo general es 8 €. La promoción `BIENVENIDA` conserva 5 € de descuento y sus reglas de elegibilidad/ventana, con umbral actualizado a 8 €. En checkout invitado se solicitan nombre, móvil y dirección confirmada junto con el método de pago; la cotización, cobertura y política de pago siguen validadas por la API.

La navegación inferior nativa enlaza a inicio, búsqueda, cesta y cuenta/perfil, reutilizando la lógica existente de cuenta, pedidos y seguimiento. Los accesos a PIKI Plus/Club se ocultan hasta que exista al menos un pedido. La CTA principal es «Pedir ahora». Los estilos nativos se limitan al contenedor Capacitor y a móvil para no alterar la composición de escritorio.

## Entrega

Ejecutar `pnpm check`, la suite de pruebas Customer, `pnpm test:seo-static` y `pnpm build`. Confirmar la URL de producción solo después de identificar el proyecto Vercel/dominio y comprobar que el deployment nuevo sirve la revisión prevista. No crear pedidos ni pagos reales. Dejar documentado el estado del reset Upload Key Rider y los pasos de pruebas físicas Partner/Rider como elementos operativos independientes. No firmar ni subir AAB Rider mientras la nueva clave no esté activa y las credenciales seguras no estén disponibles.
