# Paso 2 — Backend Core + Auto-Dispatch

## Decisión de arquitectura

La web Customer está en Vercel (`piki-customer`), pero `PIKI_API_URL` apunta a `https://api.pikidelivery.com`, el backend canónico desplegado en Render. El repositorio actual documenta el MVP operativo con MySQL/Drizzle y MongoDB para parte de la API. La auditoría de Vercel no expone ninguna variable PostgreSQL para PIKI, y el acceso Render no pudo verificarse en esta sesión. Por tanto, no se crea ni se usa silenciosamente una segunda base.

La opción más rápida y limpia para una fuente única a medio plazo es migrar el esquema operativo completo a PostgreSQL + PostGIS y usar Drizzle con dialecto PostgreSQL en el backend canónico. No es seguro hacer un cambio directo en este repositorio Customer: hay pedidos, pagos, catálogo, autenticación y webhooks que ya dependen del servicio Render. El Paso 2 deja el core PostGIS listo detrás de `PIKI_POSTGIS_DATABASE_URL`; la activación requiere provisionar una base PIKI identificada, PITR/backups y un cutover con shadow reads/reconciliación. Mientras tanto, MySQL/Mongo sigue siendo la única fuente de producción.

## Migración

Aplicar solo en la base PostgreSQL/PostGIS PIKI identificada, en orden:

```bash
psql "$PIKI_POSTGIS_DATABASE_URL" -v ON_ERROR_STOP=1 \
  -f infra/postgis/001_geofencing_xativa.sql \
  -f infra/postgis/002_dispatch_geofencing_and_batch.sql \
  -f infra/postgis/003_operational_core_xativa_corridor.sql \
  -f infra/postgis/004_backend_core.sql \
  -f infra/postgis/005_support_control.sql \
  -f infra/postgis/006_support_coupons_contacts.sql
```

`delivery.merchants` es la tabla canónica de restaurantes operativos del motor nuevo. `delivery_rates.config` contiene la promoción sin hardcodear, por ejemplo:

```sql
UPDATE delivery.delivery_rates r
SET config = jsonb_set(
  r.config,
  '{free_delivery_promotion}',
  '{"enabled":true,"code":"BIENVENIDA","minimum_subtotal_cents":800}'::jsonb,
  true
)
FROM delivery.zones z
WHERE r.zone_id = z.id AND z.code = 'COSTERA-CORREDOR' AND r.active = true;
```

Las zonas deben seguir en `paused` hasta que pasen las pruebas QA y se valide la base correcta. No se activan desde el servidor.

## Endpoints

- `GET /api/v1/delivery/coverage?latitude=...&longitude=...`: devuelve `covered`, `waitlist`, la zona y restaurantes `active + ordering_enabled` de `delivery.merchants`.
- `GET /api/v1/delivery/quote?latitude=...&longitude=...&distanceKm=...&subtotalCents=...&promotionCode=...`: devuelve importes en céntimos, tarifa original y promoción aplicada.
- `GET /api/v1/delivery/health`: comprueba si el store PostGIS está disponible.

Si no existe `PIKI_POSTGIS_DATABASE_URL`, los endpoints devuelven `503 PIKI_POSTGIS_NOT_CONFIGURED`; esto evita doble escritura accidental.

## Auto-dispatch

El worker solo arranca con `PIKI_DISPATCH_WORKER_ENABLED=true` y `PIKI_POSTGIS_DATABASE_URL`. Busca pedidos `ready_for_dispatch`, ofrece en radios sucesivos de **3 km, 5 km y 8 km**, crea ofertas con expiración de **45 segundos** y permite **3 intentos**. Al fallar el tercero crea un ticket `delivery.support_tickets` con `severity='red'` y `detail.priority='high'`, evitando duplicados.

Variables recomendadas para staging:

```text
PIKI_POSTGIS_DATABASE_URL=...
PIKI_DISPATCH_WORKER_ENABLED=false
PIKI_DISPATCH_POLL_MS=5000
PIKI_POSTGIS_POOL_MAX=5
```

El worker debe ejecutarse en un proceso persistente del backend/API, no en una función serverless de Vercel.

## QA y activación

`server/operationalCoverage.qa.test.ts` cubre Xàtiva, Canals, l’Alcúdia de Crespins, Algemesí y València fuera de zona, además de la promoción y radios. Para una activación real todavía falta ejecutar contra la base PIKI:

1. `pnpm check` y `pnpm test`.
2. Aplicar 001–006 en staging.
3. Ejecutar cobertura con las direcciones/coords reales y revisar bordes.
4. Insertar/sincronizar merchants y riders de staging.
5. Probar expiración, aceptación, idempotencia y escalado al tercer intento.
6. Solo entonces cambiar una zona concreta de `paused` a `active` con SQL auditado.
