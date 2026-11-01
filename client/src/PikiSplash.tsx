import { useEffect, useState, type ReactNode } from "react";
import { resolveSeason } from "./components/SeasonBanner";

type Props = { children: ReactNode };

/** Shows the PIKI brand before mounting the app, login, or home route. */
export default function PikiSplash({ children }: Props) {
  // La página pública de captación debe ser usable inmediatamente. En móviles
  // una pantalla de marca de 5 s se percibe como un fallo de carga y además
  // retrasa el acceso de candidatos al formulario.
  const [visible, setVisible] = useState(() => window.location.pathname !== "/unete");
  const festive = resolveSeason() !== "none";

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 5000);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return <>{children}</>;

  return (
    <main
      aria-label={festive ? "PIKI celebra la Navidad" : "Piki: Comida a domicilio"}
      role="status"
      className={festive ? "piki-splash piki-splash--christmas" : "piki-splash"}
      style={{
        alignItems: "center",
        background: "#ffd72e",
        display: "flex",
        flexDirection: "column",
        inset: 0,
        justifyContent: "center",
        minHeight: "100dvh",
        overflow: "hidden",
        position: "fixed",
        width: "100%",
        zIndex: 9999,
      }}
    >
      <img
        src={festive ? "/season/christmas-bee-hero.png" : "/piki-splash.webp"}
        alt={festive ? "La abeja PIKI en su moto con gorro de Papá Noel y mochila de reparto" : "Piki: Comida a domicilio"}
        width={festive ? 640 : undefined}
        height={festive ? 854 : undefined}
        style={{ display: "block", height: festive ? "min(66dvh, 620px)" : "min(74dvh, 620px)", maxWidth: "92vw", objectFit: "contain", width: festive ? "min(76vw, 520px)" : "min(92vw, 930px)" }}
      />
      <span style={{ color: "#172238", fontFamily: "Arial, sans-serif", fontSize: "clamp(18px, 3vw, 28px)", fontWeight: 800, letterSpacing: "0.12em", marginTop: "-2dvh", textTransform: "uppercase" }}>{festive ? "Navidad con PIKI" : "Piki: Comida a domicilio"}</span>
    </main>
  );
}
