# PIKI Delivery · PWA partner y geofencing PostGIS

## Estado actual

La PWA existente en `/partners` se mantiene sobre el backend actual MySQL/tRPC. La migración `001_geofencing_xativa.sql` es un **esquema objetivo PostgreSQL/PostGIS aislado**: se puede aplicar en una base PostgreSQL nueva sin cambiar todavía el MVP en producción.

No se ha tocado Stripe.

## Flujo exacto de la PWA ligera para comercios

1. **Entrada**
   - El partner abre `/partners` desde móvil, TPV Android antiguo o navegador.
   - Inicia sesión con rol `partner` o `admin`.
   - El panel conserva una UI compacta y no exige una tablet dedicada.

2. **Activación de sonido**
   - El primer día o tras una restricción del navegador, el empleado pulsa `Activar sonido`.
   - Esto desbloquea `AudioContext`, requisito habitual de iOS/Android para reproducir audio.
   - El botón cambia a `Sonido activado` para que el estado sea visible.

3. **Recepción**
   - La PWA consulta `partner.orders` cada 5 segundos.
   - El backend solo devuelve pedidos de establecimientos pertenecientes a la cuenta partner.
   - Se excluyen pedidos entregados o cancelados.
   - Un pedido nuevo en estado `placed` aparece en la bandeja operativa.

4. **Alerta sonora**
   - Cada pedido nuevo se marca con `BellRing` y `aria-live`.
   - Si el sonido está activado, se reproduce una secuencia de tonos y se repite cada 1,8 segundos.
   - La alerta continúa hasta que el empleado pulsa `Aceptar` o `Silenciar`.
   - Si el navegador bloquea audio, la alerta visual sigue funcionando y basta con pulsar `Activar sonido`.

5. **Aceptación**
   - El empleado pulsa `Aceptar`.
   - El backend valida que el pedido pertenece al local y que sigue en `placed`/`accepted`.
   - Cambia el estado a `accepted`.
   - La PWA detiene la alarma y actualiza la bandeja.
   - El tiempo de preparación usa el `prepMinutes` configurado en el local como valor por defecto.

6. **Preparación y listo**
   - Cocina prepara el pedido.
   - Al terminar, pulsa `Marcar listo`.
   - El backend solo permite `accepted → ready`.
   - El dispatcher puede tomar el pedido `ready` para asignación al rider.

7. **Pausa inmediata de producto**
   - En `Productos y disponibilidad`, cada plato tiene un botón `Pausar producto`.
   - La acción ejecuta `partner.updateMenuItem` con `available = 0`.
   - El producto deja de ofrecerse a nuevos clientes sin borrar historial, precio ni imagen.
   - El mismo botón se convierte en `Reactivar producto`.
   - La operación es reversible y requiere solo un toque; el estado queda visible como `Agotado`.

8. **Pausa del local**
   - El botón superior del establecimiento cambia `active ↔ paused`.
   - Sirve para saturación de cocina, cierre temporal o falta de riders.
   - Es distinto de pausar un plato: uno bloquea el local completo y el otro solo un producto.

## Endpoints añadidos

- `partner.orders` — snapshot de pedidos activos del partner; recomendado como fallback inicial de polling.
- `partner.updateOrder` — acepta o marca listo un pedido, con validación de pertenencia y de transición.
- `partner.updateMenuItem` — ya existente; ahora se presenta como pausa/reactivación explícita en la UI.

## Geofencing Xàtiva/PostGIS

La migración crea:

- `delivery.delivery_zones` con `MultiPolygon(4326)` e índice GiST;
- `partner_locations` y `customer_locations` como `geography(Point, 4326)`;
- `rider_locations` con frescura GPS, batería, capacidad y vehículo;
- `orders_geo` con pickup/dropoff geográfico;
- `assign_zone(point)`;
- `is_serviceable(point)`;
- `delivery_quote_cents(origin, destination)` con límites;
- `nearest_available_riders(pickup, ...)` usando `ST_DWithin` y KNN `<->`.

### Aplicación

```bash
psql "$DATABASE_URL_POSTGIS" \
  -v ON_ERROR_STOP=1 \
  -f infra/postgis/001_geofencing_xativa.sql
```

