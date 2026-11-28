import { createContext, useContext } from "react";

export const PikiReleaseCheckoutContext = createContext(true);

export function usePikiReleaseCheckoutReady() {
  return useContext(PikiReleaseCheckoutContext);
}
