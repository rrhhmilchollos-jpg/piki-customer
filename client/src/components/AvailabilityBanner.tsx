import { useEffect, useState } from "react";

/** Aviso informativo y descartable; no promete lanzamientos de apps ni reparto. */
const DISMISS_KEY = "piki-availability-banner-dismissed-v1";

export default function AvailabilityBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      dismissed = false;
    }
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
        <p className="min-w-0 flex-1 text-[13.5px] font-semibold leading-relaxed sm:text-[15px]">
          <span className="font-black">Explora PIKI desde la web.</span>{" "}
          Selecciona tu dirección para confirmar los comercios, horarios y reparto disponibles antes de pedir.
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
