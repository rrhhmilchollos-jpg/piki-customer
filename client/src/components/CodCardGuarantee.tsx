/**
 * Garantía de pago para pedidos a contra­rreembolso.
 *
 * El cliente paga en efectivo al recibir, pero antes dejamos retenido el importe
 * total del pedido en su tarjeta. Si al entregar paga en efectivo, la retención
 * se libera y no se le cobra nada. Si no paga, se captura.
 *
 * La tarjeta nunca pasa por nuestros servidores: Stripe Elements la convierte en
 * un token y el 3DS lo resuelve el propio Stripe. Eso nos mantiene en el nivel
 * de cumplimiento más bajo (SAQ A).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import {
  Elements,
  CardElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";

export interface CodCardGuaranteeProps {
  orderId: string;
  /** Código visible del pedido (PIKI-XXXX); la API lo usa si el id no resuelve. */
  orderCode?: string | null;
  totalCents: number;
  /** Endpoint que crea la retención y devuelve el clientSecret. */
  authorizeEndpoint?: string;
  /** Cabeceras de autenticación del cliente (token de sesión, etc.). */
  authHeaders?: Record<string, string>;
  onAuthorized?: (paymentIntentId: string) => void;
  onError?: (message: string) => void;
}

const CARD_ELEMENT_OPTIONS = {
  style: {
    base: {
      fontSize: "16px",
      color: "#111827",
      fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
      "::placeholder": { color: "#9ca3af" },
    },
    invalid: { color: "#dc2626" },
  },
  hidePostalCode: true,
};

/** Igual que en Home.tsx: la API vive en su propio host, no en el de la web. */
const API_BASE = ((import.meta as { env?: Record<string, string> }).env?.VITE_API_URL
  ?? "https://piki-api-37nr.onrender.com").replace(/\/$/, "");

let stripePromise: Promise<Stripe | null> | null = null;
function getStripe(publishableKey: string): Promise<Stripe | null> {
  if (!stripePromise) stripePromise = loadStripe(publishableKey);
  return stripePromise;
}

function formatEuros(cents: number): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(
    cents / 100,
  );
}

export function hasFirstAndLastName(value: string): boolean {
  return value.trim().split(/\s+/).filter(Boolean).length >= 2;
}

