# Revisión UX/UI del checkout PIKI

Fecha: 2026-10-31.

## Qué he revisado

He abierto la URL pública de PIKI Customer con el build indicado y he inspeccionado el ZIP del prototipo `piki-checkout`. La URL pública carga la home de PIKI, con el tono de marca amarillo, la promesa «PIKI: pide, recibe, disfruta», dirección visible, acceso a cuenta, categorías, PIKI Plus, mapa y listado de comercios. El checkout no aparece como ruta independiente desde la home: se alcanza después de seleccionar comercio, añadir productos y pasar por la cesta. La misma conclusión se confirma en el repositorio `piki-customer`, donde el flujo vive dentro de `client/src/pages/Home.tsx` y conserva el router real `trpc.order.checkout`.

Fuente pública revisada: [1]. Repositorio revisado: [2]. Prototipo adjunto: [3].

## Lo que funciona bien

El prototipo separado acierta con una dirección más expresiva que la home actual: usa una idea clara de «aterrizaje», un progreso de tres pasos, una tarjeta de ubicación muy visible, un mapa con pin vivo, franjas de entrega, resumen del pedido y una confirmación final. Los copys «Tu pedido va a aterrizar», «¿Dónde cae la magia?» y «Ya casi despega» hacen que una tarea técnica se sienta cercana.

También está bien resuelto el comportamiento de accesibilidad: el pin puede moverse con teclado, existe `aria-live` para los estados, se contempla `prefers-reduced-motion` y el feedback háptico se limita a dispositivos compatibles. El confeti CSS evita añadir peso innecesario por una librería dedicada.

## Mejoras que aplicaría sobre PIKI Customer

1. **Convertir el checkout en una secuencia reconocible sin crear otra aplicación.** La cesta, la ubicación, el pago y el seguimiento deben sentirse como una misma historia. Mantendría el checkout real y añadiría una cabecera de progreso contextual: `Pedido → Ubicación → Pago → En ruta`.

2. **Hacer que la ubicación sea el momento protagonista.** En el modal actual ya existen GPS, búsqueda de dirección, sugerencias y coordenadas. Añadiría una tarjeta visual de «Punto de aterrizaje», un estado con precisión, un pulso del pin y el mensaje de zona rápida tras validar la dirección. La lógica seguiría siendo la existente; solo cambia la capa de feedback.

3. **Separar revisar de pagar.** Antes de llamar a `trpc.order.checkout`, mostraría una revisión breve con dirección, nota al Rider, método seleccionado y total. El CTA debe cambiar según el método: `Ir al pago seguro`, `Enviar solicitud de Bizum` o `Confirmar y pagar al recibir`.

4. **Animar el regreso de Stripe.** Stripe sigue siendo la autoridad del pago. Al volver con `checkout=success`, PIKI puede mostrar una pantalla breve «¡Ya va volando!» con número de pedido, método, total y botón «Ver seguimiento». Esto aporta el momento emocional sin duplicar ni simular el pago.

5. **Hacer más visible el fallo recuperable.** Un error de ubicación o de pago debe explicar qué ocurrió y ofrecer una acción concreta: `Reintentar ubicación`, `Cambiar dirección` o `Volver a elegir método`. Evitaría mensajes técnicos como «PRECONDITION_FAILED» en la interfaz.

6. **Mantener la personalidad bajo control.** El amarillo PIKI, el naranja de energía y el verde de confirmación funcionan mejor con una jerarquía clara. Reservaría el confeti y los rebotes para confirmaciones; no animaría cada cambio de campo ni cada scroll.

## Integración preparada

La rama local `manus/piki-checkout-motion` ya conecta una confirmación animada reutilizable (`PikiCheckoutCelebration.tsx`) con los dos caminos de éxito actuales: retorno de Stripe y confirmación inmediata de efectivo/Bizum. Usa `framer-motion`, `lucide-react` y `sonner`, que ya existen en `package.json`; no añade `canvas-confetti` ni otra librería de iconos.

La integración no cambia el router de pago, el webhook de Stripe, la validación de origen, la geolocalización ni el tracking. `pnpm check`, `pnpm build` y `git diff --check` han pasado correctamente. El commit local preparado es `5898daa9c9b2680ffe37c9ed6427234f380a7b0f`.

## Siguiente paso recomendado

Publicaría primero esta rama como Preview de Vercel para que puedas probar el checkout real en móvil y escritorio. Solo después de revisar la Preview haría el push/merge a `main` y el despliegue de producción de `piki-customer`.

## Referencias

[1]: https://pikidelivery.com/?piki_refresh=1792708144370%26piki_build=b820f9c0c866 "PIKI Customer público revisado"
[2]: https://github.com/rrhhmilchollos-jpg/piki-customer "Repositorio frontend de PIKI Customer"
[3]: /home/ubuntu/upload/pasted_file_QxNHHu_piki-checkout.zip "ZIP del prototipo de checkout adjunto"
