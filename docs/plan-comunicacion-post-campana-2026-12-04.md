# Plan de comunicación post-campaña PIKI

**Actualizado:** 29 de noviembre de 2026. **Zona horaria de todo el calendario:** Europe/Madrid (UTC+01:00 en estas fechas). **Estado:** plan documental; no se ha publicado copy, cambiado código ni política, creado pedidos/pagos, hecho commit o programado ninguna automatización.

## 1. Decisión operativa y límites

El plan queda definido el **29/11**, con preparación y evidencias cerradas antes del **5/12**. La campaña semanal vigente se respeta íntegramente: empieza el **30/11/2026 a las 00:00** y termina el **4/12/2026 a las 20:00**, con fin exclusivo. A las 20:00 exactas ya está fuera de su ventana backend.

Hasta ese cierre no se cambian fechas, cobertura, elegibilidad, pagos, cálculo de promociones ni reglas de campaña. Este documento tampoco autoriza desplegar cambios. El vencimiento ya configurado no necesita que este plan programe una tarea.

La **decisión sobre la ambigüedad debe quedar registrada el 4/12 entre las 20:30 y las 23:00**, después del cierre y antes del día 5. Si no hay autorización y evidencia técnica suficiente, la decisión exacta es mantener mínimo vigente de 8 € y comunicación neutral, sin anunciar los 5 €. El 5/12 se revisan los datos y se ratifica la salida editorial; no se activa nada por defecto. Sólo se publica después de aprobación y evidencia, en una hora explícita. No hay una decisión el 6/12 que permita anunciar retroactivamente una oferta «desde el 5»; una reunión ese día sería contingencia, no lanzamiento comprometido.

**8 € es el mínimo real vigente**, tanto de productos para BIENVENIDA como del pedido en la política compartida leída. **15 € es sólo una propuesta comercial pendiente**, no una regla backend ni un cambio aprobado. Si se propusiera una política distinta, sólo podría aprobarse y aplicarse después del cierre del 4/12 a las 20:00, con autorización separada y validación técnica; nunca mediante copy frontend ni de forma retroactiva.

## 2. Reglas verificadas en el backend local

### BIENVENIDA: definición y límites del resolver

Fuente principal: `piki-api/src/newCustomerPromo.ts`, líneas 11–16, 37–105 y 107–125.

| Aspecto | Regla implementada |
|---|---|
| Código | `BIENVENIDA`. No es necesario escribirlo: código omitido o vacío permite aplicación automática. Si se escribe, se normaliza con trim y mayúsculas; otro código no vacío bloquea esta promoción. |
| Ventana de aplicación | Desde **22/11/2026 00:00**, inclusive, hasta **01/01/2027 00:00**, exclusive, hora de Madrid. No termina el 4/12 con la campaña semanal. |
| Cuenta | Debe existir `customerId` autenticado y `createdAt` válido dentro de esa misma ventana. Una cuenta anterior al 22/11 no entra, aunque aún no haya comprado. Una fecha ausente o inválida se rechaza. |
| Invitado | Sin cuenta, no recibe BIENVENIDA. Escribir el código o enviar un `customerId` en el input no sustituye la autenticación. El checkout invitado puede usar los métodos online admitidos, pero no obtiene por ello bienvenida o crédito de cuenta. |
| Primer pedido | No debe existir claim previo ni un pedido de esa cuenta que cumpla **a la vez** `status != cancelled` y `paymentState` fuera de `failed`/`expired`. Un pedido pendiente puede bloquear: no se comprueba únicamente «primer pedido completado» o «primer pago confirmado». |
| Mínimo de productos | **800 céntimos (8 €)** para la bonificación del envío y para los 500 céntimos adicionales. A 7,99 € no hay descuento. No se calcula sobre el total con gastos. |
| Envío previo | El resolver exige `deliveryFeeCents` entero seguro y **mayor que 0** (línea 83). Si ya es 0, devuelve descuento 0 y código nulo. |
| Forma de cálculo | Mantiene la tarifa original de reparto y expresa el beneficio como `promoDiscountCents`: para subtotal ≥ 8 €, tarifa de envío + 5 €, limitado al bruto. No convierte por sí mismo el campo de envío a 0. |
| Servicio y crédito | No bonifica explícitamente la tasa de servicio. La cotización suma productos + envío + tasa, resta descuento promocional y después crédito válido; éste sólo se aplica con método `stripe` en el cálculo canónico leído. No confundir crédito con bienvenida. |
| Consumo | Cotizar no consume el beneficio. El claim se reserva al crear el pedido, con unicidad por cuenta; existe liberación para fallo al crear checkout. No implica que todo pedido cancelado libere automáticamente un claim ya existente. |

