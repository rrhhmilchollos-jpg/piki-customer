# Contrato de tarjetas guardadas

Fuentes oficiales consultadas el 19-12-2026:

- SetupIntent y confirmación de tarjeta: https://docs.stripe.com/js/setup_intents/confirm_card_setup
- Guardar tarjetas para pagos futuros: https://docs.stripe.com/payments/save-and-reuse-cards-only?platform=web&payment-ui=direct-api
- Desvincular un método de pago: https://docs.stripe.com/api/payment_methods/detach

Decisiones: el navegador usa Stripe.js para confirmar un SetupIntent; PIKI nunca recibe PAN, fecha ni CVC. La API guarda únicamente el `stripeCustomerId` del cliente y devuelve identificadores, marca, últimos cuatro dígitos, caducidad y estado de principal. El borrado usa `PaymentMethod.detach` en Stripe.
