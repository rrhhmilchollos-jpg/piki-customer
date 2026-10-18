# Manduca — seguimiento de producto

## Entregado en esta iteración

- [x] Checkout de Stripe en sandbox con importes calculados en servidor.
- [x] Endpoint de webhook firmado (`/api/stripe/webhook`) e idempotencia de eventos.
- [x] Persistencia de estados de pago, sesiones Stripe, perfiles de rider y auditoría mínima.
- [x] App instalable independiente Manduca Riders en la ruta `/riders`.
- [x] Flujo operativo conectado: pedido pagado → partner marca listo → rider acepta → recogida → entrega.
- [x] Interfaz de Riders con disponibilidad, ofertas, pedidos activos, mapa y refresco de datos.
- [x] Build de producción, chequeo TypeScript y seis pruebas unitarias correctas.
- [x] Apertura de Stripe Checkout validada en sandbox, sin capturar ningún pago real.
- [x] Actualización pública de catálogo: el cliente abre el SSE same-origin `/api/v1/catalog/events` también sin sesión, sanea exclusivamente `ready` y `catalog.updated`, e invalida solo consultas `catalog.*` afectadas. El detalle y configurador abiertos se reasignan al menú recién recibido o se cierran si el comercio deja de ser pedible.
- [x] Recuperación de catálogo: `ready` al conectar/reconectar, foco/visibilidad y fallback visible de 20 s revalidan catálogo; eventos de borrado/ocultación sin identificador invalidan todo el espacio `catalog.*`.
- [x] Vercel: rewrite explícito same-origin para el SSE de catálogo y cabeceras `no-store`; el service worker ya excluye por completo `/api/`, por lo que no cachea el stream ni las respuestas de catálogo.

## Contrato API para catálogo en tiempo real

El frontend espera un endpoint SSE **público** `GET /api/v1/catalog/events` que no requiere ni interpreta autenticación y que no expone datos de usuario, pedido, pago o partner. Cada `data:` debe ser JSON:

```json
{ "type": "catalog.updated", "payload": { "restaurantId": "opcional", "slug": "opcional", "reason": "menu.changed" } }
```

Al abrir o reconectar debe emitir también `{ "type": "ready", "payload": {} }`; no hace falta replay persistente porque ese evento fuerza una revalidación. Para altas/bajas/ocultaciones donde no sea posible identificar el comercio, se permite `restaurantId` y `slug` ausentes para invalidar todo el catálogo. La REST pública de catálogo debe responder datos actuales (`Cache-Control: no-store`) para que la revalidación no reciba un TTL anterior.

**Causa diagnosticada (cliente):** `catalog.list` se obtenía por tRPC/React Query sin un stream público ni polling; el único SSE era el de pedidos, autenticado, y no comunicaba cambios de menú a visitantes. La pantalla de detalle retenía además una copia del restaurante abierta antes de la revalidación. El SW no era la causa: ya evita cachear `/api/`.

## Prerrequisitos externos de la salida live

| Área | Acción del titular de Manduca | Estado |
|---|---|---|
| Stripe live | Completar KYC, entidad legal, NIF/VAT, cuenta bancaria y cambio a claves live. | Requiere acceso de propietario. |
| Webhook live | Registrar `https://<dominio-produccion>/api/stripe/webhook` en Stripe Workbench y proporcionar el secreto live `whsec_...`. | Requiere acceso de propietario. |
| Bizum | Solicitar y habilitar la capacidad Bizum en Stripe tras completar requisitos españoles. | Requiere verificación de Stripe. |
| Facturación | Elegir proveedor/asesoría para facturación certificada y encaje Veri*Factu antes de emitir facturas automáticas. | Decisión fiscal y contractual. |
| Tiempo real | Elegir hosting persistente para WebSockets/SSE o mantener la actualización periódica actual. | Requiere decisión de coste. |
| Seguridad rider | Aportar política operativa para identidad, documentación, PIN/QR de entrega, SOS y zonas. | Decisión de negocio. |

## Limitación de publicación

El checkpoint `8bcbcd58` contiene la versión validada. El dominio público disponible conserva una publicación anterior porque en esta sesión no hay una herramienta de publicación WebDev expuesta; hay que publicar este checkpoint desde la interfaz WebDev del proyecto o habilitar el mecanismo de publicación correspondiente.