El cálculo puro acepta una tarifa de envío 0 y puede devolver 5 €; **el resolver no**, por su retorno anticipado. Es una discrepancia técnica observable con la promesa de «5 € adicionales» si el envío ya es gratis. No se ha corregido aquí. Además, el predicado de fechas verifica pertenencia a la ventana, no una comparación adicional `createdAt <= now`; el copy debe basarse en cuentas y datos server-side, no en fechas aportadas por el cliente.

La regla general de mínimo se confirma en `customerMinimumOrderPolicy.ts:1–2` (`800`) y `coverage/xativaPolicy.ts:60–62`; `customerCompat.ts:554–555,593–594` la impone antes de aceptar el pedido. No es una inferencia a partir del fixture visual.

### Campaña semanal: distinta de BIENVENIDA

Fuente: `piki-api/src/freeDeliveryOffer.ts`.

La oferta `ENVIO_GRATIS_SEMANA_PIKI_2026` usa la ventana **[30/11/2026 00:00, 04/12/2026 20:00)** y la cobertura resuelta por el servidor. El helper no exige cuenta, código escrito ni primer pedido: una dirección cubierta y un pedido válido pueden beneficiarse también como invitado. El mínimo general de pedido sigue siendo 8 €; el helper de la campaña no introduce otro mínimo.

Los slugs admitidos son `algemesi`, `xativa`, `xativa-casco-urbano-fase-1`, `la-llosa-de-ranes`, `canals`, `la-granja-de-la-costera`, `alcudia-de-crespins`, `el-genoves`, `novetle`, `llanera-de-ranes`, `rotgla-i-corbera`, `valles`, `annahuir`, `bixquert`, `aiacor` y `sorio`. **Estar en esa lista no habilita por sí solo el reparto**: la cobertura y el comercio también deben validarse. La política leída advierte que Sorió necesita límite o polígono aprobado; no anunciar toda una zona como operativa sólo por figurar en la promoción.

Cuando está activa, `applyFreeDeliveryOffer` devuelve `deliveryFeeCents: 0`, `promoDiscountCents: 0` y el código semanal. No convierte el envío en un descuento de 5 € ni bonifica automáticamente la tasa de servicio.

## 3. Interacción real: no prometer acumulación ni recuperación tras el cierre

Las tres fases canónicas leídas en `customerCompat.ts` siguen el mismo orden:

1. `order.quote`: resolver bienvenida → `applyFreeDeliveryOffer` → cotización (504–506).
2. Precheck de `order.create`/`order.checkout`: resolver → oferta semanal → cotización (558–561).
3. Relectura transaccional: resolver → oferta semanal → nueva cotización (595–598).

**El helper semanal no conserva el descuento entrante.** Su firma recibe tarifa, slug y fecha; el spread de un objeto promocional en la llamada no hace que el helper devuelva sus demás campos.

- **Durante la semana y en zona admitida:** pone envío a 0 y descuento promocional a 0. Se pierde del resultado efectivo cualquier bonificación combinada de BIENVENIDA calculada antes, incluidos los 5 €.
- **Fuera de la semana o de sus slugs:** devuelve la tarifa entrante, pero también descuento 0 y código nulo (línea 38). En esta ruta canónica se pierde igualmente BIENVENIDA. **No se puede afirmar que el 5/12 reaparezcan automáticamente los 5 € o el envío bonificado de bienvenida.**
- **Envío original ya a 0:** el resolver ni siquiera genera bienvenida por la condición de la línea 83. Es un problema distinto del sobrescrito posterior.
- **Retener 5 €** podría ser una decisión futura de coexistencia, pero **no es el comportamiento de esta composición**. Si en otra ruta se conserva un descuento, habría que evidenciarlo por separado; no está probado aquí. Con envío puesto a 0 no debe conservarse además el descuento combinado «envío original + 5 €», pues duplicaría la bonificación del envío.

