# PIKI — Design System

## Live tracking (seguimiento del pedido en tiempo real)

Referencia visual oficial: [`design-system/live-tracking.png`](design-system/live-tracking.png)

Esta pantalla es la que ve el cliente tras confirmar su compra. Debe replicarse
idéntica en diseño y funcionamiento. No añadir textos ni avisos extra fuera de
esta especificación; los datos mostrados salen siempre de los endpoints reales
del pedido y del GPS del rider (nada de datos inventados).

### Paleta exacta

| Uso | Color |
| --- | --- |
| Fondo general | `#0F1012` |
| Tarjeta / panel inferior | `#181A1F` |
| Borde de tarjeta | `#2A2D35` |
| Ruta, progreso y destacados | `#F5A623` |
| Estado activo / en camino | `#10B981` |

### Mapa superior (modo noche)

- Mapa Google Maps en modo noche con la ruta en `#F5A623`.
- Píldora flotante arriba: flecha de volver y referencia
  `← Pedido #PK-XXXX · En reparto`.
- Marcadores: punto de recogida (restaurante), moto del rider en vivo con
  etiqueta (`[Nombre Rider] en ruta`) y punto de entrega (`Tu casa`).
- La moto avanza con la posición GPS real del rider; sin recargar la página.

### Panel inferior de estado

- Estado en verde con punto pulsante:
  `Tu rider [Nombre] está en camino`.
- Tiempo estimado grande: `Llega en 8–12 min` (solo si el backend da ETA;
  si no hay ETA verificada, se muestra el estado sin inventar minutos).
- Barra de progreso en `#F5A623`.
- Tarjeta del rider: foto/avatar, `[Nombre] · Rider PIKI [Localidad]`,
  valoración/vehículo **solo si el backend los publica**, y botones circulares
  directos de llamada (`tel:`) y chat. Sin teléfono del rider publicado por
  el backend, la llamada va a Soporte PIKI (634 038 662), nunca a un número
  inventado.
- Stepper de 4 estados:
  1. Pedido confirmado ✓
  2. Preparando en cocina ✓
  3. En camino hacia ti ● (resaltado en `#F5A623`)
  4. Entregado
- Pie resumen: nombre del restaurante, número de artículos, total y
  enlace `Ver detalles`.

### Funcionamiento en tiempo real

- Datos: `order.get` / `order.customerTracking` (tRPC) + SSE de parches del
  pedido. La posición del rider llega por su GPS y se fusiona con
  `latestRiderTracking`; el cliente no recarga la página.
- Los estados cambian automáticamente con el estado operativo del pedido.

## Modo Rider — alerta de nueva oferta

Referencia visual oficial: [`design-system/rider-offer-alert.jpg`](design-system/rider-offer-alert.jpg)

Pantalla modal a pantalla completa que salta en primer plano cuando el
dispatch crea una oferta para el rider conectado (`rider.offers` devuelve un
pedido `ready` nuevo y el rider está en línea y sin pedido activo).

### Diseño (misma paleta)

- Fondo `#0F1012`, tarjeta `#181A1F` con borde ámbar `#F5A623`, botón
  principal ámbar y estado activo `#10B981`.
- Cabecera: `Modo Rider · [Zona]` y píldora `● Conectado` solo si el rider
  está realmente en línea.
- Tarjeta de oferta: `⚡ NUEVO PEDIDO ENTRANTE · 0:38s` con cuenta atrás en
  tiempo real, ganancia estimada grande en ámbar, recogida con distancia al
  local (`Recogida (600 m)` + restaurante), entrega con la dirección del
  cliente y, solo si el backend la publica, el total del cliente. Nada de
  distancias, artículos ni minutos inventados: la distancia de entrega y el
  detalle de artículos no se muestran si el backend no los publica.
- Botón único: `✓ Aceptar pedido ahora →`. **Prohibido rechazar**: no existe
  botón de rechazo ni de cierre. La aceptación confirma la asignación en el
  backend (`order.claim` atómico) y cierra la alerta solo tras el ACK.
- Texto inferior exacto: «Si no respondes en 40s, el sistema reasignará
  automáticamente el pedido a otro rider disponible». Al agotar la ventana
  la pantalla se cierra sola; la reasignación la ejecuta el dispatch.
- Alerta sonora (WebAudio, sin archivos) y vibración al entrar la oferta y
  cada 4 s hasta aceptar o agotar el tiempo.
- Barra inferior siempre visible: resumen del turno (`Turno hoy: N pedidos`
  y ganancias del día solo si el backend los publica; si no, 0) e indicador
  `● GPS Activo` en verde únicamente cuando hay una posición GPS reciente
  (≤60 s) enviada por el rider; sin señal se muestra `GPS sin señal`.

### Funcionamiento

- La oferta se detecta al aparecer un `id` nuevo en `rider.offers`
  (polling de 6 s existente); no se crea ningún endpoint nuevo.
- Aceptar llama al mismo `order.claim` de siempre; si el pedido ya no está
  disponible, el backend responde conflicto y la alerta se cierra al
  recargar ofertas.
- La interpolación suave de la moto en el mapa del cliente se mantiene:
  marcador persistente por tipo, animación entre posiciones GPS reales y
  ruta actualizada sobre la misma línea (sin recrear overlays).
