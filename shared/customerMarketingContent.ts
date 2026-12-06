export const CUSTOMER_NEWSLETTER_COPY = "🎁 Únete al Club PIKI: recibe cupones descuento y nuevos restaurantes en tu zona";

export const CUSTOMER_ACQUISITION_CHANNELS = [
  { value: "google", label: "Google" },
  { value: "tiktok", label: "TikTok" },
  { value: "instagram", label: "Instagram" },
  { value: "youtube", label: "YouTube" },
  { value: "facebook", label: "Facebook" },
  { value: "friend_family", label: "Un amigo / Familiar" },
  { value: "rider_street", label: "Vi a un rider PIKI por la calle" },
  { value: "restaurant_poster", label: "Cartel en restaurante" },
  { value: "other", label: "Otro" },
] as const;

export type CustomerAcquisitionChannel = typeof CUSTOMER_ACQUISITION_CHANNELS[number]["value"];

export const CUSTOMER_MARKETING_FAQS = [
  { question: "¿Cómo uso el código BIENVENIDA?", answer: "Introduce BIENVENIDA al revisar el pedido. Su aplicación depende de tu cuenta, cesta y condiciones vigentes; comprueba el descuento en el resumen antes de confirmar. No se garantiza un importe ni envío gratis." },
  { question: "¿Cuánto tarda en llegar mi pedido?", answer: "Consulta el tiempo estimado publicado para el restaurante y tu dirección. Puede variar según preparación, horario y disponibilidad de riders; una estimación no es una hora de entrega garantizada." },
  { question: "¿Dónde veo el seguimiento GPS?", answer: "Abre el seguimiento de tu pedido desde Mis pedidos. Podrás consultar su estado y la ubicación del rider cuando el seguimiento esté disponible durante el reparto. Si aún no hay ubicación, no significa que el pedido esté entregado." },
  { question: "¿Cómo contacto con soporte?", answer: "Puedes llamar a Soporte PIKI al 634 038 662. Si tienes una cuenta, también puedes enviar y consultar una incidencia desde el centro de soporte de tu cuenta. Para un pedido, ten a mano su referencia." },
] as const;
