import { cashUnavailableMessage } from "@/lib/checkoutSafety";

/** Kept compatible with existing consumers; no authorization request is made. */
export interface CodCardGuaranteeProps {
  orderId: string;
  orderCode?: string | null;
  totalCents: number;
  maxOrderCents?: number | null;
  authorizeEndpoint?: string;
  authHeaders?: Record<string, string>;
  onAuthorized?: (paymentIntentId: string) => void;
  onError?: (message: string) => void;
}

/**
 * The old post-checkout form could fall back to a client-declared amount and
 * claim success for a state other than requires_capture, before the server
 * corroborated authorization. Do not expose it even for legacy pending cash
 * orders until the full COD flow is integrated.
 */
export default function CodCardGuarantee(props: CodCardGuaranteeProps) {
  return (
    <div className="cod-guarantee cod-guarantee--error" role="status" aria-live="polite">
      <strong>Garantía COD no disponible en esta aplicación</strong>
      <p>{cashUnavailableMessage(props.maxOrderCents)}</p>
      <p>
        Si este pedido en efectivo ya existe, este aviso no lo autoriza, cancela ni
        cambia su forma de pago. Consulta su estado con soporte antes de repetirlo.
      </p>
    </div>
  );
}
