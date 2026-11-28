/**
 * Veredicto de cobertura que ve el cliente en cuanto elige una calle, antes de llenar la cesta.
 * No inventa cobertura: «covered» solo se alcanza cuando la API central respondió `covered: true`
 * para ese punto exacto; si no pudo comprobarlo se dice, sin asumir nada.
 */
export type CoverageState = "idle" | "checking" | "covered" | "not_covered" | "error";

export function coverageState(input: { hasPoint: boolean; loading: boolean; error: boolean; covered: boolean | null }): CoverageState {
  if (!input.hasPoint) return "idle";
  if (input.error) return "error";
  if (input.loading || input.covered === null) return "checking";
  return input.covered ? "covered" : "not_covered";
}

export const coverageCopy: Record<Exclude<CoverageState, "idle">, { title: string; detail: string; tone: "good" | "wait" | "bad" }> = {
  checking: { title: "Comprobando tu calle…", detail: "Un momento, vemos si llegamos a tu puerta.", tone: "wait" },
  covered: { title: "¡Sí, llegamos a tu puerta!", detail: "Elige tu restaurante y empieza tu pedido.", tone: "good" },
  not_covered: { title: "Todavía no llegamos a esta dirección", detail: "Prueba con otra calle o localidad. Seguimos ampliando la zona.", tone: "bad" },
  error: { title: "No hemos podido comprobar tu zona", detail: "Revisa tu conexión y vuelve a intentarlo.", tone: "bad" },
};
