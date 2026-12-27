/// <reference types="google.maps" />
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { AddressPinMap } from "./AddressPinMap";
import { GooglePlacesAddressPrototype } from "./GooglePlacesAddressPrototype";
import { addressHasStreetNumber, addressWithGeography, composeDeliveryAddress, composeDeliveryInstructions, hasEmbeddedPostalCode, isSpecificUnnumberedStreet, isValidDeliveryPoint, splitDeliveryInstructions, splitSavedDeliveryAddress, type DeliveryPoint } from "@/lib/deliveryAddress";
import { googleStreet, resolveGoogleAddress, reverseGooglePoint, samePoint, type ResolvedGoogleAddress } from "@/lib/googleAddressFlow";
import type { GoogleAddressCandidate } from "@/lib/googlePlacesAddress";
import { loadGoogleGeocoding, loadGooglePlaces, reportGoogleMapsFailure } from "@/lib/googlePlacesLoader";
import { loadOfficialMunicipalities, type Municipality } from "@/lib/municipalities";
import { geolocationErrorMessage } from "@/lib/customerUxErrors";
import { optionalCookiesAccepted } from "@/lib/cookiePreferences";

/** Rastreo anónimo del pin: solo con consentimiento y sin dirección ni coordenadas. */
function trackPinConfirmation(pinMoved: boolean) {
  try {
    if (!optionalCookiesAccepted()) return;
    const googleTag = (window as Window & { gtag?: (command: string, eventName: string, parameters?: Record<string, string | boolean>) => void }).gtag;
    googleTag?.("event", pinMoved ? "delivery_pin_adjusted_confirmed" : "delivery_pin_unmoved_confirmed", { pin_moved: pinMoved });
  } catch { /* el rastreo nunca debe bloquear el pedido */ }
}

export type DeliveryAddressSaveOptions = {
  /** false = la dirección se usa solo en este pedido y no sustituye el domicilio habitual de la cuenta. */
  rememberAsDefault: boolean;
};

type Props = {
  initialAddress: string;
  saving: boolean;
  guest?: boolean;
  /** Domicilio habitual guardado en la cuenta, si existe (clientes autenticados). */
  savedDefaultAddress?: string | null;
  /** Punto ya validado que acompaña a initialAddress (dirección guardada o recordada en el dispositivo). */
  initialPoint?: DeliveryPoint | null;
  initialMunicipality?: Municipality | null;
  getPosition: () => Promise<GeolocationPosition>;
  onSave: (address: string, point: DeliveryPoint, municipality: Municipality, coordinateSource: "google_places" | "google_geocoding", options: DeliveryAddressSaveOptions) => void;
  onClose: () => void;
};

const normalizeText = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

/** Una dirección ya validada (con número en calle o portal) y con punto puede reutilizarse con un solo toque. */
function restoredSelection(address: string, point: DeliveryPoint | null | undefined, municipality: Municipality | null | undefined): ResolvedGoogleAddress | null {
  const parsed = splitSavedDeliveryAddress(address);
  if (!parsed.street || parsed.street.length < 3 || !municipality?.name) return null;
  if (!point || !isValidDeliveryPoint(point)) return null;
  if (!addressHasStreetNumber(parsed.street) && !/^\d{1,4}[a-z]?$/i.test(parsed.portal)) return null;
  return {
    street: parsed.street, number: "", postalCode: parsed.postalCode, municipality: parsed.locality || municipality.name,
    point: { latitude: Number(point.latitude), longitude: Number(point.longitude) }, numberMissing: false,
    officialMunicipality: municipality,
  };
}

