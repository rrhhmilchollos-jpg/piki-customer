import { useEffect, useMemo } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { LatLngTuple } from "leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

type AddressPinMapProps = {
  latitude: number;
  longitude: number;
  onChange: (point: { latitude: number; longitude: number }) => void;
};

const addressPin = L.divIcon({
  className: "piki-address-pin",
  html: '<span style="display:block;width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#dc5c35;border:3px solid white;box-shadow:0 3px 12px #0005"></span>',
  iconSize: [30, 30],
  iconAnchor: [15, 30],
});

function ClickToPlace({ onChange }: Pick<AddressPinMapProps, "onChange">) {
  useMapEvents({ click: ({ latlng }) => onChange({ latitude: latlng.lat, longitude: latlng.lng }) });
  return null;
}

function Recenter({ latitude, longitude }: Pick<AddressPinMapProps, "latitude" | "longitude">) {
  const map = useMap();
  useEffect(() => { map.panTo([latitude, longitude]); }, [map, latitude, longitude]);
  return null;
}

export function AddressPinMap({ latitude, longitude, onChange }: AddressPinMapProps) {
  const center = useMemo<LatLngTuple>(() => [latitude, longitude], [latitude, longitude]);
  return <div className="overflow-hidden rounded-2xl border border-[#e9dfd5]">
    <p className="bg-white px-3 py-2 text-xs font-semibold text-[#526052]">Ajusta el pin arrastrándolo o toca el punto exacto en el mapa.</p>
    <MapContainer center={center} zoom={16} scrollWheelZoom={false} className="h-52 w-full">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <ClickToPlace onChange={onChange} />
      <Recenter latitude={latitude} longitude={longitude} />
      <Marker position={center} icon={addressPin} draggable eventHandlers={{ dragend: (event) => {
        const point = event.target.getLatLng();
        onChange({ latitude: point.lat, longitude: point.lng });
      } }} />
    </MapContainer>
  </div>;
}
