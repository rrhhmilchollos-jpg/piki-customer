import { Download, Smartphone, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { usePikiSeason } from "./SeasonBanner";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const copy = {
  delivery: { title: "Instala Piki: Comida a domicilio", text: "Pide más rápido desde tu pantalla de inicio.", accent: "#FFD72E", soft: "#fff0e9" },
  riders: { title: "Instala PIKI Riders", text: "Recibe rutas y alertas desde tu pantalla de inicio.", accent: "#171715", soft: "#eaf4e6" },
  admin: { title: "Instala PIKI Admin", text: "Ten el control operativo siempre a mano.", accent: "#143b2b", soft: "#e8f0e7" },
  partners: { title: "Instala PIKI Partners", text: "Usa este dispositivo como tu comandero de cocina.", accent: "#171715", soft: "#fff4be" },
} as const;

export function InstallAppBanner({ service }: { service: keyof typeof copy }) {
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const item = copy[service];
  const season = usePikiSeason();
  const festive = service === "delivery" && season !== "none";

  useEffect(() => {
    const handlePrompt = (event: Event) => { event.preventDefault(); setInstallPrompt(event as InstallPrompt); };
    window.addEventListener("beforeinstallprompt", handlePrompt);
    return () => window.removeEventListener("beforeinstallprompt", handlePrompt);
  }, []);

  if (dismissed || window.matchMedia?.("(display-mode: standalone)").matches) return null;
  const install = async () => {
    if (!installPrompt) return toast("Instala PIKI desde Chrome", { description: "Abre el menú ⋮ y pulsa “Instalar aplicación” o “Añadir a pantalla de inicio”." });
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") toast.success("La instalación de PIKI ha comenzado");
    setInstallPrompt(null);
  };

  return <section className={`piki-install-banner mb-6 flex flex-wrap items-center gap-3 rounded-2xl border p-4 shadow-sm ${festive ? "piki-install-banner--season" : ""}`} style={{ borderColor: festive ? "#c4393a55" : item.accent + "33", background: festive ? "#fff6e8" : item.soft }}><div className="grid h-10 w-10 place-items-center overflow-hidden rounded-xl text-white" style={{ background: item.accent }}>{festive ? <img src="/season/christmas-bee-badge.png" alt="" aria-hidden="true" width={48} height={48} loading="lazy" decoding="async" /> : <Smartphone className="h-5 w-5" />}</div><div className="min-w-0 flex-1"><p className="text-sm font-extrabold text-[#1b2a20]">{festive ? "Llévate la ruta navideña de PIKI contigo" : item.title}</p><p className="mt-0.5 text-xs text-[#617064]">{festive ? "Instala la app para consultar comercios y tu pedido desde la pantalla de inicio." : item.text}</p></div><button onClick={install} className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold text-white" style={{ background: festive ? "#b82934" : item.accent }}><Download className="h-3.5 w-3.5" /> Instalar</button><button onClick={() => setDismissed(true)} className="grid h-8 w-8 place-items-center rounded-full text-[#637165]" aria-label="Ocultar invitación de instalación"><X className="h-4 w-4" /></button></section>;
}
