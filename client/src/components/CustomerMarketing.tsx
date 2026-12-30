import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { CUSTOMER_ACQUISITION_CHANNELS, CUSTOMER_MARKETING_FAQS, CUSTOMER_NEWSLETTER_COPY, type CustomerAcquisitionChannel } from "@shared/customerMarketingContent";
import { postOrderSurveyContext, submitAttributionSurvey, submitCustomerNewsletter, type CustomerMarketingLocation } from "@/lib/customerMarketing";

function useMarketingSubmission() {
  const pending = useRef<AbortController | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  useEffect(() => () => { pending.current?.abort(); pending.current = null; }, []);
  const submit = async (operation: (signal: AbortSignal) => Promise<string>) => {
    if (pending.current || receipt) return;
    const controller = new AbortController();
    pending.current = controller; setSending(true); setError("");
    try {
      const message = await operation(controller.signal);
      if (pending.current === controller && !controller.signal.aborted) setReceipt(message);
    } catch (failure) {
      if (pending.current === controller && !controller.signal.aborted) setError(failure instanceof Error ? failure.message : "No se pudo enviar. Comprueba la conexión y vuelve a intentarlo.");
    } finally {
      if (pending.current === controller) { pending.current = null; setSending(false); }
    }
  };
  return { sending, error, receipt, submit };
}

function SubmissionFeedback({ error, receipt, id }: { error: string; receipt: string; id: string }) {
  if (error) return <p id={id} role="alert" className="customer-marketing-error">{error}</p>;
  if (receipt) return <p id={id} role="status" className="customer-marketing-receipt">{receipt}</p>;
  return null;
}

export function AttributionSurvey({ city, zone, orderId, placement = "home" }: CustomerMarketingLocation & { orderId?: string; placement?: "home" | "post-order" }) {
  const id = useId();
  const [channels, setChannels] = useState<CustomerAcquisitionChannel[]>([]);
  const [other, setOther] = useState("");
  const { sending, error, receipt, submit } = useMarketingSubmission();
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit(signal => submitAttributionSurvey({ channels, other, city, zone, orderId }, signal));
  };
  const surveyContent = <>
    <p id={`${id}-help`} className="customer-marketing-note">Puedes marcar varias opciones. Es opcional y no te suscribe a comunicaciones.</p>
    {receipt ? <SubmissionFeedback id={`${id}-feedback`} receipt={receipt} error="" /> : <form aria-label={placement === "post-order" ? "Encuesta tras el pedido" : "Encuesta de adquisición"} onSubmit={handleSubmit} aria-busy={sending} aria-describedby={`${id}-help`}>
      <fieldset disabled={sending}>
        <legend className="sr-only">Canales por los que conociste PIKI</legend>
        <div className="customer-survey-options">{CUSTOMER_ACQUISITION_CHANNELS.map(channel => <label key={channel.value}><input type="checkbox" name="channels" value={channel.value} checked={channels.includes(channel.value)} onChange={event => setChannels(previous => event.target.checked ? [...previous, channel.value] : previous.filter(value => value !== channel.value))} /><span>{channel.label}</span></label>)}</div>
        <div className="customer-survey-bottom"><label htmlFor={`${id}-other`}>Otro <span>(opcional)</span><input id={`${id}-other`} name="other" type="text" value={other} onChange={event => setOther(event.target.value)} maxLength={200} placeholder="¿Dónde? No incluyas datos personales" aria-describedby={error ? `${id}-feedback` : undefined} /></label><button type="submit">{sending ? "Enviando…" : "Enviar respuesta"}</button></div>
      </fieldset>
      <SubmissionFeedback id={`${id}-feedback`} receipt="" error={error} />
    </form>}
  </>;
  return <section className={`customer-survey customer-survey-${placement}`} data-customer-survey={placement} aria-labelledby={`${id}-title`}>
    {placement === "home" ? <details className="customer-survey-disclosure"><summary><span id={`${id}-title`} role="heading" aria-level={2}>¿Cómo nos has conocido?</span><span className="customer-survey-summary-note">Opcional · varias respuestas</span></summary>{surveyContent}</details> : <><h2 id={`${id}-title`}>¿Cómo nos has conocido?</h2>{surveyContent}</>}
  </section>;
}

export function PostOrderAttributionSurvey({ expectedOrderId, order, fulfillmentVerified, authenticated, city, zone }: CustomerMarketingLocation & { expectedOrderId: string; order: { id: string } | null | undefined; fulfillmentVerified: boolean; authenticated: boolean }) {
  const context = postOrderSurveyContext(expectedOrderId, order, fulfillmentVerified, authenticated);
  if (!context) return null;
  return <AttributionSurvey key={`${expectedOrderId}:${authenticated}`} placement="post-order" {...context} city={city} zone={zone} />;
}

export function CustomerNewsletter({ city, zone }: CustomerMarketingLocation) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const { sending, error, receipt, submit } = useMarketingSubmission();
  return <section className="customer-newsletter" data-customer-newsletter aria-labelledby={`${id}-title`}>
    <div><h2 id={`${id}-title`}>{CUSTOMER_NEWSLETTER_COPY}</h2><p className="customer-marketing-note">El alta necesita confirmación por email en 48 h. Puedes darte de baja desde el enlace de ese correo o escribir a <a href="mailto:support@pikidelivery.com">support@pikidelivery.com</a>.</p></div>
    {receipt ? <div><p className="customer-marketing-note">Solicitud recibida</p><SubmissionFeedback id={`${id}-feedback`} error="" receipt={receipt} /></div> : <form aria-label="Suscripción al Club PIKI" onSubmit={event => { event.preventDefault(); void submit(signal => submitCustomerNewsletter(email, consent, { city, zone }, signal)); }} aria-busy={sending}>
      <fieldset disabled={sending}>
        <div className="customer-newsletter-fields"><label htmlFor={`${id}-email`}><span className="sr-only">Correo electrónico</span><input id={`${id}-email`} name="email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} placeholder="Tu correo electrónico" aria-describedby={error ? `${id}-feedback` : undefined} /></label><button type="submit">{sending ? "Enviando…" : "Suscribirme"}</button></div>
        <label className="customer-newsletter-consent"><input name="consent" type="checkbox" required checked={consent} onChange={event => setConsent(event.target.checked)} /><span>He leído y acepto la <a href="/legal/privacidad" target="_blank" rel="noopener noreferrer">política de privacidad</a> y consiento recibir por email cupones y novedades del Club PIKI. Aceptar cookies no me suscribe.</span></label>
      </fieldset>
      <SubmissionFeedback id={`${id}-feedback`} error={error} receipt="" />
    </form>}
  </section>;
}

export function CustomerMarketingFaqs() {
  return <section className="customer-marketing-faqs" aria-labelledby="customer-faq-title" data-customer-faqs>
    <h2 id="customer-faq-title">Lo que conviene saber</h2>
    {CUSTOMER_MARKETING_FAQS.map(faq => <details key={faq.question}><summary>{faq.question}</summary><p>{faq.answer}</p></details>)}
  </section>;
}

export function CustomerMarketingFooter({ city, zone }: CustomerMarketingLocation) {
  return <div className="customer-marketing-footer" data-customer-marketing>
    <div className="customer-marketing-inner"><CustomerMarketingFaqs /><AttributionSurvey city={city} zone={zone} /><CustomerNewsletter city={city} zone={zone} /></div>
  </div>;
}

export function CustomerHelpLink() {
  return <a className="customer-help-link" href="tel:+34634038662" aria-label="Llamar a Soporte PIKI, 634 038 662"><span aria-hidden="true">?</span> Ayuda</a>;
}
