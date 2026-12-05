import { useEffect, useRef, useState } from "react";
import { COOKIE_CONSENT_EVENT, COOKIE_CONSENT_KEY } from "@/lib/cookiePreferences";

export default function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const noticeRef = useRef<HTMLElement>(null);

  useEffect(() => {
    try {
      setVisible(!["accepted", "rejected"].includes(window.localStorage.getItem(COOKIE_CONSENT_KEY) || ""));
    } catch {
      setVisible(true);
    }
  }, []);

  useEffect(() => {
    if (!visible || !noticeRef.current) return;
    const notice = noticeRef.current;
    const reserveSpace = () => {
      const bounds = notice.getBoundingClientRect();
      if (bounds.height > 0) document.documentElement.style.setProperty("--piki-cookie-clearance", `${Math.max(0, window.innerHeight - bounds.top + 12)}px`);
    };
    reserveSpace();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(reserveSpace) : null;
    observer?.observe(notice);
    window.addEventListener("resize", reserveSpace);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", reserveSpace);
      document.documentElement.style.removeProperty("--piki-cookie-clearance");
    };
  }, [visible]);

  const choose = (value: "accepted" | "rejected") => {
    try {
      window.localStorage.setItem(COOKIE_CONSENT_KEY, value);
    } catch {
      // Private browsers may block storage; the choice still closes this notice.
    }
    setVisible(false);
    window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: { choice: value } }));
  };

  if (!visible) return null;

  return (
    <aside ref={noticeRef} className="piki-cookie-notice fixed inset-x-2 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[35] mx-auto max-w-2xl rounded-xl border border-[#e4d9ca] bg-[#171715] px-3 py-2 text-white shadow-lg lg:bottom-3" aria-label="Preferencias de cookies">
      <div className="flex items-center gap-2 sm:gap-3">
        <p className="min-w-0 flex-1 text-[11px] leading-snug text-white/85">
          Cookies necesarias para tu sesión. Puedes aceptar o rechazar las opcionales. <a href="/legal/cookies" className="font-semibold underline underline-offset-2">Más info</a>
        </p>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" onClick={() => choose("rejected")} className="min-h-10 rounded-full border border-white/25 px-2.5 text-[11px] font-bold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Rechazar</button>
          <button type="button" onClick={() => choose("accepted")} className="min-h-10 rounded-full bg-[#FFD72E] px-2.5 text-[11px] font-extrabold text-[#171715] transition hover:bg-[#ffe477] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Aceptar</button>
        </div>
      </div>
    </aside>
  );
}
