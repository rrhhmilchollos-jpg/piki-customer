# Resolución de merge Customer: pedidos y seguridad de efectivo

Fecha: 2026-11-20. Repositorio: `/home/ubuntu/work-piki-customer`. HEAD conservado: `90fd61c`. Se resolvió el único conflicto de `AccountHub.tsx` entre upstream y el stash local; solamente ese archivo se añadió al índice para retirar el estado `UU`. No quedan archivos unmerged. Sin commit, push ni cambios de remote.

## Resolución

`OrderRecord` combina `CustomerOrderPayment` con los campos upstream: `operationalStatus`, `items`, `timeline` y el resto de metadatos. Se mantienen `OrdersPanel` clicable con `onOpen`, navegación a la ficha, `OrderDetailPanel`, consulta y polling, artículos/opciones, desglose económico, dirección y timeline upstream.

Lista y ficha usan `customerOrderPayment` y `customerOrderTrackingMessage`. «Total abonado» y la primera marca «Abonado» solo aparecen con `paymentState === "paid"`; una autorización no se presenta como importe cobrado. Pagos Stripe pendientes, efectivo no aprobado o campos ausentes no habilitan etapas operativas confirmadas, incluso con un timeline recibido marcado como completo. Efectivo aprobado con ID persistido y `pending_cash_collection` sí puede avanzar operacionalmente, sin confirmar cobro ni tarjeta. Un resultado de detalle nulo, fallido o con ID diferente no expone la ficha ni su callback.

El callback de la ficha emite ID, metadatos upstream y exclusivamente los campos de pago canónicos; ya no inventa ninguna etapa `confirmed`. Home solicita el lookup autenticado owner-scoped y determina el seguimiento desde su respuesta, no desde las pistas del evento.

La revisión adicional de disponibilidad quedó corregida: si se retira efectivo, `selectCustomerPaymentMethod` devuelve `null`, sin caer automáticamente en Stripe/Bizum. Home también bloquea sincrónicamente cotización/continuación si la política sin tarjeta se revoca, conserva la selección/cesta y exige una nueva elección explícita. El efecto no cambia cash automáticamente a otro método. Las rutas no-cash conservan su selección previa.

No se editaron API, Partner, Rider ni otras funciones remotas. Los cambios de `server/catalog.ts` y `server/publicCatalogAdapter.ts` ya estaban en el índice al comenzar; no fueron modificados durante esta resolución.

## Regresiones añadidas

- `client/src/lib/accountHubOrderDetail.safety.test.ts`: 20 casos que ejecutan las funciones reales extraídas por AST, con render estático SSR y mocks offline. Incluyen cash pendiente aprobado, Stripe pendiente, pago desconocido, autorización vs cobro, timeline recibido, ficha clicable, ID incorrecto/error y callback/owner lookup.
- `client/src/lib/customerCashAvailability.wiring.test.ts`: 6 casos sobre el cálculo/efecto real de Home al retirar efectivo o exigir tarjeta.
- `client/src/lib/customerPaymentMethods.test.ts`: 3 casos adicionales de disponibilidad retirada sin fallback online.

Contrato backend contemplado: el DTO público list/get para efectivo pendiente aprobado comunica `paymentState: "pending_cash_collection"`, `paymentMethod: "cash"`, `cashWithoutCardApproved: true` e ID. La persistencia interna Mongo puede seguir en `pending`; el frontend no la reinterpreta ni infiere aprobación. Una regresión verifica que `pending` bruto, incluso con el flag, continúa sin verificar. El ajuste backend se trabaja aparte y no se validó contra un servicio real.

## Validación final

Todas las ejecuciones fueron finitas y offline, con el preload existente `scripts/customer-offline-guard.cjs`; Vitest usó `vitest.customer-safety.config.mjs`, `envDir: false` y `scripts/customer-offline-setup.ts`. Sin arranque de servidor, base de datos, red ni lectura de `.env`.

```bash
export NODE_OPTIONS="--require=/home/ubuntu/work-piki-customer/scripts/customer-offline-guard.cjs"
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vitest/vitest.mjs run --config vitest.customer-safety.config.mjs \
  client/src/lib/accountHubOrderDetail.safety.test.ts \
  client/src/lib/customerCashAvailability.wiring.test.ts \
  client/src/lib/customerOrderTracking.test.ts \
  client/src/lib/customerOrderTracking.wiring.test.ts \
  client/src/lib/customerPaymentMethods.test.ts \
  client/src/lib/customerQuote.integration.test.ts \
  client/src/lib/checkoutSafety.test.ts \
  client/src/lib/checkoutSafety.wiring.test.ts
node node_modules/vitest/vitest.mjs run --config vitest.customer-safety.config.mjs
git diff --check
git diff --cached --check
```

Resultado: check OK (exit 0); focal 8 archivos / 175 tests OK; configuración completa 58 archivos / 613 tests OK; verificaciones de whitespace OK. Las pruebas son AST/SSR/unitarias con mocks, no DOM/E2E ni comprobación de despliegue real.

Logs: `/home/ubuntu/customer-merge-validation/check.log`, `/home/ubuntu/customer-merge-validation/focal-tests.log` y `/home/ubuntu/customer-merge-validation/customer-safety-all.log`.
