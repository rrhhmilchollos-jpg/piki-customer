import { useCallback, useEffect, useState } from "react";

/**
 * Aviso de actualización permanente.
 *
 * Regla de negocio: el botón NO desaparece hasta que la app está realmente
 * actualizada. No se puede cerrar ni posponer: si hay una versión nueva en el
 * servidor y la que corre en el dispositivo es distinta, el aviso se queda.
 *
 * Solo se oculta cuando el buildId que sirve el servidor coincide con el que
 * tiene cargado la app, y en ese momento se avisa a la API de que la
 * actualización se ha aplicado (para poder medirlo).
 */

const SEEN_KEY = "piki-loaded-build";
const POLL_MS = 60_000;

type Release = { buildId?: string; version?: string };

function apiOrigin() {
  const configured = (import.meta as any).env?.VITE_API_URL as string | undefined;
  if (configured) return configured.replace(/\/$/, "");
  return window.location.origin;
}

export default function UpdateGate() {
  const [serverBuild, setServerBuild] = useState<string | null>(null);
  const [serverVersion, setServerVersion] = useState<string>("");
  const [loadedBuild, setLoadedBuild] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  const readRelease = useCallback(async (): Promise<Release | null> => {
    try {
      const response = await fetch(`/release.json?t=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) return null;
      return (await response.json()) as Release;
    } catch {
      return null;
    }
  }, []);

  // Primera lectura: guarda el build que tiene cargado este dispositivo.
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = sessionStorage.getItem(SEEN_KEY);
    } catch {
      stored = null;
    }
    void readRelease().then(release => {
      const build = String(release?.buildId || "");
      if (!build) return;
      if (!stored) {
        try {
          sessionStorage.setItem(SEEN_KEY, build);
        } catch {
          /* almacenamiento bloqueado: seguimos con el build en memoria */
        }
        setLoadedBuild(build);
        setServerBuild(build);
        setServerVersion(String(release?.version || ""));
      } else {
        setLoadedBuild(stored);
        setServerBuild(build);
        setServerVersion(String(release?.version || ""));
      }
    });
  }, [readRelease]);

  // Comprobación periódica y al volver a la pestaña.
  useEffect(() => {
    const check = async () => {
      const release = await readRelease();
      const build = String(release?.buildId || "");
      if (!build) return;
      setServerBuild(build);
      setServerVersion(String(release?.version || ""));
    };
    const timer = window.setInterval(check, POLL_MS);
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [readRelease]);

  const needsUpdate = Boolean(serverBuild && loadedBuild && serverBuild !== loadedBuild);

  // Cuando ya está actualizada, avisamos a la API una sola vez.
  useEffect(() => {
    if (!loadedBuild || !serverBuild || loadedBuild !== serverBuild) return;
    const key = `piki-ack-${serverBuild}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* sin almacenamiento: se enviará igualmente */
    }
    void fetch(`${apiOrigin()}/api/v1/release/ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: loadedBuild, to: serverBuild, surface: "customer", at: new Date().toISOString() }),
      keepalive: true,
    }).catch(() => {
      /* el acuse es best-effort */
    });
  }, [loadedBuild, serverBuild]);

  const applyUpdate = async () => {
    setApplying(true);
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(key => caches.delete(key)));
      }
      const registration = await navigator.serviceWorker?.getRegistration?.();
      await registration?.update?.();
    } catch {
      /* sin service worker: recarga normal */
    }
    try {
      sessionStorage.setItem(SEEN_KEY, String(serverBuild || ""));
    } catch {
      /* ignore */
    }
    window.location.reload();
  };

  return (
    <>
      {needsUpdate && (
        <div className="fixed inset-x-0 bottom-4 z-[130] flex justify-center px-4">
          <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border border-[#171715]/15 bg-white/95 p-3 shadow-[0_18px_40px_rgba(0,0,0,0.18)] backdrop-blur">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-black text-[#171715]">Hay una versión nueva de PIKI</p>
              <p className="text-[12px] leading-snug text-[#6b6b66]">
                {serverVersion ? `Versión ${serverVersion}. ` : ""}Actualiza para seguir con el pedido y los precios al día.
              </p>
            </div>
            <button type="button" onClick={applyUpdate} disabled={applying} className="shrink-0 rounded-xl bg-[#ffd72e] px-4 py-2 text-[13px] font-black text-[#171715] disabled:opacity-60">
              {applying ? "Actualizando…" : "Actualizar"}
            </button>
          </div>
        </div>
      )}
      {!needsUpdate && (
        <button
          type="button"
          onClick={applyUpdate}
          disabled={applying}
          aria-label="Actualizar la web de PIKI"
          className="fixed bottom-4 right-4 z-[130] rounded-full border border-[#171715]/10 bg-white/95 px-4 py-3 text-xs font-black text-[#171715] shadow-[0_12px_28px_rgba(0,0,0,0.16)] backdrop-blur transition hover:bg-[#ffd72e] disabled:opacity-60"
        >
          {applying ? "Actualizando…" : "Actualizar web"}
        </button>
      )}
    </>
  );
}
