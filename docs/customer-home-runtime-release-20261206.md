# Customer Home runtime and PWA correction · 6 December 2026

The public deployment `f3e423a14291` serves new static Home HTML but an old React Home. This is a confirmed source/build mismatch, not merely a browser cache hypothesis. Read-only HTTP checks at approximately 15:05 UTC found that both `https://pikidelivery.com/` and `https://www.pikidelivery.com/` returned 200 with `/assets/index-DODAHX_9.js`. That entry contained `¿Dónde te lo llevamos?` and the release ID, but did not contain `/images/home/burger-hero.webp` or `Tus restaurantes favoritos`. The HTML contained the new hero. `main.tsx` uses `createRoot(...).render(...)`, not hydration: React replaces the static fallback with whichever Home `App.tsx` imports. The parent corrected the runtime visual component while preserving its current checkout implementation.

## Release safeguards

`scripts/customer-release-validation.mjs` checks the parsed TSX source, rather than accepting hero signatures in a comment. The root Route must bind the imported `pages/Home`; that component must import the shared Home content and render the current public hero and hero image. This runs before release generation. It also runs after the Vite/static-SEO steps. Final validation requires a built entry containing the current hero and the same release identity as the built `release.json`; it validates referenced entry files exist and generates the final worker shell with the actual hashed Vite JS/CSS. New SEO HTML alone can no longer authorize the old mounted Home.

The previous mandatory worker shell included `/partners`, which currently redirects 308 to `https://partners.pikidelivery.com`, plus other operational surfaces. The partner origin presently sends permissive CORS, so the redirect is a concrete cross-surface dependency, **not proof of the observed old Home or of an installation failure**. The new customer shell contains only its public same-origin document, styles, hero, icons and built entry points. Install requests omit credentials and reject redirects/private/no-store responses. A failed mandatory request cannot activate a partial worker.

## Cart-safe worker updates

Worker activation no longer calls `client.navigate()` on every Home client. That call could discard an in-memory basket or active form and ignored the existing page safety checks. Activation now claims clients and announces its identity; the runtime coordinator confirms that identity against uncached same-origin `release.json`, rejects messages from a non-controlling worker and rejects an older controller than the published page. Registration and `registration.update()` start independently of a successful backend policy response or a different static release, closing a path where an existing worker could remain unmaintained.

A confirmed distinct build reloads only while online, visible and without sensitive cart/checkout/form activity. Deferred activation resumes after activity clears or focus/visibility changes. A build-scoped session marker prevents automatic repeat navigation if the deployment still returns the old page. Denied storage fails closed instead of enabling a reload loop. The coordinator does not clear local storage, session storage, cookies, IndexedDB or registrations. Signed Capacitor containers do not run the web updater.

Activation deletes only obsolete `piki-customer-` cache names. It never consults another application's cache. Before retiring an old customer cache, it carries forward only same-origin immutable hashed JS/CSS with the correct MIME type, so a still-open old checkout can load its old lazy chunk. It does not carry forward old HTML, release metadata, manifests, API data or HTML masquerading as JS. Document requests remain network-first; control documents/API/authenticated/cache-bypass requests are not intercepted.

## Hosts and release action

Apex and www currently return 200 independently, not a host redirect, while both declare `https://pikidelivery.com/` as canonical. They therefore have separate worker registrations and browser storage. No DNS, host redirect, production configuration or public deployment was changed. Adding a www-to-apex redirect without a storage/cart migration could strand a www user's cart/session; decide that separately after release verification.

The repository's Vercel configuration now disables Git-triggered deployment **only** for `fix/customer-checkout-home-20261206`. Unspecified branches, including `main`, retain Vercel's default enabled behavior.[1] This is not a deployment approval or a deployment action.

Redeploying a selected old deployment is not the same as selecting a newer approved source revision. Vercel's Redeploy flow starts from the deployment selected in its history and optionally reuses its build cache.[2] Clearing that cache cannot add a source fix absent from that selected revision. After approval, build/deploy the revision containing both the corrected runtime Home and these safeguards, then verify its `release.json`, entry bundle, worker BUILD_ID, raw HTML and browser-rendered Home agree on both hosts. Browser/PWA validation must include an existing installed client with a populated basket and no automatic reload until the sensitive activity ends. The parent owns the full test/build and browser checks; this work did not run a production build, deploy, stage, commit or push.

## Targeted checks

The targeted offline run passed 42 tests across six files: `pikiPwaUpdate.test.ts`, `pikiReleaseGate.test.tsx`, `pikiReleasePolicy.test.ts`, `serviceWorkerCacheIsolation.test.ts`, `serviceWorkerLifecycle.test.ts` and `customer-release-validation.test.ts`. Coverage includes basket retention during activation, API-unresolved registration, signed-native exclusion, no rollback/foreign-worker navigation, build markers/storage denial, same-origin credential-free shell installation, failure before skipWaiting, cache-prefix cleanup, retaining checkout chunks without stale HTML, and rejecting static-new/runtime-old builds or wrong root bindings.

Node syntax checks passed for the worker template and release scripts, the restored Home source passed the new binding/hero check, and scoped `git diff --check` passed. No browser was used in this work. Service-worker install/activation semantics and the distinction between claim and page navigation are consistent with the documented lifecycle.[3]

