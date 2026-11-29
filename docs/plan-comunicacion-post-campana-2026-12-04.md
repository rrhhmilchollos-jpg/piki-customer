# Plan de comunicación post-campaña PIKI

## Objetivo

Revisar BIENVENIDA y el resto de promociones después del cierre de la campaña temporal de envío gratis, sin mezclar reglas ni crear promesas contradictorias. La campaña actual termina el **4 de diciembre de 2026 a las 20:00 (Europe/Madrid)**; hasta ese momento no se modifica su código, fechas, cobertura, elegibilidad ni cálculo server-side.

## Calendario de trabajo

### 4 de diciembre, 20:00–20:30: cierre controlado

- Confirmar que la franja visual deja de mostrarse al pasar la fecha de fin.
- Confirmar con una cotización offline que el importe de envío vuelve a depender de la política vigente y de la dirección, no del copy.
- Guardar una fotografía de métricas de la campaña y congelar el texto publicado para poder comparar.
- No activar todavía un nuevo banner de BIENVENIDA si su mínimo o su elegibilidad aún no están coordinados con el backend.

### 5 de diciembre: lectura de resultados

Separar los datos por **Xàtiva / Algemesí**, comercio, dispositivo y usuario invitado / autenticado:

1. visitas a Customer;
2. selección o comprobación de dirección;
3. apertura de carta;
4. producto añadido a cesta;
5. cotización obtenida;
6. inicio de checkout;
7. método de pago elegido;
8. pago confirmado o pedido en efectivo aceptado;
9. pedido completado, cancelado y motivo;
10. uso de BIENVENIDA, si lo hubo.

Los porcentajes clave serán: visita → dirección, dirección → cesta, cesta → cotización, cotización → checkout y checkout → pedido completado. Comparar también contra el periodo anterior a la campaña y contra la semana de campaña, sin atribuir causalidad sólo al banner.

### 6 de diciembre: decisión comercial

Elegir una única arquitectura:

- **Opción A — BIENVENIDA sucede a la campaña:** se comunica como la oferta principal para nuevos clientes desde el 5/12.
- **Opción B — BIENVENIDA coexiste:** sólo si el backend puede distinguir claramente primer pedido, elegibilidad y acumulación; el cliente debe ver una promesa única y el desglose debe explicar cualquier combinación.
- **Opción C — pausa editorial:** si los datos o la regla no están suficientemente claros, retirar banners y mantener sólo precios y gastos calculados por la API hasta cerrar la definición.

Recomendación inicial: **Opción A**, con un único mínimo de pedido y sin comunicar a la vez “envío gratis semanal” y “BIENVENIDA” como si fueran el mismo beneficio.

## Decisiones que deben cerrarse antes de publicar

1. Confirmar con Producto y Backend el mínimo real de BIENVENIDA. El copy actual menciona envío gratis desde 8 €, mientras que la auditoría propone revisar un mínimo de 15 €; no debe elegirse uno sólo desde frontend.
2. Definir si los 5 € se aplican antes o después de gastos de envío y tasa de servicio.
3. Definir si BIENVENIDA exige cuenta, si admite invitado y cómo se identifica el primer pedido.
4. Definir si el beneficio se limita a Xàtiva y Algemesí o a toda la cobertura futura.
5. Definir si puede combinarse con otra promoción. Por defecto, mostrar una sola oferta principal y no prometer acumulación.
6. Hacer que el texto publicado coincida literalmente con `order.quote` y `order.checkout` antes de desplegarlo.

## Copy propuesto, pendiente de validación server-side

### Banner principal

> **5 € de regalo en tu primer pedido**  
> Para nuevos clientes. Consulta las condiciones antes de pagar.

CTA: **Ver restaurantes y pedir**

### Dirección

> **Comprueba tu dirección**  
> Te confirmamos la entrega y las condiciones antes de pagar.

CTA: **Comprobar mi dirección**

### Tarjeta de restaurante

> **Oferta de bienvenida disponible**

Sólo mostrarlo si la API confirma que el restaurante y el pedido pueden participar. Si la elegibilidad se decide al cotizar, usar una frase neutral: “Consulta las condiciones en el resumen del pedido”.

### Cesta / checkout

> **Oferta aplicada**  
> 5 € de descuento de bienvenida.

Y, si procede:

> **Pedido mínimo para esta oferta:** 15 € de productos.

No publicar el importe de 15 € hasta que el backend lo confirme. Si el mínimo aprobado fuera 8 €, sustituirlo en todos los canales; nunca dejar ambos valores visibles.

### Email y redes

Usar el mismo titular, mínimo, ámbito, fecha de fin y condición de primer pedido que en Customer. Evitar frases como “envío gratis” si BIENVENIDA no lo incluye de forma garantizada. Cada pieza debe enlazar directamente a Customer y conservar el CTA “Ver restaurantes y pedir”.

## Validación técnica y lanzamiento

1. Añadir o actualizar tests offline para: elegibilidad, mínimo, descuento, no acumulación y copy mostrado.
2. Ejecutar la integración `quote → checkout` sin crear pedidos reales.
3. Ejecutar una prueba con Stripe en test mode; no usar tarjetas ni pagos reales.
4. Comprobar invitado, cuenta elegible, cuenta no elegible, pedido inferior al mínimo y pedido que supera el mínimo.
5. Revisar que la cotización server-side sea la fuente del importe y que el frontend no calcule descuentos.
6. Preparar rollback: restaurar el copy anterior y retirar banner sin tocar la política de cobro.
7. Publicar primero en Customer, comprobar logs y una cotización de prueba, y después activar email/redes.

## Mensaje interno de coordinación

> La campaña de envío gratis finaliza el 04/12 a las 20:00. Desde ese momento no comunicaremos BIENVENIDA hasta confirmar con Backend un único mínimo, la elegibilidad, la acumulación y el orden exacto de aplicación en la cotización. El copy se publicará una sola vez, igual en Customer, checkout, email y redes, con rollback preparado.
