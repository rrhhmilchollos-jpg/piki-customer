/** Informational only: authorization and payment state are controlled by the server. */
export interface CodCardGuaranteeProps {
  orderId: string;
  orderCode?: string | null;
  totalCents: number;
  authorizeEndpoint?: string;
  authHeaders?: Record<string, string>;
  onAuthorized?: (paymentIntentId: string) => void;
  onError?: (message: string) => void;
}

/**
 * Never accepts a client-declared amount or attempts to authorize a card here.
 * The Checkout URL and Stripe webhook own the authorization lifecycle.
 */
export default function CodCardGuarantee(_props: CodCardGuaranteeProps) {
  return (
    <div className="cod-guarantee" role="status" aria-live="polite">
      <strong>Garantía de tarjeta pendiente de verificación</strong>
      <p>El servidor está comprobando la autorización temporal. No es un cargo definitivo; pagarás en efectivo al Rider cuando recibas el pedido.</p>
      <p>
        No repitas el pedido mientras se actualiza el estado. Consulta el seguimiento o soporte si continúa pendiente.
      </p>
    </div>
  );
}
