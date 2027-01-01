import { ArrowRight, Bike, MapPin, Store, Utensils } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useEffect } from "react";

/** SPA navigation must use the same request-time document as a direct visit.
 * The server document contains no SPA bundle, so this cannot create a reload loop.
 */
export function LiveLocalSeoPage() {
  const [location] = useLocation();
  useEffect(() => { window.location.replace(`${window.location.pathname}${window.location.search}${window.location.hash}`); }, [location]);
  return <main className="grid min-h-screen place-items-center bg-[#fffdf5] p-6 text-center"><p>Consultando restaurantes y cartas actuales… <a href={location} className="underline">Abrir página</a></p></main>;
}

/** Expansion capture pages are static server documents (vercel.json), not
 * catalogue SSR. SPA navigation reloads the same document a direct visit
 * serves, so the honest "próximamente" copy is what the user always sees.
 */
export function ExpansionSeoPage(_props: { page: string }) {
  const [location] = useLocation();
  useEffect(() => { window.location.replace(`${window.location.pathname}${window.location.search}${window.location.hash}`); }, [location]);
  return <main className="grid min-h-screen place-items-center bg-[#fffdf5] p-6 text-center"><p>Abriendo la página de PIKI… <a href={location} className="underline">Abrir página</a></p></main>;
}

type PageKey = "food" | "pizza" | "pickup" | "restaurants" | "riders" | "partners" | "coverage" | "canals" | "alberic" | "algemesi";

type LocalPage = {
  eyebrow: string;
  title: string;
  description: string;
  sections: Array<{ title: string; body: string }>;
  primaryHref: string;
  primaryLabel: string;
};

