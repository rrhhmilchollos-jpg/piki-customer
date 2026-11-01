import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, BadgeCheck, Check, Clock, Crown, Flame, Lock, Wallet } from "lucide-react";
import { Link } from "wouter";
import {
  BADGE_CATALOG,
  fetchEngagement,
  fetchPass,
  fetchWheelState,
  formatEuros,
  openPassPortal,
  remainingLabel,
  startPassCheckout,
  type Engagement,
  type PassPayload,
  type WheelState,
} from "@/lib/pikiClub";
import { PikiWheel } from "@/components/PikiWheel";

/**
 * PIKI Club hub: wallet with the 48-hour countdown, daily streak, loyalty
 * badges, the post-order wheel and the PIKI Pass with net savings.
 */
export default function PikiClub() {
  const [wheel, setWheel] = useState<WheelState | null>(null);
  const [engagement, setEngagement] = useState<Engagement | null>(null);
  const [pass, setPass] = useState<PassPayload | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    const results = await Promise.allSettled([fetchWheelState(), fetchEngagement(), fetchPass()]);
    if (results[0].status === "fulfilled") setWheel(results[0].value);
    if (results[1].status === "fulfilled") setEngagement(results[1].value);
    if (results[2].status === "fulfilled") setPass(results[2].value);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const subscribe = async (mode: "subscription" | "one_off") => {
    setBusy(mode);
    setNotice(null);
    try {
      const { checkoutUrl } = await startPassCheckout("monthly", mode);
      if (checkoutUrl) window.location.href = checkoutUrl;
    } catch {
      setNotice("No se ha podido abrir el pago del PIKI Pass. Inténtalo en unos minutos.");
    } finally {
      setBusy(null);
    }
  };

  const manage = async () => {
    setBusy("portal");
    setNotice(null);
    try {
      const { url } = await openPassPortal();
      if (url) window.location.href = url;
    } catch {
      setNotice("Todavía no hay una suscripción activa que gestionar.");
    } finally {
      setBusy(null);
    }
  };

  const streak = engagement?.streak;
  const earnedSlugs = new Set((engagement?.badges || []).map((badge) => badge.badgeSlug));
  const creditsCents = wheel?.creditsCents || 0;
  const creditsExpiresAt = wheel?.creditsExpiresAt || null;

  return (
    <main className="min-h-screen bg-[#fffdf5] pb-16">
      <header className="sticky top-0 z-20 border-b border-[#efe6d8] bg-[#fffdf5]/95 px-5 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm font-extrabold text-[#16856f]"><ArrowLeft className="h-4 w-4" /> Volver a PIKI</Link>
          <span className="text-xs font-black uppercase tracking-[.18em] text-[#8b7110]">PIKI Club</span>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-5">
        <section className="mt-6 rounded-3xl bg-[#171715] p-6 text-white">
          <p className="text-[11px] font-black uppercase tracking-[.18em] text-[#FFD72E]">Tu monedero PIKI</p>
          <div className="mt-2 flex items-end gap-3">
            <p className="text-4xl font-black leading-none">{formatEuros(creditsCents)}</p>
            {creditsCents > 0 && (
              <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold">
                <Clock className="h-3 w-3" /> {remainingLabel(creditsExpiresAt, now)}
              </span>
            )}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-white/70">Se aplica automáticamente en tu próximo pedido. Cada premio caduca a las 48 horas.</p>
        </section>

        {wheel?.canSpin && wheel.order && (
          <section className="mt-6">
            <PikiWheel orderId={wheel.order.id} onFinished={() => void load()} />
          </section>
        )}

        <section className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#efe6d8] bg-white p-4">
            <p className="flex items-center gap-2 text-[11px] font-black uppercase text-[#8b7110]"><Flame className="h-3.5 w-3.5" /> Racha</p>
            <p className="mt-1 text-2xl font-black">{streak?.currentStreak || 0} <span className="text-sm font-bold text-[#69766c]">días</span></p>
            <p className="text-[11px] text-[#69766c]">Mejor racha: {streak?.longestStreak || 0}</p>
          </div>
          <div className="rounded-2xl border border-[#efe6d8] bg-white p-4">
            <p className="flex items-center gap-2 text-[11px] font-black uppercase text-[#16856f]"><BadgeCheck className="h-3.5 w-3.5" /> Pedidos</p>
            <p className="mt-1 text-2xl font-black">{streak?.completedOrders || 0}</p>
            <p className="text-[11px] text-[#69766c]">Cada 3 días seguidos, 3 € de regalo</p>
          </div>
          <div className="rounded-2xl border border-[#efe6d8] bg-white p-4">
            <p className="flex items-center gap-2 text-[11px] font-black uppercase text-[#8b7110]"><Wallet className="h-3.5 w-3.5" /> Ahorro Pass</p>
            <p className="mt-1 text-2xl font-black">{formatEuros(pass?.savings?.grossSavedCents || 0)}</p>
            <p className="text-[11px] text-[#69766c]">{pass?.active ? `Neto ${formatEuros(pass.savings.netSavedCents)}` : "Activa el Pass para ahorrar"}</p>
          </div>
        </section>

        <section className="mt-6 rounded-3xl border border-[#ffe28c] bg-[#fff8d9] p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-[11px] font-black uppercase text-[#8b7110]"><Crown className="h-4 w-4" /> PIKI Pass</p>
              <h2 className="mt-1 text-xl font-black">{pass?.active ? "Pass activo" : "Envíos gratis desde 10 €"}</h2>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-[#5c574f]">
                {pass?.active
                  ? pass.trialEndsAt && new Date(pass.trialEndsAt).getTime() > now
                    ? `Estás en los 30 días gratis. Después, ${formatEuros(pass.priceCents)}/mes.`
                    : `Se renueva por ${formatEuros(pass.priceCents)}/mes. Cancela cuando quieras.`
                  : `30 días gratis y después ${formatEuros(pass?.priceCents || 499)}/mes. Sin permanencia.`}
              </p>
            </div>
            {pass?.active ? <Check className="h-6 w-6 shrink-0 text-[#16856f]" /> : <Crown className="h-6 w-6 shrink-0 text-[#8b7110]" />}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {pass?.active ? (
              <>
                <button onClick={manage} disabled={busy === "portal"} className="rounded-xl bg-[#171715] px-4 py-2.5 text-xs font-black text-white disabled:opacity-60">Gestionar suscripción</button>
                <Link href="/" className="rounded-xl border border-[#171715] px-4 py-2.5 text-xs font-black">Pedir con envío gratis</Link>
              </>
            ) : (
              <>
                <button onClick={() => subscribe("subscription")} disabled={busy === "subscription"} className="rounded-xl bg-[#171715] px-4 py-2.5 text-xs font-black text-white disabled:opacity-60">
                  {busy === "subscription" ? "Abriendo pago…" : "Empezar 30 días gratis"}
                </button>
                <button onClick={() => subscribe("one_off")} disabled={busy === "one_off"} className="rounded-xl border border-[#171715] px-4 py-2.5 text-xs font-black disabled:opacity-60">
                  {busy === "one_off" ? "Abriendo pago…" : "Pagar 30 días sin suscripción"}
                </button>
              </>
            )}
          </div>
          {notice && <p className="mt-3 rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#a12b2b]">{notice}</p>}
        </section>

        <section className="mt-6">
          <h2 className="text-lg font-black">Tus logros</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {Object.entries(BADGE_CATALOG).map(([slug, badge]) => {
              const earned = earnedSlugs.has(slug);
              return (
                <div key={slug} className={`flex items-start gap-3 rounded-2xl border p-4 ${earned ? "border-[#cfe8dd] bg-white" : "border-[#efe6d8] bg-[#faf7f0] opacity-75"}`}>
                  <span className="text-2xl leading-none">{badge.emoji}</span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-sm font-black">{badge.name} {!earned && <Lock className="h-3 w-3 text-[#9a948a]" />}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#69766c]">{badge.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