Hay también un **riesgo de consumo sin beneficio efectivo**: `customerCompat.ts:617–618` condiciona y cuantifica el claim con `freshPromo.promoDiscountCents`, no con `effectiveFreshPromo.promoDiscountCents`. Una cuenta elegible con tarifa original positiva podría reservar bienvenida aunque la cotización y el pedido tengan descuento efectivo 0 tras el helper semanal. Es un hallazgo de lectura, **no un incidente confirmado en producción**, y bloquea la promesa comercial hasta que Backend lo evalúe. No se han leído o escrito claims reales ni se ha realizado reparación alguna.

### Ejemplo numérico de lectura, no tarifa comercial ni pedido real

Mismos datos de entrada: productos 15,00 €, tarifa original 3,99 €, tasa 0,99 €, crédito 0 €. Importes comprobados con Python.

| Ruta/estado | Productos | Envío | Tasa | Descuento promocional | Crédito | Total |
|---|---:|---:|---:|---:|---:|---:|
| Resolver de bienvenida aislado, cuenta elegible | 15,00 € | 3,99 € | 0,99 € | −8,99 € | 0,00 € | 10,99 € |
| `customerCompat`, semana activa y slug admitido | 15,00 € | 0,00 € | 0,99 € | 0,00 € | 0,00 € | 15,99 € |
| `customerCompat`, fuera de la semana | 15,00 € | 3,99 € | 0,99 € | 0,00 € | 0,00 € | 19,98 € |
| Hipótesis futura: envío semanal gratis + sólo 5 € retenidos; **NO aplicada** | 15,00 € | 0,00 € | 0,99 € | −5,00 € | 0,00 € | 10,99 € |

## 4. Cronograma manual concreto

Las horas y responsables son **propuestas de coordinación**, no convocatorias confirmadas ni automatizaciones programadas. Producto responde de la decisión y del alcance; Backend valida reglas/evidencias; Marketing mantiene la coherencia de piezas y canales.

