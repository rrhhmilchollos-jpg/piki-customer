/// <reference types="google.maps" />
import { useEffect, useRef } from "react";
import { loadGoogleMaps, reportGoogleMapsFailure } from "@/lib/googlePlacesLoader";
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
}

const palette: Record<NonNullable<MapPoint["kind"]>, string> = {
  rider: "#143b2b",
  pickup: "#FFD72E",
  dropoff: "#171715",
  restaurant: "#b86a36",
};

function markerLabel(point: MapPoint, index: number) {
  return point.kind === "rider" ? "R" : point.kind === "pickup" ? "P" : point.kind === "dropoff" ? "D" : String(index + 1);
}

function markerIcon(point: MapPoint, index: number): google.maps.Symbol {
  return {
    path: google.maps.SymbolPath.CIRCLE,
    fillColor: palette[point.kind || "restaurant"],
    fillOpacity: 1,
    strokeColor: "#ffffff",
    strokeWeight: 3,
    scale: 13,
    labelOrigin: new google.maps.Point(0, 1),
  };
}

export function MapView({ className, initialCenter = { lat: 38.9908, lng: -0.5185 }, initialZoom = 14, onMapReady, points = [], route = [], interactive = true, followRider = false }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const overlaysRef = useRef<Array<google.maps.Marker | google.maps.Polyline>>([]);
  const infoWindowsRef = useRef<google.maps.InfoWindow[]>([]);

  useEffect(() => {
    let active = true;
    void loadGoogleMaps().then(({ Map }) => {
      if (!active || !containerRef.current) return;
      const map = new Map(containerRef.current, {
        center: initialCenter,
        zoom: initialZoom,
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
    return () => { active = false; };
  }, [initialZoom, interactive, onMapReady]);

  useEffect(() => {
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
  }, [followRider, initialCenter, initialZoom, points, route]);

  return <div ref={containerRef} className={cn("h-[500px] w-full bg-[#e8f0e6]", className)} aria-label="Mapa de Google Maps" />;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>\"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] || character);
}

export function StaticRouteMap({ className, initialCenter = { lat: 38.9908, lng: -0.5185 }, initialZoom = 14, points = [], route = [] }: Omit<MapViewProps, "onMapReady">) {
  return <MapView className={className} initialCenter={initialCenter} initialZoom={initialZoom} points={points} route={route} interactive={false} />;
}
