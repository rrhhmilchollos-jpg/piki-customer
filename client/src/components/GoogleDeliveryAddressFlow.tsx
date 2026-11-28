/// <reference types="google.maps" />
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { AddressPinMap } from "./AddressPinMap";
import { GooglePlacesAddressPrototype } from "./GooglePlacesAddressPrototype";
import { addressHasStreetNumber, addressWithGeography, composeDeliveryAddress, composeDeliveryInstructions, hasEmbeddedPostalCode, isSpecificUnnumberedStreet, splitDeliveryInstructions, splitSavedDeliveryAddress, type DeliveryPoint } from "@/lib/deliveryAddress";
import { googleStreet, resolveGoogleAddress, reverseGooglePoint, samePoint, type ResolvedGoogleAddress } from "@/lib/googleAddressFlow";
import type { GoogleAddressCandidate } from "@/lib/googlePlacesAddress";
import { loadGoogleGeocoding, loadGooglePlaces, reportGoogleMapsFailure } from "@/lib/googlePlacesLoader";
import { loadOfficialMunicipalities, type Municipality } from "@/lib/municipalities";
import type { DeliveryCoordinateSource } from "@shared/customerCoordinateRetention";

type Props = {
  initialAddress: string;
  saving: boolean;
  guest?: boolean;
  getPosition: () => Promise<GeolocationPosition>;
  onSave: (address: string, point: DeliveryPoint, municipality: Municipality, coordinateSource: Exclude<DeliveryCoordinateSource, "legacy_unknown">) => void;
  onClose: () => void;
  onFallback: () => void;
};