function CardForm({
  orderId,
  orderCode,
  totalCents,
  authorizeEndpoint,
  authHeaders,
  onAuthorized,
  onError,
}: CodCardGuaranteeProps & { authorizeEndpoint: string }) {
  const stripe = useStripe();
  const elements = useElements();
  const [method, setMethod] = useState<"cash" | "card">("cash");
  const [cardholderName, setCardholderName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (!stripe || !elements || submitting) return;
      const card = elements.getElement(CardElement);
      if (!card) return;

      const normalizedCardholderName = cardholderName.trim();
      if (!hasFirstAndLastName(normalizedCardholderName)) {
        setMessage("Introduce al menos el nombre y el apellido del titular de la tarjeta");
        return;
      }

      setSubmitting(true);
      setMessage(null);
      try {
        const response = await fetch(authorizeEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(authHeaders ?? {}) },
          body: JSON.stringify({ orderId, orderCode: orderCode ?? undefined, amountCents: totalCents, paymentMethod: method }),
        });
        const payload = (await response.json()) as {
          clientSecret?: string;
          paymentIntentId?: string;
          error?: string;
        };
        if (!response.ok || !payload.clientSecret) {
          throw new Error(payload.error ?? "No se pudo preparar la garantía de pago");
        }

        const result = await stripe.confirmCardPayment(payload.clientSecret, {
          payment_method: {
            card,
            billing_details: { name: normalizedCardholderName },
          },
        });

        if (result.error) {
          throw new Error(result.error.message ?? "La tarjeta no se ha podido verificar");
        }

        const intent = result.paymentIntent;
        // Con tarjeta el cobro es el resultado esperado; con efectivo la tarjeta
        // solo garantiza, así que un cobro sería un error y se avisa.
        if (method === "cash" && intent?.status === "succeeded") {
          throw new Error(
            `Se ha cobrado ${formatEuros(totalCents)} en lugar de retenerlo. Escríbenos y lo devolvemos hoy mismo.`,
          );
        }
        if (method === "card" && intent?.status !== "succeeded" && intent?.status !== "processing") {
          throw new Error("El pago con tarjeta no se ha completado. Prueba con otra tarjeta o elige efectivo.");
        }
        setDone(true);
        setMessage(
          method === "card"
            ? `Pagado. Te hemos cobrado ${formatEuros(totalCents)}; al recibir el pedido no tendrás que pagar nada.`
            : intent?.status === "requires_capture"
              ? `Listo. Hemos retenido ${formatEuros(totalCents)} en tu tarjeta; solo se cobrará si no pagas al recibir.`
              : "Listo. Tu pedido está confirmado.",
        );
        if (payload.paymentIntentId) onAuthorized?.(payload.paymentIntentId);
        else if (intent?.id) onAuthorized?.(intent.id);
      } catch (error) {
        const text = (error as Error).message;
        setMessage(text);
        onError?.(text);
      } finally {
        setSubmitting(false);
      }
    },
    [
      totalCents,
      orderCode,
      stripe,
      elements,
      cardholderName,
      submitting,
      authorizeEndpoint,
      authHeaders,
      onAuthorized,
      onError,
    ],
  );

  return (
    <form className="cod-guarantee" onSubmit={handleSubmit}>
      <fieldset className="cod-method-selector" disabled={done || submitting}>
        <legend>¿Cómo vas a pagar este pedido?</legend>
        <button
          type="button"
          className={`cod-method-option ${method === "cash" ? "is-selected" : ""}`}
          aria-pressed={method === "cash"}
          onClick={() => setMethod("cash")}
        >
          <strong>Efectivo al recibir</strong>
          <span>Pagas {formatEuros(totalCents)} al rider. La tarjeta solo queda como garantía y se libera al entregar.</span>
        </button>
        <button
          type="button"
          className={`cod-method-option ${method === "card" ? "is-selected" : ""}`}
          aria-pressed={method === "card"}
          onClick={() => setMethod("card")}
        >
          <strong>Tarjeta ahora</strong>
          <span>Te cobramos {formatEuros(totalCents)} hoy. Al recibir el pedido no pagas nada más.</span>
        </button>
      </fieldset>
      <h3>Confirma tu tarjeta para pagar en efectivo</h3>
      <p className="cod-guarantee__hint">
        No te cobramos nada ahora. Retenemos {formatEuros(totalCents)} en tu tarjeta como
        garantía y solo se cobrará si no pagas al recibir el pedido.
      </p>
      <p className="cod-guarantee__hint cod-guarantee__hint--bank">
        Tu banco lo mostrará como un pago pendiente por ese importe: es la retención,
        no un cargo. Desaparece sola cuando pagas en efectivo al rider.
      </p>

      <label className="cod-guarantee__field">
        <span>Datos de la tarjeta</span>
        <div className="cod-guarantee__card">
          <CardElement options={CARD_ELEMENT_OPTIONS} />
        </div>
      </label>

      <label className="cod-guarantee__field">
        <span>Nombre real del titular</span>
        <input
          type="text"
          value={cardholderName}
          onChange={(event) => setCardholderName(event.target.value)}
          placeholder="Tal como aparece en la tarjeta"
          autoComplete="cc-name"
          autoCapitalize="words"
          required
          minLength={5}
          aria-invalid={Boolean(cardholderName) && !hasFirstAndLastName(cardholderName)}
          aria-label="Nombre real del titular de la tarjeta"
        />
      </label>

      <button type="submit" className="cod-guarantee__submit" disabled={!stripe || submitting || done}>
        {done ? "Garantía confirmada" : submitting ? "Verificando…" : "Confirmar garantía"}
      </button>

      {message && (
        <p
          className={`cod-guarantee__message ${done ? "is-ok" : "is-error"}`}
          role="status"
          aria-live="polite"
        >
          {message}
        </p>
      )}
    </form>
  );
}

export default function CodCardGuarantee(props: CodCardGuaranteeProps) {
  const publishableKey = useMemo(
    () => (import.meta as { env?: Record<string, string> }).env?.VITE_STRIPE_PUBLISHABLE_KEY ?? "",
    [],
  );
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!publishableKey) return;
    void getStripe(publishableKey).then(() => setReady(true));
  }, [publishableKey]);

  if (!publishableKey) {
    return (
      <div className="cod-guarantee cod-guarantee--error" role="alert">
        Falta configurar la clave pública de Stripe (VITE_STRIPE_PUBLISHABLE_KEY).
      </div>
    );
  }

  const endpoint =
    props.authorizeEndpoint ?? `${API_BASE}/api/v1/orders/${encodeURIComponent(props.orderId)}/cod-authorization`;

  return (
    <Elements
      stripe={getStripe(publishableKey)}
      options={{ locale: "es" }}
    >
      <CardForm {...props} authorizeEndpoint={endpoint} />
      {!ready && <p className="cod-guarantee__loading">Cargando formulario seguro…</p>}
    </Elements>
  );
}
