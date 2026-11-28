# TODO — PIKI Customer Cero Fricción

## Auditoría PDF — ejecución secuencial (28-11-2026)
- [ ] Punto 1: eliminar el pop-up de Navidad y las capas de bienvenida de la Home, incluido «Activar sonido PIKI»; mover el selector de idiomas al pie de página y dejar un banner de cookies fino que no tape la navegación. En los primeros 3 segundos, la pantalla del móvil debe mostrar comida y restaurantes. No pasar al punto 2 hasta comprobar y verificar este resultado en producción; la prueba física 4G/5G se distinguirá de la comprobación en navegador.
  - Home sin splash de 4 segundos ni aviso genérico, idioma en footer, hero fuera de la primera pantalla móvil, aviso de cookies compacto y cesta inferior solo con productos. El catálogo público se monta durante la consulta de versión; el checkout se bloquea durante esa consulta y ante una actualización obligatoria aunque se difiera para conservar la cesta. Comprobado hasta 14203f3: 828 pruebas, TypeScript, build y versión de Vercel; móviles emulados 375 × 812, 320 × 568 y 667 × 375 con foto real, sin desbordamiento horizontal y sin cookies solapadas con Mapa/Acceder. Rechazar cookies cierra el aviso y libera su reserva de espacio. El menú del footer abre hacia arriba y permite desplazar idiomas adicionales; se limita también su ancho para corregir un borde de 3 px en 320 px. Pendiente: confirmar este último límite de ancho en producción y la primera carga fría en móvil real 4G/5G; el punto 2 no se ha iniciado.

## Portada y catálogo de cliente
- [x] Abrir el escaparate sin pedir dirección previa. Mostrar comercios reales publicados con foto, nombre, ETA cuando esté publicado y coste de envío publicado; permitir abrir su carta y añadir productos. Confirmar la dirección solo en checkout. Añadir arriba el botón «📍 Detectar mi ubicación» como acción opcional de exploración, sin tratar el GPS como dirección confirmada. La prueba geográfica confirma catálogo completo sin dirección/localidad.
- [x] Mantener la promoción activa `BIENVENIDA` y su botón de copiar en un toque. No crear ni anunciar `PIKI1`; no afirmar que el código está aplicado automáticamente a todos cuando el servidor decide elegibilidad.
- [x] Usar exactamente el titular «Tus restaurantes favoritos de Xàtiva y La Costera en tu puerta en 30 min».
- [ ] Mostrar 4–6 productos reales con imágenes publicadas y acción directa «Añadir». Utilizar «más pedidos» solo para los productos que tengan una señal auténtica de popularidad; no inventar ventas ni sustituir fotografías de comida por imágenes generadas. Bloque funcional conectado a productos disponibles con `image`, pero el catálogo público revisado contiene cero imágenes de producto; requiere que los comercios publiquen fotos de sus platos.
- [x] Eliminar de la Home los párrafos defensivos sobre comprobar cobertura, horarios de cierre y solicitudes de Partners/Riders. Mantener los enlaces profesionales únicamente en el footer, sin retirar datos operativos necesarios para reserva o checkout.

## App móvil nativa Customer
- [x] Rediseñar la experiencia móvil nativa de PIKI Customer con patrones funcionales de descubrimiento, búsqueda, categorías, cesta y seguimiento inspirados en la investigación pública de Glovo, usando identidad y activos propios de PIKI y sin copiar su interfaz.
- [x] Mantener intacta la composición visual de escritorio. Mantener los flujos existentes de autenticación, cesta, cotización, pago, cuenta y seguimiento. Los estilos nativos están scoped al contenedor Capacitor y móvil.

## Producción y operación
- [ ] Ejecutar y documentar pruebas Customer, TypeScript y build; confirmar el proyecto Vercel que sirve `pikidelivery.com`; desplegar y verificar la URL productiva y la revisión nueva. SEO estático pasó; suite Customer: 75 archivos y 763 pruebas; TypeScript y build pasan. Pendiente de push/deploy y verificación posterior del nuevo SHA.
- [ ] Informar el estado de reset de Upload Key de Rider y explicar el procedimiento restante sin subir un AAB mientras la clave no esté activa y las credenciales no estén disponibles por canal seguro.
- [ ] Explicar los pasos que faltan para probar locución Partner y comportamiento de los APK en una PDA/dispositivo físico; no declarar prueba física completada sin dispositivo.
- [ ] Entregar el resumen completo del informe operativo previo `piki-deployment-observation-2026-11-23.txt`.
