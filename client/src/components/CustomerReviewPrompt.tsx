import { useEffect, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";

const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
const restaurantTags = ["Muy bueno", "Caliente", "Buena cantidad"];
const riderTags = ["Puntual", "Amable", "Entrega perfecta"];
type PendingReview = { orderId: string; publicCode?: string | null; restaurant?: { name?: string | null } | null; rider?: { name?: string | null } | null };

export default function CustomerReviewPrompt() {
  const { isAuthenticated } = useAuth();
  const [pending, setPending] = useState<PendingReview[]>([]);
  const [restaurantRating, setRestaurantRating] = useState(0);
  const [riderRating, setRiderRating] = useState(0);
  const [riderThumb, setRiderThumb] = useState<"up" | "down" | null>(null);
  const [selectedRestaurantTags, setSelectedRestaurantTags] = useState<string[]>([]);
  const [selectedRiderTags, setSelectedRiderTags] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [deferred, setDeferred] = useState(false);
  const current = pending[0];

  useEffect(() => {
    if (!isAuthenticated) { setPending([]); setDeferred(false); return; }
    const controller = new AbortController();
    fetch(`${API_URL}/api/v1/customer/reviews/pending`, { credentials: "include", headers: { Accept: "application/json" }, cache: "no-store", signal: controller.signal })
      .then(response => response.ok ? response.json() : null).then(payload => { setPending(Array.isArray(payload?.reviews) ? payload.reviews : []); setDeferred(false); }).catch(() => undefined);
    return () => controller.abort();
  }, [isAuthenticated]);

  if (!current || deferred) return null;
  const dismiss = () => { if (!sending) setDeferred(true); };
  const toggle = (value: string, setter: (values: string[]) => void, values: string[]) => setter(values.includes(value) ? values.filter(item => item !== value) : [...values, value]);
  const submit = async () => {
    if (!restaurantRating || (!riderRating && !riderThumb)) { setError("Selecciona una valoración para el comercio y el rider."); return; }
    setSending(true); setError("");
    try {
      const response = await fetch(`${API_URL}/api/v1/customer/reviews`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ orderId: current.orderId, restaurantRating, restaurantTags: selectedRestaurantTags, riderRating: riderRating || null, riderThumb, riderTags: selectedRiderTags }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.message || "No se pudo guardar la valoración.");
      setPending(values => values.slice(1)); setRestaurantRating(0); setRiderRating(0); setRiderThumb(null); setSelectedRestaurantTags([]); setSelectedRiderTags([]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo guardar la valoración."); }
    finally { setSending(false); }
  };
  const stars = (value: number, setValue: (value: number) => void) => <div className="flex gap-1" role="radiogroup" aria-label="Valoración de 1 a 5 estrellas">{[1, 2, 3, 4, 5].map(star => <button key={star} type="button" onClick={() => setValue(star)} className={`text-3xl leading-none ${star <= value ? "text-[#f5aa31]" : "text-[#d9d9d2]"}`} aria-label={`${star} estrellas`}>★</button>)}</div>;
  return <div className="fixed inset-0 z-[100] grid place-items-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-labelledby="review-prompt-title">
    <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-[#fffdf5] p-6 shadow-2xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-[#6b766b]">Pedido {current.publicCode || "entregado"}</p>
          <h2 id="review-prompt-title" className="mt-2 text-2xl font-black text-[#171715]">¿Qué tal fue tu pedido?</h2>
        </div>
        <button type="button" onClick={dismiss} disabled={sending} aria-label="Cerrar y valorar más tarde" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#fff2ad] text-xl font-black text-[#6b5a00] transition hover:bg-[#ffd72e] disabled:opacity-50">×</button>
      </div>
      <p className="mt-1 text-sm text-[#59645b]">Tu opinión ayuda a mejorar PIKI.</p>
      <div className="mt-4" aria-label={`Valoración ${1} de ${pending.length}`}>
        <div className="flex items-center justify-between text-xs font-black text-[#68746a]"><span>Valoración pendiente</span><span>1 de {pending.length}</span></div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#e8e1d7]"><div className="h-full rounded-full bg-[#ef4a23] transition-all" style={{ width: `${Math.max(1, 100 / pending.length)}%` }} /></div>
      </div>
      <section className="mt-5"><h3 className="font-extrabold">{current.restaurant?.name || "Comercio"}</h3>{stars(restaurantRating, setRestaurantRating)}<div className="mt-2 flex flex-wrap gap-2">{restaurantTags.map(tag => <button key={tag} type="button" onClick={() => toggle(tag, setSelectedRestaurantTags, selectedRestaurantTags)} className={`rounded-full px-3 py-1.5 text-xs font-bold ring-1 ${selectedRestaurantTags.includes(tag) ? "bg-[#ffd72e] ring-[#ffd72e]" : "bg-white ring-[#e5ddd2]"}`}>{tag}</button>)}</div></section>
      <section className="mt-5 border-t border-[#e7dfd4] pt-5"><h3 className="font-extrabold">Rider {current.rider?.name || "PIKI"}</h3>{stars(riderRating, value => { setRiderRating(value); setRiderThumb(null); })}<div className="mt-2 flex gap-2"><button type="button" onClick={() => { setRiderThumb("up"); setRiderRating(0); }} className={`rounded-full px-4 py-2 text-sm font-bold ring-1 ${riderThumb === "up" ? "bg-[#c8f1df] ring-[#16856f]" : "bg-white ring-[#e5ddd2]"}`}>👍 Bien</button><button type="button" onClick={() => { setRiderThumb("down"); setRiderRating(0); }} className={`rounded-full px-4 py-2 text-sm font-bold ring-1 ${riderThumb === "down" ? "bg-[#ffe0d5] ring-[#bd4f2e]" : "bg-white ring-[#e5ddd2]"}`}>👎 Mejorable</button></div><div className="mt-2 flex flex-wrap gap-2">{riderTags.map(tag => <button key={tag} type="button" onClick={() => toggle(tag, setSelectedRiderTags, selectedRiderTags)} className={`rounded-full px-3 py-1.5 text-xs font-bold ring-1 ${selectedRiderTags.includes(tag) ? "bg-[#ffd72e] ring-[#ffd72e]" : "bg-white ring-[#e5ddd2]"}`}>{tag}</button>)}</div></section>
      {error && <p className="mt-4 text-sm font-bold text-[#bd4f2e]" role="alert">{error}</p>}
      <div className="mt-6 flex items-center gap-3">
        <button type="button" onClick={dismiss} disabled={sending} className="rounded-2xl bg-[#fff2ad] px-4 py-3 text-sm font-black text-[#6b5a00] ring-1 ring-[#f0d96b] transition hover:bg-[#ffd72e] disabled:opacity-50">Ahora no</button>
        <button type="button" onClick={() => void submit()} disabled={sending} className="flex-1 rounded-2xl bg-[#171715] px-4 py-3 font-black text-white disabled:opacity-50">{sending ? "Guardando…" : "Enviar valoración"}</button>
      </div>
      <p className="mt-3 text-center text-xs text-[#8a5a35]">Puedes valorarlo más tarde desde tu cuenta.</p>
    </div>
  </div>;
}
