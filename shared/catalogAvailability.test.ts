import { describe, expect, it } from "vitest";
import {
  getRestaurantUnavailableLabel,
  isRestaurantOrderable,
} from "./catalogAvailability";

describe("catalogue availability presentation", () => {
  it("uses the canonical human label instead of the raw coming-soon reason", () => {
    expect(
      getRestaurantUnavailableLabel({
        availabilityStatus: "coming_soon",
        availabilityLabel: "Disponible muy pronto",
        reason: "coming_soon",
      })
    ).toBe("Disponible muy pronto");
  });

  it("never renders a technical coming-soon flag as the customer label", () => {
    expect(
      getRestaurantUnavailableLabel({
        availabilityStatus: "coming_soon",
        availabilityLabel: "COMING_SOON",
        reason: "coming_soon",
      })
    ).toBe("Disponible muy pronto");
  });

  it("uses the published operational state to describe a closed restaurant", () => {
    expect(
      getRestaurantUnavailableLabel({
        availabilityStatus: "available",
        isOpen: false,
        withinHours: false,
        canOrder: false,
        reason: "outside_hours",
      })
    ).toBe("Cerrado ahora");
  });

  it("keeps the menu action governed by the canonical orderability signal", () => {
    expect(
      isRestaurantOrderable({ canOrder: true, onboardingStatus: "approved" })
    ).toBe(true);
    expect(
      isRestaurantOrderable({ canOrder: false, onboardingStatus: "approved" })
    ).toBe(false);
  });

  it("never lets canOrder override a pending lifecycle or a closed business", () => {
    expect(isRestaurantOrderable({ canOrder: true, availabilityStatus: "coming_soon" })).toBe(false);
    expect(isRestaurantOrderable({ canOrder: true, isActive: false })).toBe(false);
    expect(isRestaurantOrderable({ canOrder: true, onboardingStatus: "pending_review" })).toBe(false);
    expect(isRestaurantOrderable({ orderable: true, onboardingStatus: "rejected" })).toBe(false);
    expect(isRestaurantOrderable({ canOrder: true, isOpen: false })).toBe(false);
    expect(isRestaurantOrderable({ canOrder: true, withinHours: false })).toBe(false);
  });

  it("blocks an explicitly empty menu instead of offering nonexistent products", () => {
    expect(isRestaurantOrderable({ canOrder: true, menu: [] })).toBe(false);
    expect(getRestaurantUnavailableLabel({ menu: [] })).toBe("Carta pendiente de publicación");
    expect(getRestaurantUnavailableLabel({ availabilityStatus: "coming_soon", menu: [] })).toBe("Disponible muy pronto");
  });
});
