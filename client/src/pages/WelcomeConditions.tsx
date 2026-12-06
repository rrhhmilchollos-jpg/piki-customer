import { useEffect } from "react";
import conditions from "@shared/welcome-conditions.json";

export default function WelcomeConditions() {
  useEffect(() => {
    document.title = conditions.title;
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) description.content = conditions.description;
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.href = `https://pikidelivery.com${conditions.path}`;
  }, []);
  return <div className="min-h-screen bg-[#fffaf6] text-[#171715]">
    <header className="border-b border-[#ffe0d3] bg-white px-5 py-4"><a href="/" className="text-2xl font-black tracking-tight" aria-label="Volver a PIKI">PIKI.</a></header>
    <main className="mx-auto max-w-3xl px-5 py-10 sm:py-16" data-welcome-conditions>
      <p className="text-xs font-bold uppercase tracking-wider text-[#bc452c]">{conditions.eyebrow}</p>
      <h1 className="mt-3 text-3xl font-black leading-tight sm:text-5xl">{conditions.heading}</h1>
      <p className="mt-5 text-base leading-7 text-[#526052]">{conditions.lead}</p>
      <div className="mt-8 space-y-6">{conditions.sections.map(([title, text]) => <section key={title} className="rounded-2xl border border-[#eadfd4] bg-white p-5 sm:p-6"><h2 className="text-xl font-extrabold">{title}</h2><p className="mt-3 leading-7 text-[#526052]">{text}</p></section>)}</div>
      <a href={conditions.cta[1]} className="mt-8 inline-block rounded-full bg-[#df4e2e] px-6 py-3 font-extrabold text-white">{conditions.cta[0]}</a>
    </main>
    <footer className="border-t border-[#eadfd4] px-5 py-6 text-center text-sm"><a href="/legal/terminos" className="underline">Condiciones generales</a> · <a href="/legal/privacidad" className="underline">Privacidad</a></footer>
  </div>;
}
