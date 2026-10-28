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
});