| Fecha y hora (Madrid) | Acción propuesta y entrega | Responsable sugerido | Condición de salida |
|---|---|---|---|
| **29/11, 16:00–18:00** | Compartir este plan y el informe de checkout; registrar incidencias de envío 0, pérdida de descuento y claim desalineado. Congelar cualquier propuesta de 15 € como pendiente. | Producto + Backend | Aceptar una única ficha de reglas vigentes y distinguir definición de bienvenida de comportamiento canónico. |
| **30/11, 09:00–10:00** | Revisar evidencias locales del inicio ya configurado, cobertura y piezas semanales existentes. No cambiar ventana o pagos. | Backend + Marketing | Cada pieza debe respetar el fin 4/12 a las 20:00; ninguna promesa nueva de acumulación. |
| **01/12, 10:00–12:00** | Preparar matriz offline de límites, cuenta/invitado, envío 0/positivo y composición activa/inactiva; identificar qué tests faltan. Sólo propuesta, sin modificar tests en esta tarea. | Backend | Separar pruebas existentes aprobadas de huecos pendientes; no usar base real ni llamadas a pagos. |
| **02/12, 10:00–12:00** | Preparar borradores neutrales para el cierre y, por separado, eventual copy de bienvenida sujeto a gates. Definir fuentes y exportaciones de métricas ya disponibles. | Marketing + Producto | Borradores no publicados; 8 € vigente y 15 € pendiente sin mezclarlos. |
| **03/12, 16:00–17:00** | Revisión de checklist, dueño del cierre manual, responsables de decisión y fallback editorial. | Producto + Backend + Marketing | Sin pendientes de coordinación; cualquier incertidumbre técnica mantiene bloqueada la promesa de 5 €. |
| **04/12, 12:00–13:00** | Cerrar el paquete previo al 5/12: reglas, resultados offline, capturas disponibles, borradores y checklist. No empezar nueva política. | Producto | Plan listo antes del 5/12, con decisión posterior al cierre explícita. |
| **04/12, 19:30–19:50** | Preparar comprobación de fin y snapshot de datos autorizados ya disponibles. Conservar versión de las piezas semanales para comparación. | Backend + Marketing | No anticipar fin ni desplegar cambios; sin consultas de producción ejecutadas por esta tarea. |
| **04/12, 20:00–20:30** | Verificar mediante evidencia offline con reloj fijado que 19:59:59 está dentro y 20:00 fuera. El responsable operativo comprobará la retirada visual existente o gestionará el retiro editorial autorizado. No reconfigurar campaña. | Backend + Marketing | Cierre documentado. Si el banner no desaparece, escalar discrepancia; este documento no certifica su retirada. |
| **04/12, 20:30–23:00** | Registrar una decisión única sobre BIENVENIDA: regla aprobada, evidencia disponible, incidencias abiertas y copy autorizado. Si no se han resuelto sobrescritura, envío 0 y claim, cerrar la decisión como **8 € vigente + comunicación neutral**, con bienvenida sin anunciar y reparación independiente pendiente. | Producto + Backend + Marketing | Decisión documentada **antes del 5/12**. No implica autorización automática para modificar backend, datos ni pagos. |
| **05/12, 09:00–11:00** | Leer resultados de campaña con datos reales disponibles, revisar incidencias y decidir si hay evidencia suficiente. | Producto + Backend + Marketing | No completar huecos con cifras simuladas ni atribuir causalidad al banner. |
| **05/12, 11:00–12:00** | Ratificar la decisión registrada el día 4 y dar o denegar salida editorial. Con incidencias pendientes, continúa neutral; una propuesta futura sigue separada. | Producto, con visto bueno Backend/Marketing | No reabrir ni cambiar silenciosamente la regla acordada; no equivale a implementación. |
| **05/12, 12:00–14:00** | Si hay aprobación, preparar versión exacta de copy, condiciones, evidencias y retirada editorial de emergencia. Si no, mantener fallback neutral. | Marketing + Backend | Todos los gates completos; no anunciar «desde el 5» como hecho antes de publicar. |
| **05/12, a partir de 14:00** | Posible publicación manual, únicamente con hora registrada y aprobación de Producto. Primero canal Customer, después canales externos tras verificar consistencia. | Marketing + Producto | No hay lanzamiento automático ni obligación de publicar. Con gates abiertos, no se publica oferta nueva. |

La lectura del 5/12 debe separar Xàtiva/Algemesí y demás zonas con datos, comercio, dispositivo y sesión invitada/autenticada: visitas → dirección → carta → cesta → cotización → checkout → método elegido → pago confirmado o aceptación de efectivo → pedido completado/cancelado. Medir bienvenida por **descuento efectivo** y claim por separado, no sólo por código o reserva. Comparar con periodo anterior y campaña sin inferir causalidad; documentar denominadores, zona horaria, datos ausentes y límites de atribución. Las extracciones requieren acceso/autorización apropiados y no se han ejecutado aquí.

## 5. Gates y checklist de evidencia

### Evidencia existente

- [x] Lectura de constantes: mínimo de bienvenida 800/800, beneficio 500; ventana propia hasta 01/01/2027 00:00.
- [x] Lectura del mínimo general compartido de 8 € y su validación en quote/checkout.
- [x] Lectura del resolver: cuenta, fecha, código automático, claim, pedido previo y exclusión de tarifa 0.
- [x] Lectura de las tres composiciones canónicas y del riesgo de claim distinto del descuento efectivo.
- [x] **11 tests existentes aprobados** en esta revisión: `newCustomerPromo.test.ts` y `dispatchDoubleOrderPolicy.test.ts`, con ejecutor offline que bloquea red, arranque de servicios y base real.
- [x] Evidencia previa comunicada por coordinación: **95 tests existentes de dos suites aprobados**. No reejecutados ni confundidos con los 11 anteriores o los seis fixtures.
- [x] Seis escenarios de render offline y responsive 320/375/1280 px sin overflow registrados en `checkout-breakdown-qa/results.json`; alcance explicado en el [informe de resultados](resultados-checkout-breakdown-2026-11-29.md).