## References

[1]: https://vercel.com/docs/project-configuration/git-configuration "Vercel Git Configuration"
[2]: https://vercel.com/docs/deployments/managing-deployments "Vercel Managing Deployments"
[3]: https://web.dev/articles/service-worker-lifecycle "The service worker lifecycle"

## Detached baseline comparison

At the parent's request, a detached temporary worktree at exactly `f3e423a` ran the complete offline suite using the existing dependency installation. It failed **16 tests in 9 files**: `customerAnnouncements`, `customerCatalogueView`, `customerHome.wiring`, `customerMarketing.wiring`, `customerOrderTracking.wiring`, `customerPaymentMethods`, `customerTrackingGps.wiring`, `deliveryAddress.wiring` and `nationalExpansion.wiring`. It passed 1,137 tests across 100 files. Thus the baseline was already red; not every current source-contract assertion is a newly introduced failure.

The parent's earlier integration log had 54 failures in 13 files, with 1,145 passing. Compared with the baseline, newly failing files in that particular run were `checkoutJingle.wiring` (1), `customerCashAvailability.wiring` (1), `customerGuestCheckout` (2), `customerQuote.integration` (35) and `customerQuoteLocalContract` (3); the parent owns those checkout/email/harness updates. The baseline's three cash-selection unit failures and one marketing `HomeApp` assertion no longer failed in that integration run. There were no PWA/release/worker failures in either log. This comparison describes that saved integration run, not subsequent parent edits.

The temporary worktree was removed after the comparison so it cannot be rediscovered as duplicate tests. Raw baseline output remains in ignored `tmp/baseline-f3e423a-test.log`, and machine-readable comparison in ignored `tmp/customer-baseline-comparison.json`. The original branch and source files were not changed by the baseline run.

## Cierre de integración del padre · 6 diciembre 2026

El diagnóstico anterior describe ejecuciones históricas, no el resultado final. Se integró la Home moderna sobre el checkout de main actual, sin restaurar una Home antigua desde otra rama. Se añadió la ruta React y HTML inicial real `/condiciones-bienvenida`, con enlace visible también en móvil, mínimo/fechas de BIENVENIDA y exclusividad de la semana de envío gratis. Las tarjetas tienen un solo estado, nombre/localidad completos con wrap y controles accesibles; se verificaron seis casos Chromium a 320/360/390 px con estilos web y native, sin recortes, desbordamiento ni solapes.

El checkout consulta métodos efectivos y motivos publicados por API, pide correo también al invitado y conserva un intento aleatorio con payload original en sessionStorage por ámbito invitado/cuenta. Timeout, conflictos ambiguos y falta de almacenamiento no rotan la clave. Solo el booleano API `checkoutNotCreated:true` sin pedido asociado permite retirar el intento y recotizar con una nueva acción explícita; se probaron también los fallos de borrado. La cesta y el acceso invitado no se eliminan por ese rechazo. El efectivo se confirma solo con aprobación real, como pendiente de cobro; tarjeta/Bizum no se celebran por la URL de retorno.

Se recuperó el watcher GPS del pedido propio, stream invitado con token del pedido exacto y fence de identidad, cleanup y protección durante logout. No se duplica el SSE autenticado global. Se recuperaron encuesta post-entrega y footer interactivo con sus guards. Se prioriza la dirección de entrega validada sobre el contexto municipal exploratorio, coherente con la cotización; los destacados se ocultan bajo búsqueda/categoría. El prefill conservador reverse se restauró solo en la ruta legacy: en Google activo, elegir GPS o mover el pin propone una nueva dirección que exige confirmar el punto y revisar antes de guardar, como ya cubren sus tests DOM. No se confunden ambas garantías.

Se actualizaron únicamente aserciones de wiring obsoletas por equivalencias verificadas y el contrato visual de controles de dirección elegido. No se eliminaron guards de disponibilidad, importes, identidad, token, cobro ni confirmación. La suite completa del cliente, tipos, build con guard de runtime y pruebas SEO se validaron offline. Chromium comprobó Home y navegación a condiciones a 320/390/1280 px con todas las API externas interceptadas: siete secciones, enlace visible, cero errores JS y cero overflow.

**No se ha desplegado.** La API correspondiente está en la rama homónima de piki-api. Antes de publicar deben verificarse el índice Mongo único parcial sin TTL, la activación efectiva de Bizum y webhook en Stripe, y el rollout coordinado de un AAB actualizado: los invitados nativos antiguos sin email/clave no cumplen el contrato nuevo. La API aún tiene 21 fallos reproducibles en main limpio, sin fallos nuevos; su suite completa no se presenta como verde. El check de tipos API ya se corrigió mediante la llamada de mantenimiento sin argumento no admitido.

No se crean pedidos de prueba, no se modifican históricos, no se envían correos masivos y no se cambian SHADOW ni feature flags. Los pushes de esta rama no constituyen autorización ni acción de publicación; Vercel Git queda deshabilitado solo para esta rama de corrección. Los metadatos release y archivos llms generados localmente no se incluyen como cambios de producto: el build de la revisión aprobada vuelve a generarlos.
