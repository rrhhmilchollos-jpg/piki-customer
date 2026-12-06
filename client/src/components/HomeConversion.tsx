import { ArrowRight, Bike, Gift, ReceiptText } from "lucide-react";
import { InstallAppBanner } from "./InstallAppBanner";

export function HomeWhyPiki() {
  return <section className="home-section home-why" aria-labelledby="home-why-title" data-home-seo>
    <div className="home-section-heading"><div><p className="home-eyebrow">Lo rico, sin complicarte</p><h2 id="home-why-title">¿Por qué pedir en PIKI?</h2></div><a href="/como-funciona">Así funciona <ArrowRight size={16} /></a></div>
    <div className="home-benefit-grid"><article><span className="home-benefit-icon"><ReceiptText /></span><h3>Tu total, bien claro.</h3><p>Productos, envío y tasas visibles antes de pagar. Comprueba envío con tu dirección y revisa el importe final.</p></article><article><span className="home-benefit-icon"><Gift /></span><h3>La promo que te corresponde.</h3><p>Consulta BIENVENIDA. El descuento aplicable se confirma al revisar el pedido, según tu cuenta, cesta y condiciones vigentes.</p></article><article><span className="home-benefit-icon"><Bike /></span><h3>Tu pedido, más cerca.</h3><p>Consulta el estado del pedido y el seguimiento disponible cuando el rider está en ruta. Delivery con atención local.</p></article></div>
  </section>;
}

export function HomeApp() {
  return <section id="app" className="home-section home-app-section" aria-labelledby="home-app-title"><div className="home-app-copy"><p className="home-eyebrow">Un antojo. Un toque.</p><h2 id="home-app-title">Tu próxima cena,<br />a mano.</h2><p>Añade PIKI a tu pantalla de inicio y vuelve a tus favoritos desde la app web.</p><a href="/como-funciona#app">Cómo instalar la app <ArrowRight size={16} /></a></div><div className="home-install"><span className="home-app-mark" aria-hidden="true">PIKI<span>.</span></span><InstallAppBanner service="delivery" /><p>Instalación desde el navegador. No necesitas descargar un archivo ni pasar por una tienda.</p></div></section>;
}
