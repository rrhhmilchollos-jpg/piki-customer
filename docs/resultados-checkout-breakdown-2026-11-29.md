# Resultados de CheckoutBreakdown — 29/11/2026

## Resumen y alcance

Se revisaron `/home/ubuntu/work/checkout-breakdown-qa/verify-checkout.tsx` y `results.json`, junto con el componente real `/home/ubuntu/work/piki-customer/client/src/components/CheckoutBreakdown.tsx`.

La evidencia guardada contiene **6 escenarios aprobados** de render offline del componente real con CSS del build, pero con **importes simulados**. No son seis pedidos reales, cotizaciones obtenidas de la API, pagos o pruebas E2E. Los fixtures construyen las expectativas en memoria, con un token de muestra; eso no demuestra autorización de pago ni elegibilidad de ninguna promoción.

`results.json` registra además seis tarjetas en **320, 375 y 1280 px**, sin overflow de página, sin overflow de tarjeta y sin filas de importes solapadas. Es evidencia previa guardada, no una inspección de navegador repetida en esta revisión.

Según la validación previa comunicada por coordinación, **95 tests existentes de dos suites fueron aprobados**. Se conserva ese antecedente sin presentarlo como una ejecución nueva ni como prueba de producción. Las suites de contrato local leídas usan mocks/AST y render estático, no montaje DOM ni E2E. No se ha modificado backend/frontend ni se ha creado un pedido, efectuado pago o hecho commit.

## 1. Importes exactos de los seis fixtures

Todas las cifras están en euros; internamente se proporcionan en céntimos. La aritmética se comprobó con Python, sin llamadas externas. Para los cinco fixtures que contienen `totalCents` se verificó:

```text
totalCents = subtotalCents + deliveryFeeCents + serviceFeeCents
             - promoDiscountCents - creditAppliedCents
```

**Los importes de las filas 4–6 no deben interpretarse como totales confirmados.** Se distingue a continuación el contenido del fixture de lo que realmente presenta la interfaz.

| # / escenario | Productos (subtotal) | Envío en fixture | Tasa en fixture | Descuento en fixture | Crédito en fixture | Total en fixture | Importe principal mostrado |
|---|---:|---:|---:|---:|---:|---:|---|
| **1. Envío a 0 € confirmado** (`gratis`) | 20,00 € | 0,00 € | 0,00 € | 0,00 € | 0,00 € | 20,00 € | **Total del pedido: 20,00 €** |
| **2. Envío y tasa confirmados** (`tarifa`) | 20,00 € | 2,50 € | 0,50 € | 0,00 € | 0,00 € | 23,00 € | **Total del pedido: 23,00 €** |
| **3. Descuento confirmado, muestra** (`descuento`) | 20,00 € | 0,00 € | 0,00 € | −5,00 € | −1,00 € | 14,00 € | **Total del pedido: 14,00 €** |
| **4. Importe pendiente** (`pendiente`) | 20,00 € de cesta | No disponible | No disponible | No disponible | No disponible | No disponible | **Productos de la cesta: 20,00 €**; total pendiente |
| **5. Mínimo no alcanzado** (`minimo`) | 6,00 € | 0,00 € | 0,00 € | 0,00 € | 0,00 € | 6,00 € **no confirmado** | **Productos de la cesta: 6,00 €**; no se presenta como total |
| **6. Descuento todavía sin confirmar** (`sin-confirmar`) | 20,00 € | 0,00 € | 0,00 € | −5,00 € **no mostrado** | 0,00 € | 15,00 € **no mostrado** | **Productos de la cesta: 20,00 €**; total pendiente |

En las filas con descuento/crédito, el signo «−» refleja cómo restan al bruto. Los campos `promoDiscountCents` y `creditAppliedCents` del fixture son números positivos, no negativos. «No disponible» significa ausencia de cotización: **no equivale a 0 €**.

### Caso 1 — Envío a 0 € confirmado

`ready: true`; cotización de muestra validada con `validCanonicalQuote`. Presenta productos **20,00 €**, envío **0,00 €**, mínimo de productos **8,00 €** y tasa **0,00 €**. El total principal es **20,00 €**. No hay filas de descuento ni crédito porque sus valores son 0.

Textos comprobados: «Total del pedido», «Envío a tu dirección», «Importe verificado antes de pagar» y «tasa de servicio 0 €». No aparecen «Descuento promocional», «Crédito aplicado» ni «BIENVENIDA». La prueba acredita cómo se muestra un envío 0 suministrado al componente, **no el motivo promocional por el que una API lo concedería**.

### Caso 2 — Envío y tasa confirmados

`ready: true`; productos **20,00 €**, envío **2,50 €**, tasa **0,50 €**, descuento **0,00 €**, crédito **0,00 €**, total **23,00 €**. Muestra mínimo **8,00 €** como dato de cotización de muestra.

