/// <reference types="google.maps" />
import { useEffect, useRef } from "react";
import { loadGoogleMaps, reportGoogleMapsFailure } from "@/lib/googlePlacesLoader";
import { haversineMeters, riderInterpolationDurationMs, riderInterpolationEasing } from "@/lib/liveInterpolation";
import { cn } from "@/lib/utils";

type MapPoint = { lat: number; lng: number; label?: string; kind?: "rider" | "pickup" | "dropoff" | "restaurant" };

export interface MapViewProps {
  className?: string;
  initialCenter?: { lat: number; lng: number };
  initialZoom?: number;
  onMapReady?: (map: google.maps.Map) => void;
  points?: MapPoint[];
  route?: Array<{ lat: number; lng: number }>;
  interactive?: boolean;
  followRider?: boolean;
  /** Solo seguimiento en vivo: etiquetas fijas bajo los marcadores y moto persistente. */
  liveLabels?: boolean;
}

/** Paleta clásica de los mapas operativos (riders/cuenta); el en vivo usa ámbar. */
const CLASSIC_PALETTE: Record<NonNullable<MapPoint["kind"]>, string> = {
  rider: "#143b2b",
  pickup: "#FFD72E",
  dropoff: "#171715",
  restaurant: "#b86a36",
};

function markerLabel(point: MapPoint, index: number) {
  return point.kind === "rider" ? "R" : point.kind === "pickup" ? "P" : point.kind === "dropoff" ? "D" : String(index + 1);
}

function markerIcon(point: MapPoint, index: number, live = false): google.maps.Symbol {
  return {
    path: google.maps.SymbolPath.CIRCLE,
    fillColor: live ? "#F5A623" : CLASSIC_PALETTE[point.kind || "restaurant"],
    fillOpacity: 1,
    strokeColor: "#ffffff",
    strokeWeight: 3,
    scale: live ? 11 : 13,
    labelOrigin: new google.maps.Point(0, 1),
  };
}

/**
 * Pins del seguimiento en vivo (referencia live-tracking.png): pin ámbar con
 * icono oscuro — moto del rider, restaurante y casa del cliente. Se dibujan
 * como SVG data-URI para que el icono se vea dentro del pin.
 */
function livePinIcon(kind: MapPoint["kind"]): google.maps.Icon | undefined {
  const glyphs: Record<NonNullable<MapPoint["kind"]>, string> = {
    rider: '<path d="M12 2.6c.9 0 1.7.8 1.7 1.7 0 .5-.2.9-.5 1.2l2.5 3.7h2.5c.6 0 1 .4 1 1v1.6c0 .6-.4 1-1 1h-6.9l-1.5-2.2-1.5 2.2H5.6c-.5 0-.9-.4-.9-.9v-.8c0-.4.3-.7.7-.7h2.1l1.6-2.4c-.6-.3-1-1-1-1.7C8.1 3.4 8.9 2.6 12 2.6Z" fill="#171A20"/><circle cx="6.6" cy="15.4" r="2.1" fill="#171A20"/><circle cx="17.4" cy="15.4" r="2.1" fill="#171A20"/>',
    pickup: '<path d="M12 3.2c2.4 0 4.3 1.9 4.3 4.2 0 3-4.3 8.4-4.3 8.4s-4.3-5.4-4.3-8.4c0-2.3 1.9-4.2 4.3-4.2Z" fill="#171A20"/><circle cx="12" cy="7.6" r="1.5" fill="#F5A623"/>',
    dropoff: '<path d="M12 4.2 20 11v8.6c0 .8-.6 1.4-1.4 1.4h-4.4v-5.8h-4.4V21H5.4C4.6 21 4 20.4 4 19.6V11l8-6.8Z" fill="#171A20"/>',
    restaurant: '<path d="M12 3.2c2.4 0 4.3 1.9 4.3 4.2 0 3-4.3 8.4-4.3 8.4s-4.3-5.4-4.3-8.4c0-2.3 1.9-4.2 4.3-4.2Z" fill="#171A20"/><circle cx="12" cy="7.6" r="1.5" fill="#F5A623"/>',
  };
  const glyph = glyphs[kind || "restaurant"];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="60" viewBox="0 0 24 30"><path d="M12 1C6.5 1 2 5.5 2 11c0 7.2 10 18 10 18s10-10.8 10-18C22 5.5 17.5 1 12 1Z" fill="#F5A623" stroke="#0F1012" stroke-width="1.4"/>${glyph}</svg>`;
  return { url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`, scaledSize: new google.maps.Size(44, 55), anchor: new google.maps.Point(22, 52) };
}

