import es from "./es.json";
import en from "./en.json";
import fr from "./fr.json";
import it from "./it.json";
import pt from "./pt.json";
import de from "./de.json";

export const joinLanguages = [
  { code: "es", label: "Español (España)" },
  { code: "en", label: "English" },
  { code: "fr", label: "Français" },
  { code: "it", label: "Italiano" },
  { code: "pt", label: "Português" },
  { code: "de", label: "Deutsch" },
] as const;
export type JoinLanguage = typeof joinLanguages[number]["code"];
export type JoinMessageKey = keyof typeof es;
export type JoinTranslator = (key: JoinMessageKey, parameters?: Record<string, string>) => string;
export const joinDictionaries: Record<JoinLanguage, Record<JoinMessageKey, string>> = { es, en, fr, it, pt, de };

export function normaliseJoinLanguage(value: unknown): JoinLanguage {
  const code = typeof value === "string" ? value.toLowerCase() : "";
  return joinLanguages.some(language => language.code === code) ? code as JoinLanguage : "es";
}

export function joinTranslator(language: JoinLanguage): JoinTranslator {
  return (key, parameters = {}) => joinDictionaries[language][key].replace(
    /\{(\w+)\}/g,
    (placeholder, name: string) => parameters[name] ?? placeholder,
  );
}

// Only our own literal messages have approved translations. Do not guess the
// meaning of remote error codes/free text or change the helper/API contracts.
const localErrorKeys: readonly JoinMessageKey[] = [
  "join.errors.submitTimeout", "join.errors.areasFallback", "join.errors.submitFallback",
  "join.areas.errors.connection", "join.areas.errors.http", "join.areas.errors.invalidResponse",
  "join.areas.errors.timeout", "join.receipt.errors.submit", "join.receipt.errors.unconfirmed",
];
export function localiseJoinError(message: string, t: JoinTranslator, fallback: JoinMessageKey): string {
  const key = localErrorKeys.find(candidate => es[candidate] === message);
  if (key) return t(key);
  // Keep the server detail visible (React escapes it), preceded by an actionable
  // explanation in the selected language. An unknown error never means success.
  return message ? `${t(fallback)} ${message}` : t(fallback);
}

export function localiseJoinReceipt(message: string | undefined, t: JoinTranslator, fallback: JoinMessageKey): string {
  if (!message) return t(fallback);
  const key = (["join.rider.receiptFallback", "join.partner.receiptFallback", "join.status.receivedToast"] as const)
    .find(candidate => es[candidate] === message);
  return key ? t(key) : `${t(fallback)} ${message}`;
}
