# Kazoku Algemesí: activación del cliente

## Implementado en `piki-customer`

- Se añadió la ruta pública `/comida-a-domicilio-algemesi`.
- La ruta aparece en `client/public/manus-routes.json`.
- El teaser de Kazoku enlaza a la ficha local de Algemesí.
- La página explica que la carta, los precios y el checkout dependen de la ficha publicada por el catálogo central.

## Contrato de pedidos

El cliente ya consume el catálogo canónico desde `https://api.pikidelivery.com/api/v1/catalog/restaurants`. Cuando la API publique un registro para Kazoku Algemesí con `locality: "Algemesí"`, una carta no vacía y señales operativas orderable, el selector de localidad y el flujo de carrito/checkout lo mostrarán sin una lista local duplicada.

No se ha creado una carta ficticia ni un fallback local. El 11 de noviembre de 2026 la API consultada devolvía 18 restaurantes, únicamente con localidad `Xàtiva`, y no contenía registros de Kazoku o Algemesí. Por ello, esta entrega prepara el cliente, pero la apertura efectiva de pedidos requiere publicar primero la ficha de Kazoku Algemesí en el backend/catálogo central.

## Payload mínimo esperado

```json
{
  "slug": "kazoku-algemesi",
  "name": "Kazoku",
  "locality": "Algemesí",
  "postalCode": "46680",
  "availabilityStatus": "available",
  "isActive": true,
  "onboardingStatus": "approved",
  "canOrder": true,
  "menu": []
}
```

`menu` debe contener los productos reales antes de activar pedidos; el ejemplo anterior solo documenta campos de ciclo de vida y no es una carta para producción.