/** Modo noche oficial del seguimiento en vivo (DESIGN_SYSTEM.md). */
const NIGHT_MAP_STYLES: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#15181d" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#15181d" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8b93a3" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#2a2d35" }] },
  { featureType: "administrative.land_parcel", elementType: "labels.text.fill", stylers: [{ color: "#6f7787" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#1b1e24" }] },
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#8b93a3" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#23262e" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#15181d" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#9aa3b2" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#2c2f36" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#1e2128" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0b0d12" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#5b6472" }] },
];

/**
 * Etiqueta fija bajo el marcador (referencia live-tracking.png).
 * Se dibuja como un div sobre el mapa, siempre visible sin tocar el marcador.
 */
function makeLabelDiv(text: string): HTMLDivElement {
  const el = document.createElement("div");
  el.textContent = text;
  el.style.cssText = [
    "transform:translate(-50%,0)",
    "background:rgba(15,16,18,.88)",
    "border:1px solid #2A2D35",
    "color:#fff",
    "font:600 11px/1.2 system-ui,-apple-system,'Segoe UI',sans-serif",
    "padding:3px 8px",
    "border-radius:999px",
    "white-space:nowrap",
    "box-shadow:0 2px 8px rgba(0,0,0,.45)",
  ].join(";");
  return el;
}

class LabelOverlay extends (window.google?.maps?.OverlayView ?? class {}) {
  private el: HTMLDivElement;
  private position: google.maps.LatLng;
  constructor(position: google.maps.LatLng, text: string) {
    super();
    this.position = position;
    this.el = makeLabelDiv(text);
  }
  onAdd() {
    this.getPanes()?.overlayMouseTarget.appendChild(this.el);
  }
  draw() {
    const proj = this.getProjection();
    if (!proj) return;
    const p = proj.fromLatLngToDivPixel(this.position);
    if (!p) return;
    this.el.style.left = `${p.x}px`;
    this.el.style.top = `${p.y + 14}px`;
    this.el.style.position = "absolute";
  }
  onRemove() {
    this.el.remove();
  }
  setPosition(position: google.maps.LatLng) {
    this.position = position;
    this.draw();
  }
  setText(text: string) {
    this.el.textContent = text;
  }
}

export function MapView({ className, initialCenter = { lat: 38.9908, lng: -0.5185 }, initialZoom = 14, onMapReady, points = [], route = [], interactive = true, followRider = false, liveLabels = false }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const overlaysRef = useRef<Array<google.maps.Marker | google.maps.Polyline>>([]);
  const infoWindowsRef = useRef<google.maps.InfoWindow[]>([]);
  // Modo en vivo: marcadores persistentes por kind para mover la moto sin recrear.
  const liveMarkersRef = useRef<Map<string, google.maps.Marker>>(new Map());
  const liveLabelsRef = useRef<Map<string, LabelOverlay>>(new Map());
  const liveRouteRef = useRef<google.maps.Polyline | null>(null);
  const animRef = useRef<number | null>(null);
  // Instante (performance.now()) de la última posición distinta del rider, para adaptar la duración del tramo.
  const lastRiderPointAtRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    void loadGoogleMaps().then(({ Map }) => {
      if (!active || !containerRef.current) return;
      const map = new Map(containerRef.current, {
        center: initialCenter,
        zoom: initialZoom,
        styles: liveLabels ? NIGHT_MAP_STYLES : undefined,
        backgroundColor: liveLabels ? "#0F1012" : undefined,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        clickableIcons: false,
        gestureHandling: interactive ? "greedy" : "none",
        zoomControl: interactive,
        disableDefaultUI: !interactive,
      });
      mapRef.current = map;
      onMapReady?.(map);
    }).catch(error => reportGoogleMapsFailure("Maps", error));
    return () => {
      active = false;
      if (animRef.current != null) window.cancelAnimationFrame(animRef.current);
      animRef.current = null;
      liveMarkersRef.current.forEach((m) => m.setMap(null));
      liveMarkersRef.current.clear();
      liveLabelsRef.current.forEach((l) => l.setMap(null));
      liveLabelsRef.current.clear();
      liveRouteRef.current?.setMap(null);
      liveRouteRef.current = null;
    };
  }, [initialZoom, interactive, onMapReady, liveLabels]);

  // --- Modo en vivo: la moto se mueve sobre el marcador existente (sin saltos) ---
  useEffect(() => {
    if (!liveLabels) return;
    const map = mapRef.current;
    if (!map || typeof window.google?.maps?.Marker === "undefined") return;

    const desired = new Map<string, MapPoint>();
    points.forEach((point, index) => {
      const key = point.kind || `point-${index}`;
      desired.set(key, point);
    });

    // Retirar los que ya no existen
    liveMarkersRef.current.forEach((marker, key) => {
      if (!desired.has(key)) {
        marker.setMap(null);
        liveMarkersRef.current.delete(key);
        liveLabelsRef.current.get(key)?.setMap(null);
        liveLabelsRef.current.delete(key);
        if (key === "rider") lastRiderPointAtRef.current = null;
      }
    });

    desired.forEach((point, key) => {
      const latLng = new google.maps.LatLng(point.lat, point.lng);
      let marker = liveMarkersRef.current.get(key);
      if (!marker) {
        marker = new google.maps.Marker({
          map,
          position: latLng,
          title: point.label || "Punto de ruta",
          icon: livePinIcon(point.kind) ?? markerIcon(point, 0, true),
          clickable: false,
        });
        liveMarkersRef.current.set(key, marker);
        if (point.label) {
          const overlay = new LabelOverlay(latLng, point.label);
          overlay.setMap(map);
          liveLabelsRef.current.set(key, overlay);
        }
      } else {
        marker.setTitle(point.label || "Punto de ruta");
        const label = liveLabelsRef.current.get(key);
        if (label && point.label) label.setText(point.label);
        if (key === "rider") {
          // Interpolación suave entre la posición anterior y el GPS nuevo. La
          // duración se adapta al intervalo entre posiciones y a la distancia
          // del tramo, para que con red lenta la velocidad visual siga siendo
          // realista en lugar de un salto de 900 ms seguido de 19 s parado.
          const from = marker.getPosition();
          if (from && (from.lat() !== point.lat || from.lng() !== point.lng)) {
            const now = performance.now();
            const distanceMeters = haversineMeters(
              { lat: from.lat(), lng: from.lng() },
              { lat: point.lat, lng: point.lng },
            );
            const duration = riderInterpolationDurationMs({
              lastDistinctAt: lastRiderPointAtRef.current,
              now,
              distanceMeters,
            });
            lastRiderPointAtRef.current = now;
            if (duration <= 0) {
              // Jitter de GPS en parado: recolocar sin bailar.
              if (animRef.current != null) window.cancelAnimationFrame(animRef.current);
              animRef.current = null;
              marker.setPosition(latLng);
              label?.setPosition(latLng);
            } else {
              const start = now;
              let lastPanAt = 0;
              const step = (frameNow: number) => {
                const t = Math.min(1, (frameNow - start) / duration);
                const eased = riderInterpolationEasing(t, duration);
                const lat = from.lat() + (point.lat - from.lat()) * eased;
                const lng = from.lng() + (point.lng - from.lng()) * eased;
                const pos = new google.maps.LatLng(lat, lng);
                marker!.setPosition(pos);
                label?.setPosition(pos);
                // La cámara sigue la posición interpolada (con throttle), no el destino.
                if (followRider && (t >= 1 || frameNow - lastPanAt >= 200)) {
                  lastPanAt = frameNow;
                  map.panTo(pos);
                }
                if (t < 1) {
                  animRef.current = window.requestAnimationFrame(step);
                } else {
                  animRef.current = null;
                }
              };
              if (animRef.current != null) window.cancelAnimationFrame(animRef.current);
              animRef.current = window.requestAnimationFrame(step);
            }
          }
        } else {
          marker.setPosition(latLng);
          liveLabelsRef.current.get(key)?.setPosition(latLng);
        }
      }
    });

    if (route.length > 1) {
      if (!liveRouteRef.current) {
        liveRouteRef.current = new google.maps.Polyline({
          map,
          path: route,
          geodesic: true,
          strokeColor: "#F5A623",
          strokeOpacity: 1,
          strokeWeight: 4,
        });
      } else {
        liveRouteRef.current.setPath(route);
      }
    } else if (liveRouteRef.current) {
      liveRouteRef.current.setMap(null);
      liveRouteRef.current = null;
    }

    const rider = points.find((point) => point.kind === "rider");
    // Si hay una animación en curso, la cámara ya sigue la posición interpolada.
    if (followRider && rider && animRef.current == null) map.panTo({ lat: rider.lat, lng: rider.lng });
  }, [liveLabels, followRider, points, route]);

  // --- Modo clásico (otros mapas): comportamiento anterior intacto ---
  useEffect(() => {
    if (liveLabels) return;
    const map = mapRef.current;
    if (!map) return;
    const rider = points.find((point) => point.kind === "rider");
    map.panTo(followRider && rider ? rider : initialCenter);
    map.setZoom(initialZoom);
    overlaysRef.current.forEach(overlay => overlay.setMap(null));
    infoWindowsRef.current.forEach(info => info.close());
    overlaysRef.current = [];
    infoWindowsRef.current = [];
    if (route.length > 1) {
      overlaysRef.current.push(new google.maps.Polyline({
        map,
        path: route,
        geodesic: true,
        strokeColor: "#171715",
        strokeOpacity: 0.85,
        strokeWeight: 5,
      }));
    }
    points.forEach((point, index) => {
      const marker = new google.maps.Marker({
        map,
        position: point,
        title: point.label || "Punto de ruta",
        label: { text: markerLabel(point, index), color: "#ffffff", fontWeight: "700", fontSize: "12px" },
        icon: markerIcon(point, index),
        clickable: Boolean(point.label),
      });
      overlaysRef.current.push(marker);
      if (point.label) {
        const info = new google.maps.InfoWindow({ content: `<span>${escapeHtml(point.label)}</span>` });
        marker.addListener("click", () => info.open({ map, anchor: marker }));
        infoWindowsRef.current.push(info);
      }
    });
    return () => {
      overlaysRef.current.forEach(overlay => overlay.setMap(null));
      infoWindowsRef.current.forEach(info => info.close());
      overlaysRef.current = [];
      infoWindowsRef.current = [];
    };
  }, [liveLabels, followRider, initialCenter, initialZoom, points, route]);

  return <div ref={containerRef} className={cn("h-[500px] w-full", liveLabels ? "bg-[#0F1012]" : "bg-[#e8f0e6]", className)} aria-label="Mapa de Google Maps" />;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] || character);
}

export function StaticRouteMap({ className, initialCenter = { lat: 38.9908, lng: -0.5185 }, initialZoom = 14, points = [], route = [] }: Omit<MapViewProps, "onMapReady">) {
  return <MapView className={className} initialCenter={initialCenter} initialZoom={initialZoom} points={points} route={route} interactive={false} />;
}
