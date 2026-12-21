import { useEffect } from "react";

const sections = [
  ["1. Organización, ámbito y participantes", "El Gran Sorteo Doble está organizado por PIKI Delivery. Pueden participar personas mayores de 18 años residentes en España que realicen pedidos en las zonas activas de Canals, Xàtiva y Algemesí a través de pikidelivery.com o de la app oficial PIKI Delivery."],
  ["2. Periodo de participación", "Del 22 de diciembre de 2026 a las 00:00 h al 22 de enero de 2027 a las 23:59 h, ambos inclusive. Todas las fechas y horas se refieren a la hora peninsular española (Europe/Madrid)."],
  ["3. Premios: 2 ganadores distintos", "1.º Premio: un iPhone Pro Max (último modelo disponible en España). 2.º Premio: una consola PlayStation 5. Los premios no son canjeables por dinero en efectivo. Un mismo participante no puede ganar ambos premios: si resulta elegido de nuevo, se extraerá un nuevo ganador para el 2.º premio."],
  ["4. +1 participación por pedido entregado", "Se suma automáticamente +1 participación verificada por cada pedido real completado y entregado (estado delivered) durante el periodo del sorteo. Los pedidos cancelados, devueltos o de prueba no suman participaciones. Cuantos más pedidos entregados realices, más posibilidades tienes de ganar."],
  ["5. +2 participaciones extra por cada amigo nuevo", "Por cada amigo o familiar nuevo que acceda desde tu enlace único de invitación (https://pikidelivery.com/?ref=TU_CODIGO), se registre con una cuenta nueva y complete su primer pedido entregado dentro del periodo del sorteo, recibirás +2 participaciones extra. Tu amigo suma +1 por su pedido. Se verifica automáticamente que no se trate de la misma cuenta, email ni teléfono. La bonificación por invitación se concede una sola vez por cada nuevo cliente referido que cumpla estos requisitos."],
  ["6. Resolución y publicación", "El sorteo se celebrará el 23 de enero de 2027 mediante extracción aleatoria verificada y certificada sobre el censo auditado de participaciones. La extracción será grabada en vídeo y publicada en las redes sociales oficiales de PIKI Delivery. Se contactará directamente con los 2 ganadores por teléfono y correo electrónico. Si un ganador no responde en 7 días naturales desde el contacto, su premio se asignará a un suplente."],
  ["7. Condiciones legales y fiscalidad en España", "La participación implica la aceptación de estas bases y la comprobación de los requisitos de participación y de las participaciones verificadas. Los premios quedan sujetos a la fiscalidad aplicable conforme a la normativa española vigente; PIKI Delivery y los ganadores cumplirán las obligaciones fiscales que legalmente les correspondan."],
  ["8. Protección de datos (RGPD / LOPDGDD)", "PIKI Delivery es responsable del tratamiento de los datos personales utilizados para gestionar el sorteo y la entrega de los premios, exclusivamente para dichas finalidades, con arreglo al RGPD y a la LOPDGDD. La base jurídica es la gestión de la participación conforme a estas bases y el cumplimiento de las obligaciones legales aplicables. Los datos se conservarán durante la gestión del sorteo y los plazos legales exigibles; solo se comunicarán cuando sea necesario para entregar los premios o cumplir obligaciones legales. Puedes ejercer tus derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a administracion@pikidelivery.com, así como presentar una reclamación ante la Agencia Española de Protección de Datos (AEPD)."],
];

export default function BasesSorteo() {
  useEffect(() => {
    document.title = "Bases Legales — Gran Sorteo Doble PIKI Delivery";
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) description.content = "Bases del Gran Sorteo Doble PIKI Delivery: iPhone Pro Max y PlayStation 5. Del 22 de diciembre de 2026 al 22 de enero de 2027.";
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.href = "https://pikidelivery.com/bases-sorteo";
  }, []);
  return <div className="min-h-screen bg-[#171715] text-[#fffaf6]">
    <header className="border-b border-white/10 px-5 py-4"><div className="mx-auto flex max-w-3xl items-center justify-between gap-4"><a href="/" className="text-2xl font-black tracking-tight" aria-label="Volver a PIKI">PIKI.</a><a href="/" className="text-sm font-bold text-[#ffb168]">← Volver</a></div></header>
    <main className="mx-auto max-w-3xl px-5 py-10 sm:py-16">
      <p className="text-xs font-bold uppercase tracking-wider text-[#ffb168]">PIKI Delivery · 2 premios, 2 ganadores</p>
      <h1 className="mt-3 text-3xl font-black leading-tight sm:text-5xl">Bases Legales — Gran Sorteo Doble PIKI Delivery</h1>
      <p className="mt-5 text-base leading-7 text-white/75">Cada pedido entregado suma. Invita a amigos y familiares para conseguir participaciones extra.</p>
      <div className="mt-8 space-y-6">{sections.map(([title, text]) => <section key={title} className="rounded-2xl border border-white/15 bg-white/5 p-5 sm:p-6"><h2 className="text-xl font-extrabold">{title}</h2><p className="mt-3 break-words leading-7 text-white/80">{text}</p></section>)}</div>
      <div className="mt-8 flex flex-wrap items-center gap-5"><a href="/" className="inline-block rounded-full bg-[#df4e2e] px-6 py-3 font-extrabold text-white">Pedir ahora y participar →</a><a href="/?account=raffle#raffle-participations" className="text-sm font-bold text-[#ffb168] underline underline-offset-4">Ver mis participaciones en mi cuenta</a></div>
      <p className="mt-6 text-sm text-white/70">Contacto: <a href="mailto:administracion@pikidelivery.com" className="underline">administracion@pikidelivery.com</a></p>
    </main>
    <footer className="border-t border-white/10 px-5 py-6 text-center text-sm"><a href="/legal/terminos" className="underline">Condiciones generales</a> · <a href="/legal/privacidad" className="underline">Privacidad</a></footer>
  </div>;
}
