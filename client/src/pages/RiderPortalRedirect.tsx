import { useEffect } from "react";

export const RIDER_PORTAL_URL = "https://rider.pikidelivery.com/";

export default function RiderPortalRedirect() {
  useEffect(() => {
    window.location.replace(RIDER_PORTAL_URL);
  }, []);

  return (
    <main className="grid min-h-screen place-items-center bg-[#fffdf5] px-6 py-12 text-center text-[#171715]">
      <div className="max-w-lg">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-[#627264]">PIKI Riders</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-[-.05em]">Acceso para riders</h1>
        <p className="mt-4 text-sm leading-relaxed text-[#627264]">
          Estamos abriendo el portal operativo de riders.
        </p>
        <a
          className="mt-7 inline-flex rounded-full bg-[#171715] px-5 py-3 text-sm font-extrabold text-white"
          href={RIDER_PORTAL_URL}
        >
          Abrir portal Rider
        </a>
      </div>
    </main>
  );
}