Se comprueban «23,00», «2,50» y «Tasa de servicio: 0,50». No aparece «tasa de servicio 0 €» ni descuento promocional. El componente conserva la frase de importe verificado, pero no la variante que afirma tasa cero.

### Caso 3 — Descuento confirmado, muestra

`ready: true`; productos **20,00 €**, envío **0,00 €**, tasa **0,00 €**, descuento promocional **−5,00 €**, crédito **−1,00 €**, total **14,00 €**. Presenta ambas deducciones por separado y mínimo **8,00 €**.

Se comprueban «Descuento promocional: −5,00» y «Crédito aplicado por PIKI: −1,00». Se excluyen «BIENVENIDA» y «aplicados en tu primer pedido». Es un **descuento genérico confirmado dentro del fixture**, no evidencia de que el resolver de bienvenida conceda 5 € con envío 0 ni de acumulación con la campaña semanal.

### Caso 4 — Importe pendiente

`quote: undefined`, `ready: false`; sólo se suministran **20,00 € de productos de cesta**. No existe información de envío, tasa, descuento, crédito o total.

La cabecera es «Productos de la cesta: 20,00 €» y el mensaje «Te confirmamos el importe y la disponibilidad antes de pagar». No aparecen total del pedido, importe verificado, descuento promocional ni fila de envío. Tampoco se infiere un mínimo a partir de la ausencia de cotización.

### Caso 5 — Mínimo no alcanzado

`ready: false`, `minimumOrderMet: false`; subtotal **6,00 €** y mínimo de muestra **8,00 €**. El fixture contiene envío, tasa, descuento y crédito a 0 y `totalCents: 600`, pero **no autoriza checkout ni presenta esos 6,00 € como total confirmado**.

Como existe objeto de cotización con campos de envío/mínimo, el componente sí muestra filas de productos **6,00 €**, envío **0,00 €** y mínimo **8,00 €**, además de «Añade 2 € de productos para alcanzar el pedido mínimo». No muestra «Total del pedido» ni «Importe verificado». Las filas de tasa, descuento y crédito se ocultan con `ready: false`.

### Caso 6 — Descuento todavía sin confirmar

`ready: false`; el fixture contiene subtotal **20,00 €**, envío **0,00 €**, tasa **0,00 €**, descuento **500 céntimos**, crédito 0 y total **1500 céntimos**, con mínimo de muestra **8,00 €** alcanzado.

La cabecera muestra únicamente **«Productos de la cesta: 20,00 €»**. El desglose básico puede mostrar productos **20,00 €**, envío **0,00 €** y mínimo **8,00 €**, porque hay objeto de cotización; **no muestra el descuento de 5,00 €, el total neto de 15,00 €, el crédito ni la tasa**. No aparece importe verificado. El mensaje sigue siendo «Te confirmamos el importe y la disponibilidad antes de pagar».

La distinción importa: la interfaz puede enseñar filas básicas recibidas con `ready: false`, pero no las declara un total pagadero ni confirma una promoción pendiente.

## 2. Qué se comprobó y qué no

El script comprueba cadenas presentes/ausentes en HTML generado mediante `renderToStaticMarkup`. En los tres casos `ready: true` también exige coherencia del fixture con `validCanonicalQuote`. Los seis casos incluyen `role="status"` y `aria-live="polite"`.

La revisión del componente explica las filas que el script no enumera expresamente: productos/envío/mínimo dependen de `hasQuote`; descuento/crédito/tasa y mensaje de importe verificado dependen de `ready`. No se ha convertido esa lectura en una supuesta aserción ejecutada adicional.

| Evidencia | Resultado | Límite |
|---|---|---|
| `results.json`, modo `offline-render` | 6 escenarios, todos `passed: true` | Fixtures; no API ni pagos reales. |
| Responsive guardado a 320 px | 6 tarjetas; `pageOverflow: false`; `cardOverflow: false`; `overlappingAmountRows: []` | Evidencia previa, no revisión visual nueva. |
| Responsive guardado a 375 px | 6 tarjetas; `pageOverflow: false`; `cardOverflow: false`; `overlappingAmountRows: []` | No prueba todos los dispositivos/navegadores. |
| Responsive guardado a 1280 px | 6 tarjetas; `pageOverflow: false`; `cardOverflow: false`; `overlappingAmountRows: []` | No certifica comportamiento interactivo E2E. |
| Antecedente de coordinación | 95 tests existentes de dos suites aprobados | No reejecutados aquí; no sumar como nuevas pruebas de backend. |
| Revisión backend adicional de esta tarea | 11 tests existentes aprobados, 0 fallidos | Resolver/funciones y mocks; no prueba completa de composición canónica. |
| Aritmética de los fixtures | Cinco totales almacenados coherentes; caso 4 sin total | La coherencia de números no valida disponibilidad, mínimo comercial o elegibilidad. |