/** Google text and the non-Google map are never rendered in the same view. */
export function GoogleDeliveryAddressFlow({ initialAddress, saving, guest = false, savedDefaultAddress = null, initialPoint = null, initialMunicipality = null, getPosition, onSave, onClose }: Props) {
  const savedInstructions = splitDeliveryInstructions(initialAddress);
  const [initial] = useState(() => {
    const details = splitSavedDeliveryAddress(savedInstructions.address);
    // Solo se reutiliza la confirmación previa si los datos guardados no tienen ambigüedades.
    const restored = !savedInstructions.ambiguous && !/instrucciones\s*:/i.test(details.street)
      ? restoredSelection(savedInstructions.address, initialPoint, initialMunicipality) : null;
    return { ...details, restored };
  });
  const [places, setPlaces] = useState<google.maps.PlacesLibrary | null>(null);
  const [stage, setStage] = useState<"form" | "map" | "loading">("form");
  const [draft, setDraft] = useState(initial.street);
  const [postalCode, setPostalCode] = useState(initial.postalCode);
  const [locality, setLocality] = useState(initial.locality);
  const [portal, setPortal] = useState(initial.portal);
  const [floor, setFloor] = useState(initial.floor);
  const [door, setDoor] = useState(initial.door);
  const [instructions, setInstructions] = useState(savedInstructions.instructions);
  // Una dirección ya validada arranca confirmada: el cliente solo pulsa «Usar esta dirección».
  const [selected, setSelected] = useState<ResolvedGoogleAddress | null>(initial.restored);
  const [mapPoint, setMapPoint] = useState<DeliveryPoint | null>(initial.restored?.point ?? null);
  const [mapConfirmed, setMapConfirmed] = useState(Boolean(initial.restored));
  const [withoutNumber, setWithoutNumber] = useState(false);
  const [approximate, setApproximate] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [placesFailed, setPlacesFailed] = useState(false);
  const [placesAttempt, setPlacesAttempt] = useState(0);
  const [searching, setSearching] = useState(false);
  // Advertencia explícita: confirmar sin mover el pin exige un segundo toque consciente.
  const [pinUnmovedPinWarning, setPinUnmovedWarning] = useState(false);
  // Dirección alternativa: por defecto no sustituye el domicilio habitual de la cuenta.
  const [keepAsDefault, setKeepAsDefault] = useState(false);
  const version = useRef(0);

  useEffect(() => {
    let active = true;
    setPlacesFailed(false);
    void loadGooglePlaces().then(library => { if (active) { setPlaces(library); setError(""); } }).catch(error => { reportGoogleMapsFailure("Places Autocomplete", error); if (active) { setPlacesFailed(true); setError("El buscador de direcciones no está disponible. Reintenta la búsqueda o llama a PIKI; puedes seguir explorando. No se ha confirmado ninguna dirección."); } });
    return () => { active = false; version.current++; };
  }, [placesAttempt]);

  const invalidate = () => {
    version.current++;
    setSelected(null); setMapPoint(null); setMapConfirmed(false);
    setWithoutNumber(false); setApproximate(false); setGpsAccuracy(null); setBusy(false); setPinUnmovedWarning(false);
  };
  const applyCandidate = (candidate: ResolvedGoogleAddress, isApproximate: boolean, confirmed = false) => {
    setSelected(candidate); setDraft(googleStreet(candidate)); setPostalCode(candidate.postalCode);
    setLocality(candidate.municipality); setMapPoint(candidate.point); setMapConfirmed(confirmed);
    setWithoutNumber(false); setApproximate(isApproximate); setError(""); setPinUnmovedWarning(false);
  };
  const applyGoogleSelection = async (candidate: GoogleAddressCandidate) => {
    const request = ++version.current;
    setSelected(null); setMapConfirmed(false); setBusy(true); setSearching(false); setError("");
    try {
      const result = resolveGoogleAddress(candidate, await loadOfficialMunicipalities());
      if (request !== version.current) return;
      if (!result) throw new Error("municipio");
      // Sugerencia exacta de Google (con número): el pin queda confirmado sin abrir el mapa.
      // Si la calle no tiene número, se pide colocar el pin antes de guardar.
      applyCandidate(result, false, !result.numberMissing);
    } catch (error) {
      reportGoogleMapsFailure("Places Autocomplete", error);
      if (request === version.current) setError("No se pudo completar esta dirección. Elige otra sugerencia o vuelve a intentarlo. Si el problema continúa, llama a PIKI.");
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
    if (!navigator.geolocation) { setError("Este dispositivo no permite usar GPS. Puedes buscar tu dirección sin GPS."); return; }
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
    } catch (error) {
      if (request === version.current) setError(geolocationErrorMessage(error));
    } finally { if (request === version.current) setBusy(false); }
  };
  const enterMap = () => {
    if (!selected) return;
    setMapPoint(selected.point); setMapConfirmed(false); setPinUnmovedWarning(false); setStage("map");
  };
  const confirmMap = async () => {
    if (!selected || !mapPoint) return;
    const point = mapPoint;
    if (samePoint(point, selected.point)) {
      // Validación estricta del pin: sin movimiento previo, primer toque solo muestra la advertencia.
      if (!pinUnmovedPinWarning) { setPinUnmovedWarning(true); return; }
      trackPinConfirmation(false);
      setPinUnmovedWarning(false); setMapConfirmed(true); setStage("form"); return;
    }
    trackPinConfirmation(true);
    setPinUnmovedWarning(false);
    // Unmount the map before asking for or displaying reverse-geocoded text.
    const request = ++version.current;
    setStage("loading"); setBusy(true); setError("");
    try { await reversePoint(point, request, true); }
    catch {
      if (request === version.current) {
        setSelected(null); setMapPoint(null); setMapConfirmed(false); setDraft(""); setPostalCode(""); setLocality("");
        setError("No se pudo obtener una dirección para el nuevo punto. Busca de nuevo o llama a PIKI; el punto no se ha guardado.");
      }
    } finally { if (request === version.current) { setBusy(false); setStage("form"); } }
  };
  const hasNumber = addressHasStreetNumber(draft) || /^\d{1,4}[a-z]?$/i.test(portal.trim());
  // Vista previa textual de la dirección que se guardará, sin instrucciones.
  const composedAddress = selected && locality.trim() && draft.trim()
    ? composeDeliveryAddress(addressWithGeography(draft, postalCode, locality), portal, floor, door) : null;
  const defaultAddress = savedDefaultAddress ? splitDeliveryInstructions(savedDefaultAddress).address : "";
  // Solo se ofrece «dirección alternativa» cuando la cuenta ya tiene un domicilio distinto.
  const differsFromDefault = Boolean(!guest && defaultAddress && composedAddress && normalizeText(composedAddress) !== normalizeText(defaultAddress));
  const rememberAsDefault = !differsFromDefault || keepAsDefault;
  const pinConfirmed = Boolean(selected && mapConfirmed && samePoint(selected.point, mapPoint || { latitude: 0, longitude: 0 }));
  const pinPlacedByGoogle = pinConfirmed && !approximate && !selected?.numberMissing;
  const pinNeedsMap = Boolean(selected && !pinConfirmed);

  const save = () => {
    if (!selected || !pinConfirmed || busy || saving) return;
    if (!hasNumber && (!withoutNumber || !isSpecificUnnumberedStreet(draft))) { setError("Indica el número en la calle o en Portal, o confirma que la vía no tiene número."); return; }
    if (hasEmbeddedPostalCode(draft) || savedInstructions.ambiguous || /instrucciones\s*:/i.test(draft)) { setError("Revisa la dirección y las instrucciones anteriores."); return; }
    const address = composeDeliveryInstructions(composeDeliveryAddress(addressWithGeography(draft, postalCode, locality), portal, floor, door), instructions);
    if (!address || address.length < 5 || address.length > 280) { setError("Revisa la dirección y las instrucciones; el máximo es 280 caracteres y las instrucciones no admiten comas ni saltos de línea."); return; }
    onSave(address, selected.point, selected.officialMunicipality, approximate ? "google_geocoding" : "google_places", { rememberAsDefault });
  };

  // An opaque full-screen layer prevents the underlying address page from being
  // visually associated with the map. The map receives only lat/lng.
  if (stage === "map" && mapPoint) return <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#0b0d12] p-5 text-white" role="dialog" aria-modal="true" aria-label="Confirmar punto de entrega" data-piki-sensitive-activity="true">
    <div className="mx-auto max-w-md pt-4"><h2 className="font-display text-3xl font-semibold text-white">Ajusta el punto de entrega</h2>
      <p className="mt-2 text-sm text-[#a7adb8]">Toca o arrastra el pin hasta el punto de entrega. Esto no confirma disponibilidad.</p>
      <div className="mt-5"><AddressPinMap latitude={mapPoint.latitude} longitude={mapPoint.longitude} onChange={point => { setMapPoint(point); setMapConfirmed(false); setPinUnmovedWarning(false); }} /></div>
      {pinUnmovedPinWarning && <div role="alert" aria-live="assertive" className="mt-4 rounded-xl border-2 border-[#ffb020] bg-[#241a05] p-4 text-base leading-relaxed text-white"><p className="font-extrabold text-[#ffc233]">⚠️ No has ajustado el pin</p><p className="mt-1">El pin sigue en la posición de Google y no lo has movido ni tocado en el mapa. Comprueba en la imagen de Google Maps que el punto rojo está exactamente en tu puerta. Si es correcto, pulsa de nuevo «Confirmar este punto sin mover»; si no, arrastra el pin o toca el punto exacto y después confirma.</p></div>}
      <button type="button" onClick={() => void confirmMap()} className="mt-5 min-h-12 w-full rounded-xl bg-[#f5a623] py-3 text-base font-extrabold text-[#171a20] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">{pinUnmovedPinWarning ? "Confirmar este punto sin mover" : "Confirmar este punto"}</button>
      <button type="button" onClick={() => { setMapConfirmed(false); setPinUnmovedWarning(false); setStage("form"); }} className="mt-3 min-h-12 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] py-3 text-base font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Volver sin confirmar</button>
    </div>
  </div>;

  if (stage === "loading") return <div className="fixed inset-0 z-[80] grid place-items-center bg-[#0b0d12] p-5 text-white" role="status">Buscando una dirección aproximada para el punto…</div>;

  const saveLabel = guest ? "Usar esta dirección" : differsFromDefault && !keepAsDefault ? "Usar solo para este pedido" : "Guardar esta dirección";
  return <div className="fixed inset-0 z-[70] grid place-items-center bg-[#171715]/45 p-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Dirección de entrega" data-piki-sensitive-activity="true">
    <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[2rem] border border-[#23262e] bg-[#0b0d12] p-6 text-white shadow-2xl">
      <div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#dc5c35]">Zona de entrega</p><h2 className="font-display text-3xl font-semibold">¿Dónde estás?</h2><p className="mt-1 text-xs text-[#a7adb8]">Elige tu dirección de Google y te decimos al momento si llegamos a tu puerta.</p></div><button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar dirección" className="grid h-9 w-9 place-items-center rounded-full border border-[#2c2f36] bg-[#171a20] text-white"><X className="h-4 w-4" /></button></div>
      <fieldset disabled={saving}>
        <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-[#23262e] bg-[#12141a] p-3"><div><p className="text-sm font-extrabold text-white">Usar mi ubicación actual</p><p className="text-xs text-[#a7adb8]">Si estás en un sitio distinto a tu domicilio habitual.</p></div><button type="button" onClick={() => void locate()} disabled={busy} className="rounded-xl bg-[#f5a623] px-3 py-2 text-xs font-extrabold text-[#171a20] disabled:opacity-50">{busy ? "Consultando…" : "Usar GPS"}</button></div>
        <div className="mt-3 rounded-2xl border border-[#23262e] bg-[#12141a] p-3">
          <label className="mb-1 block text-xs font-bold text-[#c8cdd6]">Dirección</label>
          {selected ? <input aria-label="Dirección" value={draft} onFocus={() => setSearching(true)} onChange={event => { const value = event.target.value; invalidate(); setSearching(true); setDraft(value); }} className="w-full bg-transparent py-2 text-sm text-white outline-none placeholder:text-[#7d8593]" /> : places ? <GooglePlacesAddressPrototype places={places} initialValue={draft} onInput={value => { invalidate(); setSearching(true); setDraft(value); }} onSelect={candidate => void applyGoogleSelection(candidate)} onError={() => { reportGoogleMapsFailure("Places Autocomplete", new Error("WIDGET_OR_PREDICTION_ERROR")); invalidate(); setError("No se pudieron cargar sugerencias. Busca otra dirección o llama a PIKI si el problema continúa."); }} /> : <p role="status" className="py-2 text-sm text-[#c8cdd6]">{placesFailed ? "Buscador no disponible" : "Cargando buscador…"}</p>}
          <div className="mt-3 grid grid-cols-2 gap-2"><label className="text-xs font-bold text-[#c8cdd6]">Código postal<input aria-label="Código postal" value={postalCode} onChange={event => { invalidate(); setPostalCode(event.target.value); }} inputMode="numeric" className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2 text-sm font-normal text-white outline-none placeholder:text-[#7d8593] focus:border-[#FFD72E]" /></label><label className="text-xs font-bold text-[#c8cdd6]">Localidad<input aria-label="Localidad" value={locality} onChange={event => { invalidate(); setLocality(event.target.value); }} className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2 text-sm font-normal text-white outline-none placeholder:text-[#7d8593] focus:border-[#FFD72E]" /></label></div>
          <div className="pt-[10px] pb-[5px]"><img src="/attribution/google-maps.svg" alt="Google Maps" className="h-[18px] w-auto rounded-sm bg-white/90 px-1 py-0.5" /></div>
        </div>
        {!selected && (searching || draft.trim()) ? <p className="mt-2 text-xs font-semibold text-[#ffc233]" role="status">Selecciona tu dirección en la lista de Google para continuar.</p> : !selected ? <p className="mt-2 text-xs text-[#a7adb8]">Escribe tu calle y número y elige tu dirección en la lista.</p> : pinPlacedByGoogle ? <p className="mt-2 flex items-center justify-between gap-3 text-xs text-[#c8cdd6]" role="status"><span>{initial.restored && draft === initial.street && !searching ? "Tu dirección guardada: solo pulsa el botón de abajo." : "Punto de entrega colocado en tu dirección de Google Maps."}</span><button type="button" onClick={enterMap} disabled={busy} className="shrink-0 text-xs font-bold text-[#f5a623] underline">Ajustar el punto en el mapa</button></p> : null}
        {pinNeedsMap && <p className="mt-2 text-xs font-semibold text-[#ffc233]" role="status">Coloca el pin en tu puerta para confirmar la dirección.</p>}
        {approximate && <p className="mt-2 text-xs text-[#a7adb8]">La dirección inversa es aproximada: puede ser un lugar cercano. Comprueba calle, número, CP y localidad.{gpsAccuracy !== null ? ` Precisión GPS aproximada: ${Math.round(gpsAccuracy)} m.` : ""}</p>}
        {selected?.numberMissing && <label className="mt-2 flex items-start gap-2 text-xs text-[#c8cdd6]"><input type="checkbox" checked={withoutNumber} onChange={event => setWithoutNumber(event.target.checked)} />Mi dirección no tiene número de calle</label>}
        <div className="mt-3 grid grid-cols-3 gap-2">{[["Portal", portal, setPortal], ["Planta", floor, setFloor], ["Puerta", door, setDoor]].map(([label, value, setter]) => <label key={label as string} className="text-xs font-bold text-[#c8cdd6]">{label as string}<input value={value as string} onChange={event => (setter as (value: string) => void)(event.target.value)} className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2 text-sm font-normal text-white outline-none placeholder:text-[#7d8593] focus:border-[#FFD72E]" /></label>)}</div>
        <label className="mt-3 block text-xs font-bold text-[#c8cdd6]">Indicaciones para el rider <span className="font-normal text-[#a7adb8]">(opcionales; solo para esta entrega)</span><textarea value={instructions} onChange={event => setInstructions(event.target.value)} maxLength={100} rows={2} placeholder="Ej.: llamar al timbre, 3º sin ascensor" className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2 text-sm font-normal text-white outline-none placeholder:text-[#7d8593] focus:border-[#FFD72E]" /></label>
        {differsFromDefault && <label className="mt-3 flex items-start gap-2 rounded-xl border border-[#2c2f36] bg-[#12141a] p-3 text-xs font-semibold text-[#c8cdd6]"><input type="checkbox" checked={keepAsDefault} onChange={event => setKeepAsDefault(event.target.checked)} className="mt-0.5" /><span>Guardar también como mi dirección habitual{!keepAsDefault ? " · ahora mismo usaremos esta solo para este pedido" : ""}</span></label>}
        {error && <p role="alert" className="mt-3 text-xs font-semibold text-[#ff7a59]">{error}</p>}
        {placesFailed && <button type="button" onClick={() => { setError(""); setPlacesAttempt(value => value + 1); }} className="mt-3 text-xs font-bold text-[#f5a623] underline">Reintentar buscador</button>}
        {error && <a href="tel:+34634038662" className="ml-3 text-xs font-bold text-[#f5a623] underline">Ayuda PIKI · 634 038 662</a>}
        {pinNeedsMap && <button type="button" onClick={enterMap} disabled={!selected || busy} className="mt-4 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] py-3 text-sm font-bold text-white disabled:opacity-50">Colocar el punto en el mapa</button>}
        <button type="button" onClick={save} disabled={!pinConfirmed || busy || saving} className="mt-4 w-full rounded-xl bg-[#f5a623] py-3 text-sm font-extrabold text-[#171a20] disabled:opacity-50">{saving ? "Guardando…" : saveLabel}</button>
        <p className="mt-2 text-center text-xs text-[#a7adb8]">{guest ? "La recordaremos en este dispositivo para tu próximo pedido. La disponibilidad se comprueba después." : rememberAsDefault ? "La guardaremos para próximos envíos." : "La usaremos solo en este pedido; tu domicilio habitual no cambia."}</p>

      </fieldset>
    </div>
  </div>;
}