const pages: Record<PageKey, LocalPage> = {
  food: {
    eyebrow: "Piki: Comida a domicilio · Xàtiva",
    title: "Comida a domicilio en Xàtiva",
    description: "Comida a domicilio en Xàtiva con restaurantes locales, horarios actualizados y reparto en el casco urbano.",
    sections: [
      { title: "Restaurantes locales y horarios", body: "Consulta restaurantes de Xàtiva, sus cartas y los horarios que aparecen activos para tu dirección. La disponibilidad puede cambiar según el establecimiento y el momento." },
      { title: "Repartimos en el casco urbano de Xàtiva", body: "Repartimos en el casco urbano de Xàtiva. Escribe tu calle y número y comprueba si llegamos a tu puerta." },
      { title: "Tarifa y tiempo de entrega", body: "Esta semana de promoción el envío puede aparecer gratis si tu dirección y comercio cumplen las condiciones de la campaña; el importe final siempre se confirma en la cesta. El tiempo estimado se muestra según restaurante, horario y disponibilidad de riders." },
    ],
    primaryHref: "/",
    primaryLabel: "Consultar opciones disponibles",
  },
  pizza: {
    eyebrow: "Pizza a domicilio · Xàtiva",
    title: "Pizza para llevar y a domicilio en Xàtiva",
    description: "Consulta las opciones de pizza para llevar o pedir a domicilio que PIKI muestra para tu dirección en Xàtiva.",
    sections: [
      { title: "Pide pizza según tu dirección", body: "Introduce tu calle y número para comprobar qué restaurantes, cartas, horarios y opciones de entrega aparecen disponibles para tu zona de Xàtiva." },
      { title: "Para llevar o recibir en casa", body: "La modalidad disponible, el tiempo estimado, el importe mínimo y la tarifa pueden variar según el establecimiento y el momento. Revisa siempre las condiciones antes de confirmar." },
      { title: "Carta y disponibilidad actualizadas", body: "PIKI muestra la información operativa que recibe de cada comercio. Los productos, precios y horarios pueden cambiar y la aplicación es la referencia válida al hacer el pedido." },
    ],
    primaryHref: "/",
    primaryLabel: "Ver opciones de pizza disponibles",
  },
  pickup: {
    eyebrow: "Comida para recoger · Xàtiva",
    title: "Comida para recoger en Xàtiva",
    description: "Busca restaurantes de Xàtiva con opción de recoger el pedido y consulta sus horarios y condiciones en PIKI.",
    sections: [
      { title: "Recogida según cada restaurante", body: "La opción de recoger depende de cada partner. Consulta la ficha del restaurante y confirma que la modalidad esté disponible antes de desplazarte." },
      { title: "Pizza para llevar", body: "Si buscas pizza para llevar en Xàtiva, revisa las cartas, horarios y condiciones de los restaurantes que aparecen activos en PIKI." },
      { title: "Información actualizada", body: "Los productos, precios, horarios y modalidades pueden cambiar. La información visible en la ficha y el paso de pago es la referencia válida para tu pedido." },
    ],
    primaryHref: "/?category=pizza#restaurantes",
    primaryLabel: "Ver pizza para llevar y a domicilio",
  },
  restaurants: {
    eyebrow: "Para comercios · Xàtiva",
    title: "Restaurantes con delivery en Xàtiva",
    description: "PIKI ayuda a los restaurantes y comercios locales interesados en mostrar su oferta a clientes de Xàtiva.",
    sections: [
      { title: "Solicita información para tu negocio", body: "Los comercios pueden enviar una solicitud inicial para que el equipo responsable revise los datos del establecimiento, la zona de servicio y las condiciones de incorporación." },
      { title: "Información clara antes del alta", body: "La solicitud no supone una activación automática. El equipo comercial confirma las condiciones, el catálogo y el flujo operativo antes de que un establecimiento aparezca disponible para clientes." },
      { title: "Presencia local", body: "Una carta actualizada, imágenes propias y horarios operativos fiables ayudan a que los clientes conozcan mejor cada comercio antes de hacer un pedido." },
    ],
    primaryHref: "/unete#partners",
    primaryLabel: "Solicitar información para mi negocio",
  },
  riders: {
    eyebrow: "PIKI Riders · Xàtiva",
    title: "Trabajar como rider en Xàtiva",
    description: "Envía tu solicitud para repartir con PIKI y el equipo Fleet revisará tu documentación, vehículo y disponibilidad.",
    sections: [
      { title: "Proceso de solicitud", body: "Las personas interesadas pueden compartir sus datos de contacto, municipio, vehículo y disponibilidad. Para completar el expediente se solicita la documentación necesaria para operar de forma segura." },
      { title: "Revisión antes de activar", body: "Cada solicitud es revisada por el equipo correspondiente. Enviar el formulario no garantiza el alta ni la asignación de pedidos." },
      { title: "Operación local", body: "PIKI desarrolla su operación con Xàtiva como municipio de referencia. La necesidad de riders y las zonas atendidas pueden variar según la actividad real." },
    ],
    primaryHref: "/unete#riders",
    primaryLabel: "Solicitar alta como rider",
  },
  partners: {
    eyebrow: "Partners PIKI · Xàtiva",
    title: "Hazte partner de delivery en Xàtiva",
    description: "Los restaurantes y comercios de Xàtiva pueden solicitar información para valorar su incorporación a Piki: Comida a domicilio.",
    sections: [
      { title: "Cuéntanos sobre tu establecimiento", body: "Indica el nombre del comercio, una persona de contacto, teléfono y dirección. El equipo de zona utiliza esos datos solo para revisar la oportunidad y explicar los siguientes pasos." },
      { title: "Preparación del catálogo", body: "Antes de activar un local, se revisan datos, carta, disponibilidad y condiciones operativas. No se publica un establecimiento sin validación previa." },
      { title: "Una red de proximidad", body: "La propuesta de PIKI se centra en facilitar el acceso a la oferta local de comida y productos, respetando la disponibilidad real de cada negocio." },
    ],
    primaryHref: "/unete#partners",
    primaryLabel: "Enviar solicitud de partner",
  },
  coverage: {
    eyebrow: "Zonas de servicio · PIKI",
    title: "Cobertura de Piki: Comida a domicilio",
    description: "Consulta cómo comprobar si Piki: Comida a domicilio puede atender tu dirección en Xàtiva y municipios cercanos.",
    sections: [
      { title: "Xàtiva como zona de referencia", body: "PIKI opera con Xàtiva como municipio de referencia. La aplicación consulta la dirección concreta para mostrar una oferta adaptada a la zona." },
      { title: "Municipios cercanos", body: "La información pública de PIKI menciona Canals, El Genovés, La Llosa de Ranes y Novetlè. Estas menciones no garantizan atención permanente: confirma siempre la dirección en la aplicación." },
      { title: "Disponibilidad actual", body: "La actividad de los comercios, riders, horarios y condiciones de entrega puede cambiar. La información que aparece en PIKI en el momento de pedir es la referencia válida." },
    ],
    primaryHref: "/",
    primaryLabel: "Comprobar mi dirección",
  },
  canals: {
    eyebrow: "Piki: Comida a domicilio · Canals",
    title: "Comida a domicilio en Canals",
    description: "Consulta si PIKI muestra restaurantes y reparto disponibles para una dirección concreta de Canals.",
    sections: [
      { title: "Comprueba tu dirección", body: "La cobertura se valida con la dirección completa. Introduce calle y número para consultar la oferta que PIKI muestre en ese momento." },
      { title: "Información local y transparente", body: "Los restaurantes, horarios, tarifas y tiempos pueden cambiar. Revisa siempre la información visible antes de confirmar un pedido." },
      { title: "Una zona cercana a Xàtiva", body: "Canals forma parte de la estrategia de expansión local de PIKI. Esta página no garantiza disponibilidad permanente ni activación de todos los comercios." },
    ],
    primaryHref: "/",
    primaryLabel: "Comprobar mi dirección",
  },
  alberic: {
    eyebrow: "Piki: Comida a domicilio · Alberic",
    title: "Comida a domicilio en Alberic",
    description: "Consulta si PIKI muestra opciones de comida y reparto para una dirección concreta de Alberic.",
    sections: [
      { title: "Consulta la cobertura real", body: "Introduce la dirección completa en PIKI para comprobar qué opciones aparecen disponibles para ese punto y momento." },
      { title: "Antes de confirmar", body: "Revisa restaurante, carta, precio total, tarifa y tiempo estimado en el paso de pago. La disponibilidad puede variar según la operación." },
      { title: "Expansión responsable", body: "Alberic es una localidad objetivo de expansión local. La mención de esta zona no equivale a una promesa de reparto activo." },
    ],
    primaryHref: "/",
    primaryLabel: "Comprobar mi dirección",
  },
  algemesi: {
    eyebrow: "Piki: Comida a domicilio · Algemesí",
    title: "Comida a domicilio en Algemesí",
    description: "PIKI prepara la llegada de Kazoku a Algemesí. Consulta la ficha y comprueba la oferta disponible para tu dirección cuando la sede esté operativa.",
    sections: [
      { title: "Kazoku Algemesí", body: "La sede de Kazoku en Algemesí está en preparación. La carta, los precios y la disponibilidad aparecerán únicamente cuando el catálogo central publique la ficha activa del partner." },
      { title: "Comprueba tu dirección", body: "Introduce la dirección completa en PIKI para consultar qué comercios, productos y modalidades aparecen disponibles para tu zona en cada momento." },
      { title: "Pedidos con información real", body: "PIKI no crea pedidos con una ficha pendiente ni muestra productos inventados. La pantalla de cliente habilitará el carrito y el paso de pago cuando Kazoku Algemesí esté publicado como pedido disponible." },
    ],
    primaryHref: "/",
    primaryLabel: "Consultar disponibilidad en PIKI",
  },
};

