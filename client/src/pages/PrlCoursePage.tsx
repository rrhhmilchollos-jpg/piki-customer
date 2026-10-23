import { Link } from "wouter";

const modules = [
  ["1. Seguridad antes de empezar", "Comprueba el vehículo, la batería, los frenos, las luces y el teléfono antes de iniciar la jornada. No salgas si detectas una avería que comprometa tu seguridad."],
  ["2. Circulación y reparto", "Respeta la normativa de tráfico, usa casco y elementos reflectantes cuando correspondan, y adapta la velocidad a la vía, la visibilidad y la carga."],
  ["3. Entrega segura", "Aparca sin bloquear pasos, confirma el pedido y protege los alimentos. No entregues mientras conduces ni uses el teléfono durante la marcha."],
  ["4. Incidentes y emergencias", "Ante un accidente o riesgo grave, ponte a salvo, llama al 112 cuando sea necesario y contacta con el soporte de PIKI. No continúes una operación insegura."],
];

export default function PrlCoursePage() {
  return <main className="min-h-screen bg-[#fffdf5] text-[#171715]">
    <header className="border-b border-[#eee3d8] bg-[#fffdf5]"><div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5"><Link href="/" className="font-display text-2xl font-black tracking-[-.06em]">PIKI<span className="text-[#dc5c35]">.</span></Link><Link href="/unete" className="text-sm font-extrabold text-[#16856f]">Volver a Únete a PIKI</Link></div></header>
    <section className="mx-auto max-w-5xl px-5 pb-8 pt-14 sm:pt-20"><p className="text-xs font-black uppercase tracking-[.18em] text-[#dc5c35]">Formación obligatoria · PRL</p><h1 className="mt-4 max-w-3xl font-display text-5xl font-semibold leading-[.95] tracking-[-.07em] sm:text-7xl">Prevención de Riesgos Laborales</h1><p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#59675e]">Curso breve de seguridad para las personas que colaboran con PIKI en reparto y operación de establecimientos. Lee todos los módulos antes de confirmar que has recibido la formación.</p><div className="mt-8 rounded-2xl border border-[#eadfd4] bg-[#fff4be] p-5 text-sm leading-relaxed"><strong>Importante:</strong> esta página informa sobre buenas prácticas básicas. Cumple siempre la normativa vigente, las instrucciones de tu empresa y las indicaciones de los servicios de emergencia.</div></section>
    <section className="mx-auto grid max-w-5xl gap-5 px-5 pb-12 md:grid-cols-2">{modules.map(([title, body]) => <article key={title} className="rounded-[1.5rem] border border-[#eadfd4] bg-white p-6 shadow-[0_6px_18px_rgba(48,40,28,.04)]"><h2 className="font-display text-2xl font-semibold tracking-[-.04em]">{title}</h2><p className="mt-3 leading-relaxed text-[#637166]">{body}</p></article>)}</section>
    <section className="mx-auto max-w-5xl px-5 pb-16"><div className="rounded-[1.5rem] bg-[#171715] p-6 text-white sm:p-8"><h2 className="font-display text-3xl font-semibold">¿Has leído el curso?</h2><p className="mt-3 max-w-2xl leading-relaxed text-[#e5eadf]">Cuando termines, responde al correo recibido indicando tu nombre y que has completado la formación PRL. El equipo PIKI registrará la confirmación en tu expediente.</p><a className="mt-6 inline-flex rounded-full bg-[#ffd72e] px-5 py-3 text-sm font-black text-[#171715]" href="mailto:rrhh@pikidelivery.com?subject=Confirmación%20curso%20PRL">Confirmar por email</a></div></section>
    <footer className="border-t border-[#eee3d8] px-5 py-8 text-center text-sm text-[#66736a]">PIKI Delivery · Formación PRL · <Link href="/" className="font-bold text-[#171715]">pikidelivery.com</Link></footer>
  </main>;
}
