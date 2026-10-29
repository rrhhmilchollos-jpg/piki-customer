import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";

const API_URL = (import.meta.env.VITE_API_URL ?? "https://piki-api-37nr.onrender.com").replace(/\/$/, "");
type Module = { id: number; title: string; body: string };
type Question = { id: string; module: number; text: string; options: string[] };
type Enrollment = { id: string; name: string; email: string; status: string; score: number | null; passed: boolean; modulesViewed: number[]; certificate?: { status: string; serial?: string | null; issuer?: string | null } };

export default function PrlCoursePage() {
  const token = useMemo(() => new URLSearchParams(window.location.search).get("token") || "", []);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [notice, setNotice] = useState("Cargando tu expediente…");
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) { setNotice("Este enlace no contiene un acceso personal válido. Solicita a PIKI un nuevo enlace."); return; }
    void fetch(`${API_URL}/api/v1/public/prl/enrollments/${encodeURIComponent(token)}`)
      .then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.error || "PRL_ENROLLMENT_NOT_FOUND"); return body; })
      .then((body) => { setEnrollment(body.enrollment); setModules(body.modules || []); setQuestions(body.questions || []); setNotice("Lee todos los módulos y completa la evaluación."); })
      .catch(() => setNotice("No se ha podido abrir este expediente. El enlace puede haber caducado o no ser válido."));
  }, [token]);

  const viewModule = async (id: number) => {
    if (!token) return;
    const response = await fetch(`${API_URL}/api/v1/public/prl/enrollments/${encodeURIComponent(token)}/attendance`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ module: id }) });
    if (response.ok) setEnrollment((await response.json()).enrollment);
  };
  const submit = async () => {
    if (!token || questions.some((question) => answers[question.id] === undefined)) { setNotice("Responde todas las preguntas antes de enviar la evaluación."); return; }
    setBusy(true);
    try {
      const response = await fetch(`${API_URL}/api/v1/public/prl/enrollments/${encodeURIComponent(token)}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || body.error || "No se pudo guardar la evaluación");
      setEnrollment(body.enrollment); setSubmitted(true); setNotice(body.passed ? "Evaluación superada. El expediente queda pendiente de validación del servicio de prevención." : "Evaluación no superada. Revisa los módulos y solicita una nueva convocatoria a PIKI.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "No se pudo guardar la evaluación."); }
    finally { setBusy(false); }
  };

  return <main className="min-h-screen bg-[#fffdf5] text-[#171715]">
    <header className="border-b border-[#eee3d8] bg-[#fffdf5]"><div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5"><Link href="/" className="font-display text-2xl font-black tracking-[-.06em]">PIKI<span className="text-[#dc5c35]">.</span></Link><Link href="/unete" className="text-sm font-extrabold text-[#16856f]">Volver a Únete a PIKI</Link></div></header>
    <section className="mx-auto max-w-5xl px-5 pb-8 pt-14 sm:pt-20"><p className="text-xs font-black uppercase tracking-[.18em] text-[#dc5c35]">Expediente formativo · PRL</p><h1 className="mt-4 max-w-3xl font-display text-5xl font-semibold leading-[.95] tracking-[-.07em] sm:text-7xl">Formación preventiva para reparto seguro</h1><p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#59675e]">Curso interno de PIKI para conocer los riesgos básicos de la operativa de reparto. Tu enlace es personal y registra el inicio, los módulos consultados y la evaluación.</p><div className="mt-8 rounded-2xl border border-[#eadfd4] bg-[#fff4be] p-5 text-sm leading-relaxed"><strong>Importante:</strong> esta plataforma no sustituye la formación del artículo 19 de la Ley 31/1995 impartida o validada por el servicio de prevención de la empresa. La acreditación oficial solo se emitirá después de la validación del proveedor preventivo autorizado.</div>{notice && <p className="mt-5 rounded-xl border border-[#eadfd4] bg-white p-4 text-sm font-semibold" role="status">{notice}</p>}</section>
    {enrollment && <section className="mx-auto max-w-5xl px-5 pb-8"><div className="rounded-2xl border border-[#eadfd4] bg-white p-5 text-sm"><strong>Expediente de {enrollment.name}</strong><span className="ml-3 text-[#637166]">{enrollment.email}</span><div className="mt-3 flex flex-wrap gap-3 text-xs font-bold"><span>Módulos: {enrollment.modulesViewed.length}/{modules.length}</span><span>Estado: {enrollment.passed ? "Evaluación superada" : enrollment.status === "failed" ? "Pendiente de repetir" : "En curso"}</span>{enrollment.score !== null && <span>Resultado: {enrollment.score}%</span>}</div></div></section>}
    <section className="mx-auto grid max-w-5xl gap-5 px-5 pb-12 md:grid-cols-2">{modules.map((module) => <article key={module.id} onClick={() => void viewModule(module.id)} className={`cursor-pointer rounded-[1.5rem] border bg-white p-6 shadow-[0_6px_18px_rgba(48,40,28,.04)] ${enrollment?.modulesViewed.includes(module.id) ? "border-[#16856f]" : "border-[#eadfd4]"}`}><div className="flex items-center justify-between gap-3"><h2 className="font-display text-2xl font-semibold tracking-[-.04em]">{module.id}. {module.title}</h2>{enrollment?.modulesViewed.includes(module.id) && <span className="text-xs font-black text-[#16856f]">VISTO</span>}</div><p className="mt-3 leading-relaxed text-[#637166]">{module.body}</p></article>)}</section>
    {enrollment && <section className="mx-auto max-w-5xl px-5 pb-16"><div className="rounded-[1.5rem] bg-[#171715] p-6 text-white sm:p-8"><h2 className="font-display text-3xl font-semibold">Evaluación final</h2><p className="mt-3 leading-relaxed text-[#e5eadf]">Necesitas consultar los cuatro módulos y alcanzar al menos un 80%.</p><div className="mt-7 grid gap-5">{questions.map((question, index) => <fieldset key={question.id} className="rounded-2xl border border-white/15 bg-white/5 p-5"><legend className="font-bold">{index + 1}. {question.text}</legend><div className="mt-4 grid gap-2">{question.options.map((option, optionIndex) => <label key={option} className="flex cursor-pointer gap-3 rounded-xl border border-white/10 p-3 text-sm hover:bg-white/10"><input type="radio" name={question.id} checked={answers[question.id] === optionIndex} onChange={() => setAnswers((current) => ({ ...current, [question.id]: optionIndex }))} />{option}</label>)}</div></fieldset>)}</div><button type="button" onClick={() => void submit()} disabled={busy || submitted} className="mt-7 rounded-full bg-[#ffd72e] px-6 py-3 font-black text-[#171715] disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Guardando…" : submitted ? "Evaluación registrada" : "Enviar evaluación"}</button>{enrollment.certificate?.status === "provider_pending" && <p className="mt-5 rounded-xl bg-white/10 p-4 text-sm leading-relaxed">Has superado la evaluación. Tu expediente queda pendiente de validación por el servicio de prevención autorizado; hasta entonces no existe un certificado oficial emitido.</p>}{enrollment.certificate?.status === "issued" && <p className="mt-5 rounded-xl bg-[#d7f8c9] p-4 text-sm font-bold text-[#173b24]">Certificado validado por {enrollment.certificate.issuer}. Referencia: {enrollment.certificate.serial}</p>}</div></section>}
    <footer className="border-t border-[#eee3d8] px-5 py-8 text-center text-sm text-[#66736a]">PIKI Delivery · Formación preventiva · <Link href="/" className="font-bold text-[#171715]">pikidelivery.com</Link></footer>
  </main>;
}
