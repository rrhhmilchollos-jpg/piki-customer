# Customer · jingle del checkout

- [x] Incorporar la pista suministrada en `client/public/audio/piki_jingle_checkout.wav`, convertida determinísticamente a WAV real y fragmento breve para loop; documentar origen, intervalo y duración comprobados, sin regenerar los otros WAV.
- [x] Sonido desactivado por defecto, control claro de activar/silenciar y reproducción solo desde gesto explícito durante la solicitud real de checkout. No autoplay al montar, durante tecleo ni voz de pago confirmado; no imponer volumen.
- [x] Implementar parada/liberación al resolver la solicitud, antes de redirigir a Stripe, en error/timeout/cancelación, cierre, unmount, background y logout. Los errores de audio no bloquean el pago. La ventana del audio nunca se prolonga más que el pending real y tiene un límite defensivo de 30 s sin modificar el timeout ni abortar el pago. Validación local: controlador, eventos, orden real de callbacks React Query y wiring Android; no prueba física.
- [x] Preservar pagos, metadata, COD, importes, catálogo y disponibilidad. No operaciones live, navegador, DB, secretos, commits/push, scripts release, cap sync, Gradle ni firma.
- [x] Ejecutar tests puros/React (39), regresiones checkout/COD (45), regresiones catálogo/permisos (39), `pnpm check` y `git diff --check`; entregar evidencia y límites en `/home/ubuntu/piki-next/Customer_jingle.md`.

La validación perceptual del loop, autoplay en navegadores reales y cleanup en un móvil Android físico quedan al padre; no se presentan como resultados E2E.
