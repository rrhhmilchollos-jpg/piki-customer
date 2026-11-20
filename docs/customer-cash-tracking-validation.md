# Customer: efectivo sin tarjeta y seguimiento veraz

## Alcance

Cambios locales sobre `76512f63df47b68de3c8aa3ebe1c830a14fbb6ab`, versión mantenida en `0.2.23`. No se realizaron fetch de Git, commits, pushes, despliegues, pedidos reales, pruebas de navegador en producción ni emisión de autenticación. No se modificaron API central, Partner, Rider, comisiones, costes de entrega ni cálculos de cotización.

## Contrato canónico

La selección conserva efectivo cuando la bandera global está habilitada o el restaurante publica `cashPaymentsEnabled: true`. La disponibilidad de efectivo **sin tarjeta** requiere además `cashCardGuaranteeRequired === false` y un método cash publicado. La bandera global no elimina la garantía de otros comercios; el componente COD existente continúa inerte y el checkout bloquea ese flujo antes de crear pedidos.

El acuse de checkout debe contener `orderId` persistido no vacío, `paymentMethod: "cash"`, `paymentState: "pending_cash_collection"` y `cashWithoutCardApproved: true`. La cotización exacta y la sesión deben seguir vigentes. Solo entonces se limpia la cesta y se muestra un pedido registrado, aún pendiente de cobro. No se solicitan tarjetas ni se envían indicadores de aprobación desde el cliente.

El campo `cashWithoutCardApproved` debe estar presente también en `customer.orders.list` y `order.get` para mantener esta evidencia al consultar el pedido. Los campos omitidos son desconocidos: el cliente no reconstruye una aprobación desde el nombre del comercio, su política de catálogo o parámetros URL. Las respuestas Stripe pendientes, campos de pago ausentes y consultas fallidas/no encontradas no muestran un pedido pagado o confirmado. Un enlace QR o retorno de Stripe solicita verificación owner-scoped; no abre seguimiento antes de recibir el pedido correspondiente.

## Archivos principales

- `client/src/lib/customerPaymentMethods.ts`: propagación consistente de cash enabled y gate de garantía publicada.
- `client/src/lib/checkoutSafety.ts`: acuse cash estricto y verificación online conservada.
- `client/src/lib/customerOrderTracking.ts`: normalización explícita de método/estado/aprobación y separación de pago/operación.
- `client/src/pages/Home.tsx`: selector, checkout, cesta, QR, consultas y mensajes pendientes.
- `client/src/components/AccountHub.tsx`: estado de pago canónico en Mis pedidos, sin etapa confirmada inventada en eventos.
- `server/catalog.ts`, `server/publicCatalogAdapter.ts`: contrato público de garantía; omisión/malformación requiere tarjeta.

## Validación offline

Dependencias restauradas con `pnpm install --frozen-lockfile`; package y lockfile no cambiaron. pnpm informó scripts esbuild ignorados por la política existente, pero el consumidor real transformó TypeScript y los builds funcionaron sin alterar esa política.

- Baseline y final: `pnpm check` OK.
- `node scripts/check-customer-cod-syntax.mjs` OK.
- Suite `vitest.customer-safety.config.mjs` con guard de red/.env/servidores: **56 archivos, 583 pruebas OK**.
- Revalidación final de helpers, callback real y efectos Home extraídos por AST con mocks offline: **6 archivos, 146 pruebas OK**.
- `pnpm test:seo-static` con guard absoluto de red: OK.
- Vite y esbuild del servidor: OK.
- `pnpm build` con guard y sin fixture: Vite OK; SEO se detiene correctamente al bloquear la petición al catálogo público. No se añadió fallback.
- `pnpm build` usando exclusivamente el fixture SEO existente `scripts/fixtures/seo-catalog.json`: OK, validación de build offline, **no artefacto para publicar**. Metadata de versión y archivos SEO generados fueron restaurados, y `dist` se retiró para evitar distribución accidental de fixtures.
- `git diff --check`: OK.

Advertencias build no bloqueantes: anotaciones de comentarios Zod y chunks superiores a 500 kB.

## Coordinación pendiente de API

La revisión de solo lectura de `customerCompat.ts` a las 21:07 mostró que el checkout ya devuelve `cashWithoutCardApproved`, pero el listado todavía no seleccionaba/publicaba ese campo. El agente de API debe confirmar el campo en listado y get antes de desplegar conjuntamente. Si falta, la UI falla de forma cerrada mostrando garantía/pago pendiente, no una aprobación reconstruida.