export function LocalSeoPage({ page }: { page: PageKey }) {
  const content = pages[page];
  const icon = page === "riders" ? Bike : page === "restaurants" || page === "partners" ? Store : page === "coverage" || page === "canals" || page === "alberic" || page === "algemesi" ? MapPin : Utensils;
  const Icon = icon;

  return (
    <main className="min-h-screen bg-[#fffdf5] text-[#171715]">
      <header className="border-b border-[#eee3d8] bg-[#fffdf5]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <Link href="/" className="font-display text-2xl font-black tracking-[-.06em]" aria-label="Piki: Comida a domicilio, inicio">PIKI<span className="text-[#dc5c35]">.</span></Link>
          <nav className="flex items-center gap-4 text-sm font-bold text-[#56635a]" aria-label="Navegación principal">
            <Link href="/comida-a-domicilio-xativa" className="hover:text-[#171715]">Comida a domicilio</Link>
            <Link href="/comida-para-recoger-xativa" className="hover:text-[#171715]">Para recoger</Link>
            <Link href="/noticias" className="hover:text-[#171715]">Noticias</Link>
            <Link href="/unete" className="hover:text-[#171715]">Únete a PIKI</Link>
          </nav>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-5 pb-10 pt-16 sm:pt-24">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#fff4be] px-3 py-1.5 text-xs font-black uppercase tracking-[.15em] text-[#5f5521]"><Icon className="h-3.5 w-3.5" />{content.eyebrow}</div>
          <h1 className="mt-6 font-display text-5xl font-semibold leading-[.95] tracking-[-.07em] sm:text-7xl">{content.title}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#59675e]">{content.description}</p>
          <Link href={content.primaryHref} className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#171715] px-5 py-3 text-sm font-extrabold text-[#ffd72e] transition hover:bg-black">{content.primaryLabel}<ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-5 px-5 pb-16 md:grid-cols-3">
        {content.sections.map((section) => <article key={section.title} className="rounded-[1.5rem] border border-[#eadfd4] bg-white p-6 shadow-[0_6px_18px_rgba(48,40,28,.04)]"><h2 className="font-display text-2xl font-semibold tracking-[-.04em]">{section.title}</h2><p className="mt-3 text-sm leading-relaxed text-[#637166]">{section.body}</p></article>)}
      </section>
      {(page === "food" || page === "pizza" || page === "pickup" || page === "coverage" || page === "canals" || page === "alberic" || page === "algemesi") && <section className="mx-auto max-w-6xl px-5 pb-16"><div className="rounded-[1.5rem] bg-[#fff4be] p-6 sm:p-8"><p className="text-xs font-black uppercase tracking-[.16em] text-[#8d6d00]">Preguntas frecuentes</p><h2 className="mt-2 font-display text-3xl font-semibold tracking-[-.05em]">Sobre la oferta local de PIKI</h2><div className="mt-6 grid gap-5 md:grid-cols-3"><div><h3 className="font-bold">¿PIKI reparte en todo Xàtiva?</h3><p className="mt-2 text-sm leading-relaxed text-[#665f35]">Repartimos en el casco urbano de Xàtiva. Escribe tu calle y número y comprueba si llegamos a tu puerta.</p></div><div><h3 className="font-bold">¿Cuánto cuesta el envío?</h3><p className="mt-2 text-sm leading-relaxed text-[#665f35]">Durante la promoción, el envío gratis se aplica solo cuando la cotización confirma que tu dirección y comercio son elegibles. Compruébalo en la cesta.</p></div><div><h3 className="font-bold">¿Cuánto tarda y puedo recoger?</h3><p className="mt-2 text-sm leading-relaxed text-[#665f35]">El tiempo aparece según restaurante y disponibilidad. La recogida solo está disponible cuando el partner la ofrece.</p></div></div></div></section>}
      <section className="border-y border-[#eee2d6] bg-[#f7f1e7] px-5 py-12">
        <div className="mx-auto max-w-6xl"><p className="text-xs font-black uppercase tracking-[.16em] text-[#b95231]">Enlaces útiles</p><div className="mt-4 flex flex-wrap gap-3 text-sm font-bold"><Link href="/comida-a-domicilio-xativa" className="rounded-full bg-white px-4 py-2 hover:bg-[#fff4be]">Comida a domicilio en Xàtiva</Link><Link href="/?category=pizza#restaurantes" className="rounded-full bg-white px-4 py-2 hover:bg-[#fff4be]">Pizza a domicilio en Xàtiva</Link><Link href="/comida-para-recoger-xativa" className="rounded-full bg-white px-4 py-2 hover:bg-[#fff4be]">Comida para recoger</Link><Link href="/comida-a-domicilio-canals" className="rounded-full bg-white px-4 py-2 hover:bg-[#fff4be]">Comida a domicilio en Canals</Link><Link href="/restaurantes-a-domicilio-xativa" className="rounded-full bg-white px-4 py-2 hover:bg-[#fff4be]">Restaurantes y comercios</Link><Link href="/trabajo-rider-xativa" className="rounded-full bg-white px-4 py-2 hover:bg-[#fff4be]">Trabajar como rider</Link><Link href="/cobertura" className="rounded-full bg-white px-4 py-2 hover:bg-[#fff4be]">Cobertura</Link><Link href="/noticias" className="rounded-full bg-white px-4 py-2 hover:bg-[#fff4be]">Noticias PIKI</Link></div></div>
      </section>
      <footer className="px-5 py-10"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 text-sm text-[#66736a]"><span>Piki: Comida a domicilio · Xàtiva, Valencia</span><div className="flex gap-4"><Link href="/noticias" className="font-bold text-[#171715]">Noticias PIKI</Link><Link href="/" className="font-bold text-[#171715]">Web oficial</Link></div></div></footer>
    </main>
  );
}