/** Google text and the non-Google map are never rendered in the same view. */
export function GoogleDeliveryAddressFlow({ initialAddress, saving, guest = false, getPosition, onSave, onClose, onFallback }: Props) {
  const savedInstructions = splitDeliveryInstructions(initialAddress);
  const initial = splitSavedDeliveryAddress(savedInstructions.address);
  const [places, setPlaces] = useState<google.maps.PlacesLibrary | null>(null);
  const [stage, setStage] = useState<"form" | "map" | "loading">("form");
  const [draft, setDraft] = useState(initial.street);
  const [postalCode, setPostalCode] = useState(initial.postalCode);
  const [locality, setLocality] = useState(initial.locality);
  const [portal, setPortal] = useState(initial.portal);
  const [floor, setFloor] = useState(initial.floor);
  const [door, setDoor] = useState(initial.door);
  const [instructions, setInstructions] = useState(savedInstructions.instructions);
  const [selected, setSelected] = useState<ResolvedGoogleAddress | null>(null);
  const [mapPoint, setMapPoint] = useState<DeliveryPoint | null>(null);
  const [mapConfirmed, setMapConfirmed] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [withoutNumber, setWithoutNumber] = useState(false);
  const [approximate, setApproximate] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const version = useRef(0);

  useEffect(() => {
    let active = true;
    void loadGooglePlaces().then(library => { if (active) setPlaces(library); }).catch(error => { reportGoogleMapsFailure("Places Autocomplete", error); if (active) setError("Google no está disponible (posible cuota, facturación o restricción de clave). Puedes continuar con la búsqueda alternativa y ajustar el pin en el mapa."); });
    return () => { active = false; version.current++; };
  }, []);

  const invalidate = () => {
    version.current++;
    setSelected(null); setMapPoint(null); setMapConfirmed(false); setReviewed(false);
    setWithoutNumber(false); setApproximate(false); setGpsAccuracy(null); setBusy(false);
  };
  const applyCandidate = (candidate: ResolvedGoogleAddress, isApproximate: boolean, confirmed = false) => {
    setSelected(candidate); setDraft(googleStreet(candidate)); setPostalCode(candidate.postalCode);
    setLocality(candidate.municipality); setMapPoint(candidate.point); setMapConfirmed(confirmed);
    setReviewed(false); setWithoutNumber(false); setApproximate(isApproximate); setError("");
  };
  const applyGoogleSelection = async (candidate: GoogleAddressCandidate) => {
    const request = ++version.current;
    setSelected(null); setMapConfirmed(false); setReviewed(false); setBusy(true); setError("");
    try {
      const result = resolveGoogleAddress(candidate, await loadOfficialMunicipalities());
      if (request !== version.current) return;
      if (!result) throw new Error("municipio");
      applyCandidate(result, false);
    } catch (error) {
      reportGoogleMapsFailure("Places Autocomplete", error);
      if (request === version.current) setError("Google no pudo completar la dirección (posible cuota, restricción o resultado incompleto). Usa la búsqueda alternativa y ajusta el pin en el mapa.");
    } finally { if (request === version.current) setBusy(false); }
  };
  const reversePoint = async (point: DeliveryPoint, request: number, confirmed: boolean) => {
    const [library, municipalities] = await Promise.all([loadGoogleGeocoding(), loadOfficialMunicipalities()]);
    let candidate: GoogleAddressCandidate | null;
    try { candidate = await reverseGooglePoint(point, library); }
    catch (error) { reportGoogleMapsFailure("Geocoding", error); throw error; }
    const result = candidate && resolveGoogleAddress(candidate, municipalities);
    if (request !== version.current) return;
    if (!result) { reportGoogleMapsFailure("Geocoding", new Error("ZERO_RESULTS_OR_INCOMPLETE_ADDRESS")); throw new Error("incomplete"); }
    applyCandidate(result, true, confirmed);
  };
  const locate = async () => {
    if (!navigator.geolocation) { setError("Este dispositivo no permite usar GPS."); return; }
    invalidate();
    const request = ++version.current;
    setBusy(true); setError("");
    try {
      const position = await getPosition();
      if (request !== version.current) return;
      const point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      const accuracy = Number(position.coords.accuracy);
      if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100) throw new Error("accuracy");
      await reversePoint(point, request, false);
      if (request === version.current) setGpsAccuracy(accuracy);
    } catch {
      if (request === version.current) setError("No hemos podido obtener una dirección aproximada con GPS. Comprueba permisos y precisión o selecciona una dirección.");
    } finally { if (request === version.current) setBusy(false); }
  };
  const enterMap = () => {
    if (!selected) return;
    setMapPoint(selected.point); setMapConfirmed(false); setReviewed(false); setStage("map");
  };
  const confirmMap = async () => {
    if (!selected || !mapPoint) return;
    const point = mapPoint;
    if (samePoint(point, selected.point)) { setMapConfirmed(true); setStage("form"); return; }
    // Unmount the map before asking for or displaying reverse-geocoded text.
    const request = ++version.current;
    setStage("loading"); setBusy(true); setError("");
    try { await reversePoint(point, request, true); }
    catch {
      if (request === version.current) {
        setSelected(null); setMapPoint(null); setMapConfirmed(false); setDraft(""); setPostalCode(""); setLocality("");
        setError("No se pudo obtener una dirección para el nuevo punto. Busca de nuevo o utiliza el buscador alternativo.");
      }
    } finally { if (request === version.current) { setBusy(false); setStage("form"); } }
  };
  const save = () => {
    if (!selected || !mapConfirmed || !reviewed || busy || saving || !samePoint(selected.point, mapPoint || { latitude: 0, longitude: 0 })) return;
    if (!addressHasStreetNumber(draft) && (!withoutNumber || !isSpecificUnnumberedStreet(draft))) { setError("Indica el número o confirma que la vía no tiene número."); return; }
    if (hasEmbeddedPostalCode(draft) || savedInstructions.ambiguous || /instrucciones\s*:/i.test(draft)) { setError("Revisa la dirección y las instrucciones anteriores."); return; }
    const address = composeDeliveryInstructions(composeDeliveryAddress(addressWithGeography(draft, postalCode, locality), portal, floor, door), instructions);
    if (!address || address.length < 5 || address.length > 280) { setError("Revisa la dirección y las instrucciones; el máximo es 280 caracteres y las instrucciones no admiten comas ni saltos de línea."); return; }
    onSave(address, selected.point, selected.officialMunicipality, approximate ? "google_geocoding" : "google_places");
  };

  // An opaque full-screen layer prevents the underlying address page from being
  // visually associated with the map. The map receives only lat/lng.
  if (stage === "map" && mapPoint) return <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#FFFDF5] p-5" role="dialog" aria-modal="true" aria-label="Confirmar punto de entrega" data-piki-sensitive-activity="true">
    <div className="mx-auto max-w-md pt-4"><h2 className="font-display text-3xl font-semibold">Ajusta el punto de entrega</h2>
      <p className="mt-2 text-sm text-[#526052]">Toca o arrastra el pin hasta el punto de entrega. Esto no confirma disponibilidad.</p>
      <div className="mt-5"><AddressPinMap latitude={mapPoint.latitude} longitude={mapPoint.longitude} onChange={point => { setMapPoint(point); setMapConfirmed(false); }} /></div>
      <button type="button" onClick={() => void confirmMap()} className="mt-5 w-full rounded-xl bg-[#171715] py-3 text-sm font-extrabold text-white">Confirmar este punto</button>
      <button type="button" onClick={() => { setMapConfirmed(false); setStage("form"); }} className="mt-3 w-full rounded-xl border border-[#171715] py-3 text-sm font-bold">Volver sin confirmar</button>
    </div>
  </div>;

  if (stage === "loading") return <div className="fixed inset-0 z-[80] grid place-items-center bg-[#FFFDF5] p-5" role="status">Buscando una dirección aproximada para el punto…</div>;

  return <div className="fixed inset-0 z-[70] grid place-items-center bg-[#171715]/45 p-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Dirección de entrega" data-piki-sensitive-activity="true">
    <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[2rem] bg-[#FFFDF5] p-6 shadow-2xl">
      <div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#dc5c35]">Zona de entrega</p><h2 className="font-display text-3xl font-semibold">¿Dónde estás?</h2><p className="mt-1 text-xs text-[#68746a]">Elige tu calle y te decimos al momento si llegamos a tu puerta.</p></div><button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar dirección" className="grid h-9 w-9 place-items-center rounded-full border bg-white"><X className="h-4 w-4" /></button></div>
      <fieldset disabled={saving}>
        <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border bg-[#f8fbf6] p-3"><div><p className="text-sm font-extrabold">Usar mi ubicación actual</p><p className="text-xs text-[#68746a]">Con tu permiso, buscamos una dirección aproximada.</p></div><button type="button" onClick={() => void locate()} disabled={busy} className="rounded-xl bg-[#171715] px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50">{busy ? "Consultando…" : "Usar GPS"}</button></div>
        <div className="mt-3 rounded-2xl border border-[#e9dfd5] bg-white p-3">
          <label className="mb-1 block text-xs font-bold">Dirección</label>
          {selected ? <input aria-label="Dirección" value={draft} onChange={event => { const value = event.target.value; invalidate(); setDraft(value); }} className="w-full bg-transparent py-2 text-sm outline-none" /> : places ? <GooglePlacesAddressPrototype places={places} initialValue={draft} onInput={value => { invalidate(); setDraft(value); }} onSelect={candidate => void applyGoogleSelection(candidate)} onError={() => { reportGoogleMapsFailure("Places Autocomplete", new Error("WIDGET_OR_PREDICTION_ERROR")); invalidate(); setError("Google no pudo ofrecer una sugerencia (posible cuota, clave o resultado incompleto). Usa la búsqueda alternativa y ajusta el pin en el mapa."); }} /> : <p className="py-2 text-sm">Cargando buscador…</p>}
          <div className="mt-3 grid grid-cols-2 gap-2"><label className="text-xs font-bold">Código postal<input aria-label="Código postal" value={postalCode} onChange={event => { invalidate(); setPostalCode(event.target.value); }} inputMode="numeric" className="mt-1 w-full rounded-xl border px-3 py-2 text-sm font-normal" /></label><label className="text-xs font-bold">Localidad<input aria-label="Localidad" value={locality} onChange={event => { invalidate(); setLocality(event.target.value); }} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm font-normal" /></label></div>
          <div className="pt-[10px] pb-[5px]"><img src="/attribution/google-maps.svg" alt="Google Maps" className="h-[18px] w-auto" /></div>
        </div>
        <p className="mt-2 text-xs text-[#68746a]">Elige una sugerencia para asociar un punto. Si editas la dirección, CP o localidad, vuelve a seleccionarla.</p>
        {approximate && <p className="mt-2 text-xs text-[#526052]">La dirección inversa es aproximada: puede ser un lugar cercano. Comprueba calle, número, CP y localidad.{gpsAccuracy !== null ? ` Precisión GPS aproximada: ${Math.round(gpsAccuracy)} m.` : ""}</p>}
        {selected?.numberMissing && <label className="mt-2 flex items-start gap-2 text-xs"><input type="checkbox" checked={withoutNumber} onChange={event => { setWithoutNumber(event.target.checked); setReviewed(false); }} />Mi dirección no tiene número de calle</label>}
        <div className="mt-3 grid grid-cols-3 gap-2">{[["Portal", portal, setPortal], ["Planta", floor, setFloor], ["Puerta", door, setDoor]].map(([label, value, setter]) => <label key={label as string} className="text-xs font-bold">{label as string}<input value={value as string} onChange={event => { (setter as (value: string) => void)(event.target.value); setReviewed(false); }} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm font-normal" /></label>)}</div>
        <label className="mt-3 block text-xs font-bold">Instrucciones de entrega (opcionales; se guardan con la dirección)<textarea value={instructions} onChange={event => { setInstructions(event.target.value); setReviewed(false); }} maxLength={100} rows={2} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm font-normal" /></label>
        {error && <p role="alert" className="mt-3 text-xs font-semibold text-red-700">{error}</p>}
        <button type="button" onClick={enterMap} disabled={!selected || busy} className="mt-4 w-full rounded-xl border border-[#171715] py-3 text-sm font-bold disabled:opacity-50">{mapConfirmed ? "Revisar el punto" : "Continuar"}</button>
        {mapConfirmed && <label className="mt-3 flex items-start gap-2 text-xs"><input type="checkbox" checked={reviewed} onChange={event => setReviewed(event.target.checked)} />He revisado la dirección y confirmado el punto de entrega.</label>}
        <button type="button" onClick={save} disabled={!selected || !mapConfirmed || !reviewed || busy || saving} className="mt-4 w-full rounded-xl bg-[#171715] py-3 text-sm font-extrabold text-white disabled:opacity-50">{saving ? "Guardando…" : guest ? "Usar esta dirección" : "Guardar esta dirección"}</button>
        <p className="mt-2 text-center text-xs text-[#68746a]">{guest ? "La usaremos solo para este pedido, sin crear una cuenta." : "La guardaremos para próximos envíos."} La disponibilidad se comprueba después.</p>
        <button type="button" onClick={onFallback} disabled={saving} className="mt-4 w-full text-center text-xs font-bold underline">Usar búsqueda alternativa y ajustar el pin en el mapa</button>
      </fieldset>
    </div>
  </div>;
}
