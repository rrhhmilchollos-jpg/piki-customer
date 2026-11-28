import { useEffect, useState } from "react";

const COOKIE_CONSENT_KEY = "piki-cookie-consent-v1";

export default function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      setVisible(!["accepted", "rejected"].includes(window.localStorage.getItem(COOKIE_CONSENT_KEY) || ""));
    } catch {
      setVisible(true);
    }
  }, []);

  const choose = (value: "accepted" | "rejected") => {
    try {
      window.localStorage.setItem(COOKIE_CONSENT_KEY, value);
    } catch {
      // Private browsers may block storage; the choice still closes this notice.
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <aside className="piki-cookie-notice fixed inset-x-2 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[35] mx-auto max-w-2xl rounded-xl border border-[#e4d9ca] bg-[#171715] px-3 py-2 text-white shadow-lg lg:bottom-3" aria-label="Preferencias de cookies">
      <div className="flex items-center gap-2 sm:gap-3">
        <p className="min-w-0 flex-1 text-[11px] leading-snug text-white/85">
          Cookies para tu sesión y privacidad. <a href="/legal/cookies" className="font-semibold underline underline-offset-2">Más info</a>
        </p>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" onClick={() => choose("rejected")} className="min-h-10 rounded-full border border-white/25 px-2.5 text-[11px] font-bold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Rechazar</button>
          <button type="button" onClick={() => choose("accepted")} className="min-h-10 rounded-full bg-[#FFD72E] px-2.5 text-[11px] font-extrabold text-[#171715] transition hover:bg-[#ffe477] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Aceptar</button>
        </div>
      </div>
    </aside>
  );
}
