import { useEffect } from "react";
import { WELCOME_PROMOTION_HELP } from "@shared/publicWelcomePromotion";

export default function WelcomeConditions() {
  useEffect(() => {
    document.title = "BIENVENIDA retirada | PIKI Delivery";
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) description.content = WELCOME_PROMOTION_HELP;
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.href = "https://pikidelivery.com/condiciones-bienvenida";
  }, []);
  return <div className="min-h-screen bg-[#fffaf6] text-[#171715]">
    <header className="border-b border-[#ffe0d3] bg-white px-5 py-4"><a href="/" className="text-2xl font-black tracking-tight" aria-label="Volver a PIKI">PIKI.</a></header>
    <main className="mx-auto max-w-3xl px-5 py-10 sm:py-16" data-welcome-conditions>
      <p className="text-xs font-bold uppercase tracking-wider text-[#bc452c]">PIKI · Promoción retirada</p>
      <h1 className="mt-3 text-3xl font-black leading-tight sm:text-5xl">BIENVENIDA ya no está disponible</h1>
      <p role="status" className="mt-5 text-base leading-7 text-[#526052]">{WELCOME_PROMOTION_HELP}</p>
      <section className="mt-8 rounded-2xl border border-[#eadfd4] bg-white p-5 sm:p-6"><h2 className="text-xl font-extrabold">Revisa el importe antes de pagar</h2><p className="mt-3 leading-7 text-[#526052]">Solo se aplican los descuentos confirmados por PIKI en la cotización de tu pedido. No necesitas crear una cuenta para explorar los restaurantes o comprar como invitado.</p></section>
      <a href="/#restaurantes" className="mt-8 inline-block rounded-full bg-[#df4e2e] px-6 py-3 font-extrabold text-white">Volver a restaurantes</a>
      <a href="tel:+34634038662" className="ml-4 inline-block font-bold underline">Ayuda PIKI · 634 038 662</a>
    </main>
    <footer className="border-t border-[#eadfd4] px-5 py-6 text-center text-sm"><a href="/legal/terminos" className="underline">Condiciones generales</a> · <a href="/legal/privacidad" className="underline">Privacidad</a></footer>
  </div>;
}
