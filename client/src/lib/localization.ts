export type PikiLanguage = {
  code: string;
  label: string;
  shortLabel: string;
  flag: string;
};

export const primaryPikiLanguages: readonly PikiLanguage[] = [
  { code: "es", label: "Español (España)", shortLabel: "ES", flag: "🇪🇸" },
  { code: "en", label: "English", shortLabel: "EN", flag: "🇬🇧" },
  { code: "de", label: "Deutsch", shortLabel: "DE", flag: "🇩🇪" },
  { code: "it", label: "Italiano", shortLabel: "IT", flag: "🇮🇹" },
  { code: "fr", label: "Français", shortLabel: "FR", flag: "🇫🇷" },
];

export const additionalPikiLanguages: readonly PikiLanguage[] = [
  { code: "ca", label: "Català", shortLabel: "CA", flag: "🏳️" },
  { code: "pt", label: "Português", shortLabel: "PT", flag: "🇵🇹" },
  { code: "nl", label: "Nederlands", shortLabel: "NL", flag: "🇳🇱" },
];

export const pikiLanguages = [
  ...primaryPikiLanguages,
  ...additionalPikiLanguages,
] as const;

export const PIKI_LANGUAGE_STORAGE_KEY = "piki-language";
export const PIKI_LANGUAGE_CHANGE_EVENT = "piki:language-change";

export function normalisePikiLanguage(value: unknown): string {
  const code = typeof value === "string" ? value.toLowerCase() : "";
  return pikiLanguages.some(language => language.code === code) ? code : "es";
}

export function getPikiLanguage(): string {
  try {
    return normalisePikiLanguage(
      localStorage.getItem(PIKI_LANGUAGE_STORAGE_KEY)
    );
  } catch {
    return "es";
  }
}

export function applyPikiLanguage(value: unknown): string {
  const language = normalisePikiLanguage(value);
  document.documentElement.lang = language;
  document.documentElement.dataset.pikiLanguage = language;
  return language;
}

export function savePikiLanguage(value: unknown): string {
  const language = applyPikiLanguage(value);
  try {
    localStorage.setItem(PIKI_LANGUAGE_STORAGE_KEY, language);
  } catch {
    // A blocked storage area should not prevent use of the selector in-session.
  }
  window.dispatchEvent(
    new CustomEvent<{ language: string }>(PIKI_LANGUAGE_CHANGE_EVENT, {
      detail: { language },
    })
  );
  return language;
}