Comando efectivamente ejecutado desde `/home/ubuntu/work/piki-api`:

```sh
node scripts/offline-validation.mjs test src/newCustomerPromo.test.ts src/dispatchDoubleOrderPolicy.test.ts
```

Resultado: 11 aprobados, 0 fallidos. No se ejecutó `pnpm test` global ni integración de pedidos/pagos. El test semanal existente confirma fin exacto y algunos slugs, pero **no prueba conservación de bienvenida**; el test del calculador con envío 0 tampoco prueba que el resolver conceda los 5 € en ese caso.

### Gates pendientes antes de prometer bienvenida o cambiar política

- [ ] **G1 — Producto:** aprobación escrita de una regla comercial única: continuidad de 8 € o propuesta distinta; nunca presentar 15 € como vigente sin cambio backend validado.
- [ ] **G2 — Backend:** resolver la discrepancia tarifa 0 y decidir/evidenciar si la bienvenida debe conservar sólo los 5 €, quedar excluida o seguir otra política; no hacer un arreglo de merge que duplique el envío.
- [ ] **G3 — Backend:** demostrar correspondencia entre descuento efectivo, importe cobrado y claim; estudiar consumo sin beneficio y recuperación, sin reparar datos reales por esta tarea.
- [ ] **G4 — QA técnica:** evidencias nuevas autorizadas en entorno offline/aislado de 7,99/8 €, cuentas antiguas/nuevas, invitado, claim previo, pedido pendiente/cancelado/fallido/expirado, código omitido/válido/incorrecto, tarifa 0/positiva y campaña activa/inactiva/fuera de cobertura. Cubrir también cruce del cierre entre quote y checkout y rechazo de expectativa obsoleta.
- [ ] **G5 — Marketing:** copy y condiciones idénticos en Customer, cesta, email y redes; no prometer tasa 0, 5 € o acumulación si la cotización no lo sostiene.
- [ ] **G6 — Lanzamiento:** cierre del 4/12 documentado, autorización posterior, hora real de publicación, evidencia de cotización actual y plan de retirada de copy. No ejecutar Stripe test ni crear pedidos para cumplir este documento; cualquier prueba adicional con efectos exige autorización y entorno aislado separados.

**Si falla cualquier gate, el fallback es comunicación neutral de precios calculados, no una bienvenida principal.** El fin de la semana por sí solo no resuelve los bugs identificados. No se programa cron, recordatorio, trigger, campaña de email ni publicación automática.

## 6. Copys compatibles con los datos actuales

Todos son **borradores**; no se afirma que estén desplegados. Evitar como titular genérico «5 € aplicados en tu primer pedido» y «envío gratis + 5 € garantizados» mientras la composición no lo respalde.

### Durante la semana configurada, sin cambiar su política

> **Envío gratis del 30 de noviembre al 4 de diciembre, hasta las 20:00 (hora de Madrid).**  
> En direcciones de cobertura de la campaña y pedidos válidos desde 8 € de productos. Comprueba tu dirección y el desglose antes de pagar. La tasa de servicio, si corresponde, se muestra aparte.

No usar este texto como vigente el 29/11 ni a partir de las 20:00 del 4/12. No añadir 5 € ni acumulación. CTA propuesto: **Comprobar mi dirección**.

### Tras el cierre: fallback publicable sólo con aprobación editorial

> **Comprueba tu dirección y prepara tu pedido.**  
> Pedido mínimo vigente: 8 € de productos. Te confirmamos envío, tasa y descuentos que correspondan en el resumen antes de pagar.

CTA: **Ver restaurantes y pedir**. No afirmar que el envío será de pago en todos los pedidos: depende de la tarifa y de otros beneficios realmente confirmados.

### Información de bienvenida mientras no esté demostrada la aplicación

