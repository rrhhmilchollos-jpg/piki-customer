/// <reference types="google.maps" />
import { useEffect, useRef } from "react";
import { readGooglePrediction, type GoogleAddressCandidate } from "@/lib/googlePlacesAddress";

/** The widget and its results are unmounted before the separate map view. */
export function GooglePlacesAddressPrototype({ places, initialValue, onSelect, onInput, onError }: {
  places: google.maps.PlacesLibrary;
  initialValue: string;
  onSelect: (candidate: GoogleAddressCandidate) => void;
  onInput: (value: string) => void;
  onError: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onSelect, onInput, onError });
  callbacks.current = { onSelect, onInput, onError };
  const initial = useRef(initialValue);

  useEffect(() => {
    if (!container.current) return;
    let active = true;
    let sequence = 0;
    const widget = new places.PlaceAutocompleteElement({
      includedRegionCodes: ["es"],
      locationBias: { center: { lat: 38.9903, lng: -0.5211 }, radius: 20000 },
      value: initial.current,
    });
    widget.placeholder = "Busca tu calle y número";
    widget.setAttribute("aria-label", "Busca tu dirección de entrega");
    widget.style.width = "100%";
    const input = () => { sequence++; callbacks.current.onInput(widget.value || ""); };
    const select = async (event: Event) => {
      const current = ++sequence;
      const selectedValue = widget.value;
      try {
        const prediction = (event as google.maps.places.PlacePredictionSelectEvent).placePrediction;
        const candidate = await readGooglePrediction(prediction);
        if (!active || current !== sequence || selectedValue !== widget.value) return;
        if (candidate) callbacks.current.onSelect(candidate); else callbacks.current.onError();
      } catch { if (active && current === sequence) callbacks.current.onError(); }
    };
    const failed = () => { sequence++; if (active) callbacks.current.onError(); };
    widget.addEventListener("input", input);
    widget.addEventListener("gmp-error", failed);
    widget.addEventListener("gmp-select", select);
    container.current.append(widget);
    return () => {
      active = false; sequence++;
      widget.removeEventListener("input", input);
      widget.removeEventListener("gmp-select", select);
      widget.removeEventListener("gmp-error", failed);
      widget.remove();
    };
  }, [places]);

  return <div ref={container} />;
}
