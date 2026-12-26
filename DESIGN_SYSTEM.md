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
