import { useEffect, useState } from "react";
import { CloudRain, Wind, X } from "lucide-react";
import { Capacitor } from "@capacitor/core";

/**
 * Weather banner. It only appears when the server says that the weather is
 * already changing the promise (rain, storm or strong wind), and it explains
 * the reason instead of silently inflating the ETA.
 */

type Weather = {
  condition: "clear" | "cloudy" | "rain" | "storm";
  label: string;
  etaExtraMinutes: number;
  severity: 0 | 1 | 2;
  banner: string | null;
  temperatureC: number | null;
  source: string;
};

const DISMISS_KEY = "piki-weather-banner-dismissed";
type WeatherLocation = { latitude: number; longitude: number };

export function WeatherBanner({ location }: { location: WeatherLocation | null }) {
  const [weather, setWeather] = useState<Weather | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const latitude = location?.latitude;
  const longitude = location?.longitude;

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(DISMISS_KEY);
      if (stored && Date.now() - Number(stored) < 1000 * 60 * 30) setDismissed(true);
    } catch {
      // Storage unavailable: the banner simply stays visible.
    }
  }, []);

  useEffect(() => {
    let active = true;
    setWeather(null);
    // Reuse the selected delivery point; weather never initiates a location permission prompt.
    if (latitude === undefined || longitude === undefined || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      return;
    }
    const controller = new AbortController();
    const apiOrigin = Capacitor.isNativePlatform() ? (import.meta.env.VITE_API_URL ?? "https://piki-api-37nr.onrender.com").replace(/\/$/, "") : "";
    fetch(`${apiOrigin}/api/v1/weather/current?lat=${latitude}&lon=${longitude}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => { if (active && payload?.weather) setWeather(payload.weather as Weather); })
      .catch(() => undefined);
    return () => { active = false; controller.abort(); };
  }, [latitude, longitude]);

  if (!weather?.banner || dismissed) return null;
  const Icon = weather.condition === "storm" || weather.condition === "rain" ? CloudRain : Wind;
  const severe = weather.severity === 2;

  return (
    <div className={`mt-4 flex items-start gap-3 rounded-2xl border px-4 py-3 ${severe ? "border-[#f0c9b4] bg-[#fff2e6]" : "border-[#cfe8dd] bg-[#eef7f4]"}`} role="status">
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${severe ? "text-[#bd4f2e]" : "text-[#16856f]"}`} />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-black uppercase tracking-[.14em] text-[#8b7110]">
          {weather.label}{weather.temperatureC !== null ? ` · ${Math.round(weather.temperatureC)} °C` : ""}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-[#3f4a42]">{weather.banner}</p>
        {weather.source === "open-meteo" && (
          <p className="mt-1 text-[10px] text-[#69766c]">
            Datos meteorológicos: <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Open-Meteo</a>
          </p>
        )}
      </div>
      <button
        type="button"
        aria-label="Cerrar aviso meteorológico"
        onClick={() => {
          setDismissed(true);
          try { sessionStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* ignore */ }
        }}
        className="rounded-full p-1 text-[#69766c] transition hover:bg-white/60"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
