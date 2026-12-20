import { parsePublicWelcomePromotion, type PublicWelcomePromotion } from "@shared/publicWelcomePromotion";

export async function loadPublicWelcomePromotion(origin: string, signal: AbortSignal): Promise<PublicWelcomePromotion | null> {
  const response = await fetch(`${origin.replace(/\/$/, "")}/api/v1/public/promotions/welcome`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]), credentials: "omit", cache: "no-store", headers: { Accept: "application/json" },
  });
  if (!response.ok) return null;
  return parsePublicWelcomePromotion(await response.json());
}
