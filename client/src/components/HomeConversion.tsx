import { ArrowRight, Bike, Gift, ReceiptText } from "lucide-react";
import type { Restaurant } from "../../../server/catalog";
import { HOME_PARTNER_DISCOVERY, homePartnerMatches } from "@shared/customerHomeContent";
import { hasPublishedOrderAvailability } from "@/lib/customerCardSignals";
import { customerCatalogueUnavailableLabel } from "@/lib/customerCatalogueView";
import { resolveRestaurantCoverImage } from "@/lib/restaurantMedia";
import { InstallAppBanner } from "./InstallAppBanner";

export function HomePartnerDiscovery({ restaurants, onOpen }: { restaurants: readonly Restaurant[]; onOpen: (restaurant: Restaurant) => void }) {
  return <section className="home-section home-discovery" aria-labelledby="home-favorites-title" data-home-partners>
    <div className="home-section-heading"><div><p className="home-eyebrow">La cena empieza aquí</p><h2 id="home-favorites-title">Antojos con nombre propio.</h2></div><span>Xàtiva & Algemesí</span></div>
    <p className="home-section-intro">Descubre tus favoritos. La carta y la disponibilidad se comprueban en tu zona, no en una foto.</p>
    <div className="home-partner-grid">{HOME_PARTNER_DISCOVERY.map((partner) => {
      const restaurant = restaurants.find(row => homePartnerMatches(row.name, partner.match));
      const asset = restaurant ? resolveRestaurantCoverImage(restaurant) : null;
      const customPhoto = asset?.source === "custom";
      const orderable = restaurant && hasPublishedOrderAvailability(restaurant);
      const content = <><div className="home-partner-photo"><img src={customPhoto ? asset.src : partner.image} alt={customPhoto ? asset.alt : `Foto ilustrativa de ${partner.cuisine.toLowerCase()}`} loading="lazy" decoding="async" width="900" height="600" />{!customPhoto && <span className="home-photo-caption">Foto ilustrativa</span>}<span className={`home-partner-state ${orderable ? "is-open" : ""}`}>{restaurant ? orderable ? "Admite pedidos · confirma dirección" : customerCatalogueUnavailableLabel(restaurant) : "Consulta disponibilidad"}</span></div><div className="home-partner-copy"><p>{partner.locality} <span>· {restaurant?.category || restaurant?.cuisine || partner.cuisine}</span></p><h3>{partner.name}</h3><div className="home-partner-bottom"><span>{restaurant ? "Ver carta y horario" : "Ver opciones en su localidad"}</span><ArrowRight size={18} aria-hidden="true" /></div></div></>;
      return <article key={partner.name} className="home-partner-card">{restaurant ? <button type="button" onClick={() => onOpen(restaurant)} aria-label={`Ver carta y disponibilidad de ${partner.name}`}>{content}</button> : <a href={partner.href} aria-label={`Consultar ${partner.name} en ${partner.locality}`}>{content}</a>}</article>;
    })}</div>
  </section>;
}

export function HomeWhyPiki() {
  return <section className="home-section home-why" aria-labelledby="home-why-title" data-home-seo>
    <div className="home-section-heading"><div><p className="home-eyebrow">Lo rico, sin complicarte</p><h2 id="home-why-title">¿Por qué pedir en PIKI?</h2></div><a href="/como-funciona">Así funciona <ArrowRight size={16} /></a></div>
    <div className="home-benefit-grid"><article><span className="home-benefit-icon"><ReceiptText /></span><h3>Tu total, bien claro.</h3><p>Productos, envío y tasas visibles antes de pagar. Comprueba envío con tu dirección y revisa el importe final.</p></article><article><span className="home-benefit-icon"><Gift /></span><h3>La promo que te corresponde.</h3><p>Consulta BIENVENIDA. El descuento aplicable se confirma al revisar el pedido, según tu cuenta, cesta y condiciones vigentes.</p></article><article><span className="home-benefit-icon"><Bike /></span><h3>Tu pedido, más cerca.</h3><p>Consulta el estado del pedido y el seguimiento disponible cuando el rider está en ruta. Delivery con atención local.</p></article></div>
  </section>;
}

export function HomeApp() {
  return <section id="app" className="home-section home-app-section" aria-labelledby="home-app-title"><div className="home-app-copy"><p className="home-eyebrow">Un antojo. Un toque.</p><h2 id="home-app-title">Tu próxima cena,<br />a mano.</h2><p>Añade PIKI a tu pantalla de inicio y vuelve a tus favoritos desde la app web.</p><a href="/como-funciona#app">Cómo instalar la app <ArrowRight size={16} /></a></div><div className="home-install"><span className="home-app-mark" aria-hidden="true">PIKI<span>.</span></span><InstallAppBanner service="delivery" /><p>Instalación desde el navegador. No necesitas descargar un archivo ni pasar por una tienda.</p></div></section>;
}
