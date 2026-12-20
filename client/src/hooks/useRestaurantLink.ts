import { useCallback, useEffect, useState } from "react";
import { restaurantIdentifierFromSearch, restaurantLinkIdentifier } from "@/lib/restaurantLinks";

export function useRestaurantLink() {
  const [request, setRequest] = useState(() => ({ identifier: restaurantIdentifierFromSearch(window.location.search), version: 0 }));
  const open = useCallback((value: unknown) => {
    const identifier = restaurantLinkIdentifier(value);
    if (identifier) setRequest(current => ({ identifier, version: current.version + 1 }));
  }, []);
  useEffect(() => {
    const fromEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string; slug?: string }>).detail;
      open(detail?.id ?? detail?.slug);
    };
    const fromHistory = () => setRequest(current => ({ identifier: restaurantIdentifierFromSearch(window.location.search), version: current.version + 1 }));
    window.addEventListener("piki:open-restaurant", fromEvent);
    window.addEventListener("popstate", fromHistory);
    return () => { window.removeEventListener("piki:open-restaurant", fromEvent); window.removeEventListener("popstate", fromHistory); };
  }, [open]);
  return { request, open };
}