> **Consulta si tu cuenta puede acceder a BIENVENIDA.**  
> Para cuentas creadas desde el 22/11/2026 y antes del 01/01/2027, sin uso previo ni pedido válido anterior. Mínimo: 8 € de productos. No necesitas introducir un código. El beneficio sólo se considera aplicado cuando aparece confirmado en tu desglose.

Condiciones ampliadas: la aplicación también debe estar dentro de esa ventana; invitado no elegible; el resolver actual exige tarifa original positiva. **No usar este copy como sustituto de una promesa de 5 € ni como lanzamiento principal mientras G2/G3 sigan abiertos.** En una tarjeta sin elegibilidad confirmada, preferir «Consulta las condiciones en el resumen del pedido».

### Cesta / checkout: basado exclusivamente en cotización lista y vigente

> **Descuento promocional: −{importe confirmado por la API}.**

Usar sólo con cotización válida/lista y `promoDiscountCents > 0`. No rotularlo automáticamente «5 € de bienvenida»: ese campo puede incluir también bonificación del envío y no desglosa sus componentes. Mostrar productos, envío, tasa, descuento, crédito y total exactos; la tasa sólo se etiqueta 0 € cuando la cotización confirma 0.

Con datos pendientes:

> **Productos de la cesta: {subtotal}.**  
> Te confirmamos el importe y la disponibilidad antes de pagar.

Con mínimo incumplido: mostrar el mínimo y el mensaje recibido, sin llamar total pagadero al subtotal. No mostrar «5 € aplicados» ni el total neto de una cotización todavía no lista.

### Email y redes después del cierre

Hasta completar los gates, usar el fallback neutral y el mismo CTA que Customer. No enviar piezas de 15 €, de sucesión automática «desde el 5/12» o de bienvenida acumulable. Si después se autoriza una oferta, todos los canales deben reflejar mínimo, cuenta, ventana y alcance aprobados, con hora de publicación real y sin dar por hecho un cambio backend.

## 7. Mensaje interno de coordinación

> El plan está definido el 29/11 y su preparación se cierra el 4/12 antes de las 20:00. La campaña semanal vence el 4/12 a las 20:00 de Madrid y no se cambia ahora. BIENVENIDA tiene mínimo real de 8 € y exige cuenta elegible; 15 € sigue siendo una propuesta. La lectura local detecta exclusión con envío 0, pérdida de descuento al aplicar la oferta semanal y posible claim sin descuento efectivo. El 4/12 entre las 20:30 y las 23:00 quedará registrada la decisión antes del día 5: si faltan gates, 8 € vigente y comunicación neutral sin promesa de 5 €. El 5/12 revisaremos datos y ratificaremos la salida editorial; no habrá activación automática ni promesa retroactiva «desde el 5». Toda política nueva tendrá autorización separada, evidencia y hora explícitas.

## Fuentes locales y alcance

- `/home/ubuntu/work/piki-api/src/newCustomerPromo.ts` y `newCustomerPromo.test.ts`.
- `/home/ubuntu/work/piki-api/src/freeDeliveryOffer.ts` y `dispatchDoubleOrderPolicy.test.ts:53–57`.
- `/home/ubuntu/work/piki-api/src/customerCompat.ts:500–620`.
- `/home/ubuntu/work/piki-api/src/customerOrderQuote.ts:54–86`.
- `/home/ubuntu/work/piki-api/src/customerMinimumOrderPolicy.ts` y `coverage/xativaPolicy.ts:30–62`.
- `/home/ubuntu/work/piki-api/src/customerQuoteCheckout.integration.test.ts:170–207` y `customerGuestCheckout.integration.test.ts:131–150`: leídos, no ejecutados aquí.
- `/home/ubuntu/work/piki-api/src/freeDeliveryPromo.test.ts` prueba una promoción distinta de cupo por comercio; no valida la acumulación con la campaña semanal fechada.
- `/home/ubuntu/work/checkout-breakdown-qa/verify-checkout.tsx`, `results.json` y componente `CheckoutBreakdown.tsx`.

Las conclusiones describen los archivos locales leídos, no certifican qué versión está desplegada ni el comportamiento observado en producción. No se han usado navegador o fuentes externas, accedido a producción, modificado backend/frontend, realizado pedidos/pagos ni hecho commit.
