import { useEffect, useState } from "react";

/**
 * Aviso de disponibilidad.
 *
 * Regla: se muestra una sola vez por dispositivo y se puede cerrar. Anuncia que
 * PIKI ya funciona en Xàtiva y que de momento solo hay app Android; iOS llegará
 * en unos días.
 */

const DISMISS_KEY = "piki-availability-banner-dismissed-v1";

function isAndroid(): boolean {
  if (typeof navigator === "undefined") return false;
  return /android/i.test(navigator.userAgent);
}

export default function AvailabilityBanner() {
  const [visible, setVisible] = useState(false);
  const [android, setAndroid] = useState(false);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      dismissed = false;
    }
    setAndroid(isAndroid());
    if (!dismissed) setVisible(true);
  }, []);

  const close = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* sin almacenamiento: se ocultará solo en esta sesión */
    }
  };

  if (!visible) return null;

  return (
    <div className="relative z-[70] w-full bg-[#0f5b3f] text-white">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4 sm:px-6">
        <span aria-hidden className="text-2xl leading-none">🎄</span>
        <p className="min-w-0 flex-1 text-[13.5px] font-semibold leading-relaxed sm:text-[15px]">
          <span className="font-black">PIKI ya está disponible en Xàtiva.</span>{" "}
          {android
            ? "Pide desde la app de Android o desde la web."
            : "Ya puedes pedir desde la web; la app para Android ya está lista y iOS llegará en unos días."}{" "}
          <span className="font-normal text-white/80">En unos días también en iOS.</span>
        </p>
        <button
          type="button"
          onClick={close}
          aria-label="Cerrar aviso"
          className="shrink-0 rounded-full border border-white/30 px-3 py-1.5 text-[11.5px] font-bold uppercase tracking-wide text-white/90"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}
