/// <reference types="google.maps" />
import { useEffect, useRef, useState } from "react";
import { loadGoogleMaps, reportGoogleMapsFailure } from "@/lib/googlePlacesLoader";

type AddressPinMapProps = {
  latitude: number;
  longitude: number;
  onChange: (point: { latitude: number; longitude: number }) => void;
};

export function AddressPinMap({ latitude, longitude, onChange }: AddressPinMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markerRef = useRef<google.maps.Marker | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void loadGoogleMaps().then(({ Map }) => {
      if (!active || !containerRef.current) return;
      const position = { lat: latitude, lng: longitude };
      const map = new Map(containerRef.current, {
        center: position,
        zoom: 16,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        clickableIcons: false,
        gestureHandling: "greedy",
      });
      const marker = new google.maps.Marker({
        map,
        position,
        draggable: true,
        title: "Punto de entrega",
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          fillColor: "#dc5c35",
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 3,
          scale: 13,
        },
      });
      map.addListener("click", (event: google.maps.MapMouseEvent) => {
        if (!event.latLng) return;
        const next = { latitude: event.latLng.lat(), longitude: event.latLng.lng() };
        marker.setPosition({ lat: next.latitude, lng: next.longitude });
        onChange(next);
      });
      marker.addListener("dragend", () => {
        const point = marker.getPosition();
        if (point) onChange({ latitude: point.lat(), longitude: point.lng() });
      });
      mapRef.current = map;
      markerRef.current = marker;
    }).catch(error => {
      if (!active) return;
      reportGoogleMapsFailure("Maps", error);
      setError("Google Maps no está disponible. Comprueba la clave, la facturación y la cuota.");
    });
    return () => {
      active = false;
      markerRef.current?.setMap(null);
      markerRef.current = null;
      mapRef.current = null;
    };
  }, [onChange]);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;
    const position = { lat: latitude, lng: longitude };
    marker.setPosition(position);
    map.panTo(position);
  }, [latitude, longitude]);

  return <div className="overflow-hidden rounded-2xl border border-[#e9dfd5]">
    <p className="bg-white px-3 py-2 text-xs font-semibold text-[#526052]">Ajusta el pin arrastrándolo o toca el punto exacto en el mapa de Google.</p>
    {error ? <div className="grid h-52 place-items-center bg-[#f5f8f3] p-4 text-center text-xs text-[#8b3d26]" role="alert">{error}</div> : <div ref={containerRef} className="h-52 w-full bg-[#e8f0e6]" aria-label="Mapa de Google Maps para ajustar el punto de entrega" />}
  </div>;
}
