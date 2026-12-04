import { useEffect, useState } from "react";
import {
  buildRestaurantMonogram,
  resolveRestaurantLogoUrl,
  type RestaurantMediaInput,
} from "@/lib/restaurantMedia";

interface RestaurantAvatarProps {
  restaurant: Pick<RestaurantMediaInput, "name" | "slug" | "cuisine" | "category" | "logoUrl">;
  className?: string;
}

export function RestaurantAvatar({ restaurant, className = "" }: RestaurantAvatarProps) {
  const logoUrl = resolveRestaurantLogoUrl(restaurant);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [logoUrl]);

  if (logoUrl && !logoFailed) {
    return (
      <div
        className={`grid h-12 w-12 place-items-center overflow-hidden rounded-2xl border-2 border-white bg-white shadow-[0_6px_16px_rgba(23,23,21,.18)] ${className}`.trim()}
      >
        <img
          src={logoUrl}
          alt={`Logo de ${restaurant.name}`}
          loading="lazy"
          decoding="async"
          onError={() => setLogoFailed(true)}
          className="h-full w-full object-contain p-1"
        />
      </div>
    );
  }

  const monogram = buildRestaurantMonogram(restaurant);

  return (
    <div
      role="img"
      aria-label={monogram.label}
      style={{
        backgroundColor: monogram.bg,
        color: monogram.fg,
        boxShadow: `0 6px 16px rgba(23, 23, 21, 0.22), inset 0 0 0 1px ${monogram.ring}`,
      }}
      className={`grid h-12 w-12 select-none place-items-center overflow-hidden rounded-2xl border-2 border-white font-display text-sm font-extrabold tracking-[0.06em] ${className}`.trim()}
    >
      <span>{monogram.initials}</span>
    </div>
  );
}