El script de fixtures también escribe `results.json` y la vista previa. **No se reejecutó**, para no sobrescribir las comprobaciones responsive añadidas al JSON original. Tampoco se usó navegador ni se alteraron las evidencias guardadas.

## 3. El mínimo 8 €: fixture frente a regla real

`sample()` introduce `minimumOrderCents: 800` por defecto. El escenario 5 muestra su mensaje y su representación, pero **ese dato de muestra no valida la regla comercial de BIENVENIDA ni un bloqueo real de la API**. El script lo advierte en su vista previa.

Por separado, la lectura backend sí confirma **8 € reales**:

- `newCustomerPromo.ts:14–16`: mínimo de envío y descuento 800, beneficio adicional 500.
- `newCustomerPromo.test.ts:34–43`: constantes 800/800/500 y frontera de subtotal 799/800.
- `customerMinimumOrderPolicy.ts:1–2`: mínimo general 800.
- `coverage/xativaPolicy.ts:60–62` y `customerCompat.ts:554–555,593–594`: política compartida y rechazo por debajo del mínimo.
- `customerQuoteCheckout.integration.test.ts:170–207` y `customerGuestCheckout.integration.test.ts:147–150`: pruebas existentes leídas de rechazo 7,99 €/aceptación 8 € con efectos simulados; **no ejecutadas en esta revisión**.

**15 € no es el mínimo vigente**: sigue siendo sólo una propuesta comercial pendiente de decisión posterior al cierre semanal. El componente muestra lo que reciba como mínimo; no debe usarse para imponer una política distinta.

## 4. BIENVENIDA y campaña semanal: precaución para el copy

El componente puede representar correctamente un descuento de 5 € suministrado en una cotización lista. Eso **no demuestra que la ruta real conceda ese beneficio**:

1. `resolveLaunchPromo` devuelve sin promoción cuando la tarifa original de envío es 0 (`newCustomerPromo.ts:83`), aunque el calculador puro sí podría generar 5 €.
2. En `customerCompat.ts:504–506,558–561,595–598`, `applyFreeDeliveryOffer` se ejecuta después del resolver y devuelve descuento 0. Lo hace tanto con semana activa como con semana inactiva, por lo que se pierde la bienvenida entrante en la composición leída.
3. El claim usa `freshPromo` antes de ese resultado efectivo (`617–618`); hay riesgo de consumo sin descuento visible, pendiente de evaluación backend y sin verificación en producción.

Por ello, se mantiene **«Descuento promocional: −{importe API confirmado}»** en vez de afirmar «5 € de bienvenida aplicados» o atribuir el importe a una campaña. Si `ready` es falso, mostrar subtotal pendiente y no anunciar el neto promocional. Con envío a 0 o al acabar la semana tampoco se promete recuperación automática de los 5 €.

La campaña semanal termina el **4/12/2026 a las 20:00 de Madrid**. No se ha cambiado esa campaña ni la política de pagos. El [plan de comunicación post-campaña](plan-comunicacion-post-campana-2026-12-04.md) establece preparación previa al 5/12, revisión comercial posterior al cierre y publicación sólo después de aprobación y evidencia.

## 5. Comprobaciones realizadas en esta revisión

Se ejecutó únicamente este comando de tests existentes desde `/home/ubuntu/work/piki-api`:

```sh
node scripts/offline-validation.mjs test src/newCustomerPromo.test.ts src/dispatchDoubleOrderPolicy.test.ts
```

Resultado: **11 aprobados, 0 fallidos**. El ejecutor elimina configuración sensible heredada, bloquea red, base real y arranque de servicios; estas pruebas usan funciones y mocks, sin creación de pedidos o pagos. No se ejecutaron suites de integración de checkout, Stripe test, llamadas API ni `pnpm test` global.

La comprobación de importes se hizo con Python y céntimos enteros, verificando la fórmula para cada fixture con total. No se calculó el total ausente del caso 4 ni se presentó como confirmado ningún total de los casos 5/6.

### Archivos de evidencia conservados

- `/home/ubuntu/work/checkout-breakdown-qa/verify-checkout.tsx`: escenarios y aserciones originales.
- `/home/ubuntu/work/checkout-breakdown-qa/results.json`: resultados de render y responsive.
- `/home/ubuntu/work/checkout-breakdown-qa/checkout-preview.html`: vista previa offline existente.
- `/home/ubuntu/work/checkout-breakdown-qa/checkout-breakdown-verificado.webp`: captura existente, no inspeccionada de nuevo en esta tarea.

Las conclusiones se limitan a esos archivos locales y a la lectura de código/tests: no certifican un despliegue de producción ni dan por hecho que se haya aplicado ningún cambio.