Después debe importarse el límite oficial de Xàtiva, Xàtiva-Estació y las pedanías con GeoJSON municipal o fuente geográfica verificada. La migración no incluye polígonos inventados: no se deben usar geometrías aproximadas para facturación o restricciones de servicio.

## Siguiente integración

1. Escribir un importador de GeoJSON oficial que haga `ST_Multi(ST_Force2D(ST_SetSRID(ST_GeomFromGeoJSON(...), 4326)))`.
2. Sincronizar `partnerStores` y `riderLocations` del MVP con las tablas geográficas.
3. Sustituir `restaurantPosition()` y Haversine por `assign_zone`, `delivery_quote_cents` y `nearest_available_riders`.
4. Mover el polling de pedidos a eventos SSE/WebSocket cuando el flujo partner esté estable.
5. Mantener MySQL como fuente actual hasta completar shadow reads, reconciliación y cutover controlado.

## Paso 1 — Core operativo y seed oficial

La migración `003_operational_core_xativa_corridor.sql` añade el núcleo dedicado que usará el motor nuevo:

- `delivery.zones` con geometrías `MultiPolygon(4326)` y procedencia/versionado;
- `delivery.delivery_rates` con importes en céntimos y configuración de dispatch;
- `delivery.rider_locations_live` con última ubicación, frescura, capacidad y vehículo;
- `delivery.orders` con pickup/dropoff, snapshot tarifario y asignación;
- `delivery.order_offers` con ofertas de 45 segundos, máximo de 3 intentos e idempotencia;
- `delivery.support_tickets` para escalado amarillo/rojo a PIKI Support.

El seed oficial consulta el WFS del ICV, que publica los límites municipales basados en el RCC/IGN y las mejoras geométricas del ICV. Une Xàtiva, Canals y l'Alcúdia de Crespins en `COSTERA-CORREDOR` y mantiene `ALGEMESI` separado. Las dos zonas se crean en `paused` para evitar activar cobro o cobertura antes de completar QA topológico y de rutas.

```bash
psql "$PIKI_POSTGIS_DATABASE_URL" -v ON_ERROR_STOP=1 \
  -f infra/postgis/001_geofencing_xativa.sql \
  -f infra/postgis/002_dispatch_geofencing_and_batch.sql \
  -f infra/postgis/003_operational_core_xativa_corridor.sql \
  -f infra/postgis/004_backend_core.sql \
  -f infra/postgis/005_support_control.sql \
  -f infra/postgis/006_support_coupons_contacts.sql
```

Tras validar puntos de borde, direcciones conocidas, restaurantes y rutas, la activación se hace explícitamente por zona:

```sql
UPDATE delivery.zones
SET status = 'active', updated_at = now()
WHERE code = 'COSTERA-CORREDOR';
```

La migración no altera las tablas MySQL/Drizzle ni activa doble escritura. La API debe permanecer en shadow/read-only hasta que exista una base PostGIS PIKI provisionada, backups/PITR y una reconciliación de pedidos, riders y tarifas.

## Paso 2 — Backend Core + Dispatch

`004_backend_core.sql` añade `delivery.merchants` para que la cobertura devuelva restaurantes operativos desde PostGIS. Las rutas y el worker están en `server/postgisOperationalHttp.ts`, `server/postgisOperationalRepository.ts` y `server/postgisDispatchWorker.ts`. Solo se registran contra PostGIS si existe `PIKI_POSTGIS_DATABASE_URL`; el worker requiere además `PIKI_DISPATCH_WORKER_ENABLED=true`. Las promociones de envío gratis se configuran en `delivery.delivery_rates.config` y no requieren cambios de código.

`005_support_control.sql` añade la auditoría de acciones humanas y la cola de comandos `refund`/`coupon` del panel privado `/support`. La API permite agentes `agent_live_ops` y supervisores `supervisor_admin`. La vista usa polling de 5 segundos y SSE de 3 segundos, con sonido rojo opcional en el navegador.

`006_support_coupons_contacts.sql` añade teléfonos operativos a riders y la tabla `delivery.coupons`. El endpoint Support de cupón genera el código, lo vincula al pedido/cliente, aplica una caducidad de 30 días y registra la emisión como `completed` y auditada. Cancelación y cupón requieren `supervisor_admin` o el Root Owner `rrhh.milchollos@gmail.com`; un `admin` genérico no obtiene esos permisos.
