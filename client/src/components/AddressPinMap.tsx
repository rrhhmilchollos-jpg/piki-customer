import { useMemo, useState } from "react";

type AddressPinMapProps = {
  latitude: number;
  longitude: number;
  onChange: (point: { latitude: number; longitude: number }) => void;
};

/**
 * Mapa de contexto sin Google Maps JS: el mapa visual nunca debe bloquear la
 * confirmación de una dirección ya geocodificada por PIKI.
 */
export function AddressPinMap({ latitude, longitude, onChange }: AddressPinMapProps) {
  const [tileError, setTileError] = useState(false);
  const tile = useMemo(() => {
    const zoom = 16;
    const scale = 2 ** zoom;
    const x = Math.floor(((longitude + 180) / 360) * scale);
    const latitudeRadians = latitude * Math.PI / 180;
    const y = Math.floor((1 - Math.asinh(Math.tan(latitudeRadians)) / Math.PI) / 2 * scale);
    return { x, y, zoom };
  }, [latitude, longitude]);

  return <div className="overflow-hidden rounded-2xl border border-[#23262e] bg-[#12141a]">
    <p className="bg-[#12141a] px-3 py-2 text-xs font-semibold text-[#a7adb8]">Comprueba el punto de entrega en el mapa. El botón de confirmación no depende de Google Maps.</p>
    <div className="relative h-80 w-full overflow-hidden bg-[#dfe7d6]" aria-label="Mapa de OpenStreetMap para comprobar el punto de entrega">
      {!tileError ? <img
        src={`https://tile.openstreetmap.org/${tile.zoom}/${tile.x}/${tile.y}.png`}
        alt="Mapa de la zona de entrega"
        className="h-full w-full object-cover"
        onError={() => setTileError(true)}
      /> : <div className="grid h-full place-items-center bg-[#171a20] p-4 text-center text-xs text-[#c8cdd6]">Mapa visual no disponible; el punto GPS sigue siendo válido y se puede confirmar.</div>}
      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full" aria-hidden="true">
        <div className="h-7 w-7 rounded-full border-[3px] border-white bg-[#dc5c35] shadow-lg" />
      </div>
      <button type="button" onClick={() => onChange({ latitude, longitude })} className="absolute bottom-3 right-3 rounded-xl border border-white/70 bg-[#0b0d12]/85 px-3 py-2 text-xs font-bold text-white shadow-lg">Mantener este punto</button>
    </div>
    <p className="bg-[#12141a] px-3 py-2 text-[11px] text-[#a7adb8]">Coordenadas: {latitude.toFixed(6)}, {longitude.toFixed(6)}</p>
  </div>;
}
