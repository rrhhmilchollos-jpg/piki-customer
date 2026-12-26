import { ArrowRight, Bike, Gift, ReceiptText } from "lucide-react";

export const PIKI_CUSTOMER_GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=com.pikidelivery.customer";

export function GooglePlayBadge({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  return (
    <a
      href={PIKI_CUSTOMER_GOOGLE_PLAY_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Descargar Piki: Comida a domicilio en Google Play"
      className={`inline-flex items-center gap-2.5 rounded-xl border border-[#2a2a26] bg-[#171715] text-white shadow-sm transition hover:bg-[#262622] ${compact ? "px-4 py-2.5" : "px-5 py-3"} ${className}`.trim()}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className={compact ? "h-5 w-5 shrink-0" : "h-6 w-6 shrink-0"}>
        <path fill="#00D2FF" d="M3.6 2.3c-.3.3-.5.8-.5 1.4v16.6c0 .6.2 1.1.5 1.4l.1.1 9.3-9.3v-.2L3.7 2.2l-.1.1z" />
        <path fill="#FFD500" d="M16.1 15.5l-3.1-3.1v-.2l3.1-3.1.1.1 3.7 2.1c1.1.6 1.1 1.6 0 2.2l-3.7 2.1-.1-.1z" />
        <path fill="#FF3A44" d="M16.2 15.4L13 12.2 3.6 21.6c.4.4 1 .4 1.7 0l10.9-6.2z" />
        <path fill="#00F076" d="M16.2 8.6L5.3 2.4c-.7-.4-1.3-.4-1.7 0L13 11.8l3.2-3.2z" />
      </svg>
      <span className="flex flex-col text-left leading-none">
        <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-white/80">Disponible en</span>
        <span className={compact ? "mt-0.5 text-sm font-extrabold tracking-tight" : "mt-0.5 text-base font-extrabold tracking-tight"}>Google Play</span>
      </span>
    </a>
  );
}

export function HomeWhyPiki() {
  return <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8" aria-labelledby="home-why-title" data-home-seo>
    <div className="home-section-heading"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#f5a623]">Lo rico, sin complicarte</p><h2 id="home-why-title" className="text-2xl font-extrabold text-white">¿Por qué pedir en PIKI?</h2></div><a href="/como-funciona" className="inline-flex items-center gap-1 text-sm font-bold text-[#f5a623]">Así funciona <ArrowRight size={16} /></a></div>
    <div className="grid gap-3 sm:grid-cols-3"><article className="rounded-2xl border border-[#23262e] bg-[#12141a] p-5"><span className="text-[#f5a623]"><ReceiptText /></span><h3 className="mt-2 font-extrabold text-white">Tu total, bien claro.</h3><p className="mt-1 text-sm leading-relaxed text-[#a7adb8]">Productos, envío y tasas visibles antes de pagar. Comprueba envío con tu dirección y revisa el importe final.</p></article><article className="rounded-2xl border border-[#23262e] bg-[#12141a] p-5"><span className="text-[#f5a623]"><Gift /></span><h3 className="mt-2 font-extrabold text-white">Invita y gana vales.</h3><p className="mt-1 text-sm leading-relaxed text-[#a7adb8]">Comparte tu enlace personal: si tu amigo completa un primer pedido entregado de al menos 40 €, recibes 4 vales de 5 €.</p></article><article className="rounded-2xl border border-[#23262e] bg-[#12141a] p-5"><span className="text-[#f5a623]"><Bike /></span><h3 className="mt-2 font-extrabold text-white">Tu pedido, más cerca.</h3><p className="mt-1 text-sm leading-relaxed text-[#a7adb8]">Consulta el estado del pedido y el seguimiento disponible cuando el rider está en ruta. Delivery con atención local.</p></article></div>
  </section>;
}

export function HomeApp() {
  return (
    <section id="app" className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8" aria-labelledby="home-app-title">
      <div className="">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#f5a623]">Un antojo. Un toque.</p>
        <h2 id="home-app-title" className="text-2xl font-extrabold text-white">Tu próxima cena, a mano.</h2>
        <p className="mt-1 text-sm text-[#a7adb8]">Descarga la app oficial de Piki: Comida a domicilio en Android y sigue tus pedidos en tiempo real.</p>
        <div className="mt-4">
          <GooglePlayBadge />
        </div>
      </div>
      <div className="mt-4 flex items-center gap-4 rounded-2xl border border-[#23262e] bg-[#12141a] p-5">
        <span className="text-2xl font-black text-[#f5a623]" aria-hidden="true">PIKI<span>.</span></span>
        <GooglePlayBadge />
        <p>Descarga oficial desde Google Play Store para Android.</p>
      </div>
    </section>
  );
}
