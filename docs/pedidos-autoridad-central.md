# Corte de pedidos hacia la API central

## Estado actual

La web desplegada en Vercel ya envía `/api/trpc/:path*` y `/api/v1/:path*` a
`https://api.pikidelivery.com` mediante `vercel.json`. El servidor local de este
repositorio sigue existiendo como fallback y conserva un ciclo de pedidos MySQL
(Drizzle). Ese ciclo no debe considerarse fuente de verdad en producción.

## Interruptor seguro

El servidor local expone un kill switch:

```bash
PIKI_CUSTOMER_LOCAL_ORDERS=disabled
```

Cuando está activo, rechaza con `PRECONDITION_FAILED` las mutaciones locales de
pedidos:

- `order.create`
- `order.checkout`
- `order.updateStatus`
- `order.requestRider`
- `order.claim`
- `order.confirmPickup`
- `order.confirmDelivery`

No afecta a login, usuarios, perfiles, documentos, soporte ni catálogo.

Por defecto permanece **enabled** para desarrollo y rollback. No activar en
producción hasta completar los gaps de abajo.

## Idempotencia del espejo MySQL

`createOrderRecord` comprueba `publicCode` antes de insertar. Un reintento con el
mismo `orderNumber` devuelve la fila existente; si el `orderNumber` canónico es
distinto, falla explícitamente. Esto evita duplicar pedidos cuando el cliente
móvil repite una petición tras perder la respuesta.

## Gaps antes del corte

1. `confirmOperationalPickup` llama a
   `POST /api/v1/internal/customer-orders/:publicCode/pickup`, pero ese endpoint
   no existe en `piki-api`. Hay que crearlo con validación de pickup y rider, o
   sustituirlo por la ruta central de rider con sesión y GPS.
2. `claim`, `updateStatus` y `confirmDelivery` siguen mutando MySQL. No hay
   equivalentes internos centrales seguros para todos ellos.
3. Falta una reconciliación MySQL vs MongoDB de pedidos, estados, rider
   asignado, importes y efectivo.
4. Hay que confirmar que el host canónico es Vercel → API central y retirar los
   hosts Render duplicados.

## Secuencia recomendada

1. Confirmar tráfico y host canónico.
2. Añadir el endpoint central de pickup o retirar la llamada local.
3. Migrar las mutaciones restantes a la API central.
4. Ejecutar reconciliación y ventana de observación.
5. Activar `PIKI_CUSTOMER_LOCAL_ORDERS=disabled`.
6. Retirar el espejo MySQL de pedidos; conservar usuarios/perfiles hasta su
   propia migración.
