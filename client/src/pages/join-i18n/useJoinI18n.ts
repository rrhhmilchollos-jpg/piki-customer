import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyPikiLanguage, getPikiLanguage, PIKI_LANGUAGE_CHANGE_EVENT, savePikiLanguage,
} from "@/lib/localization";
import { joinTranslator, normaliseJoinLanguage, type JoinLanguage } from "./messages";

export function getJoinLanguage(search = typeof location === "undefined" ? "" : location.search): JoinLanguage {
  const query = new URLSearchParams(search);
  return normaliseJoinLanguage(query.has("lang") ? query.get("lang") : getPikiLanguage());
}

export function replaceJoinLanguageQuery(language: JoinLanguage): void {
  const url = new URL(window.location.href);
  url.searchParams.set("lang", language);
  // Do not navigate/remount, lose other query parameters, or drop #riders/#partners.
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

export function useJoinI18n() {
  const [language, setLanguage] = useState<JoinLanguage>(() => getJoinLanguage());
  const languageRef = useRef(language);
  languageRef.current = language;

  useEffect(() => {
    const initial = getJoinLanguage();
    setLanguage(initial);
    languageRef.current = initial;
    applyPikiLanguage(initial);
    // Reuse the site preference; an unsupported global preference still falls
    // back to Spanish on this page without deleting ca/nl support elsewhere.
    if (new URLSearchParams(window.location.search).has("lang")) savePikiLanguage(initial);
    const onLanguageChange = (event: Event) => {
      const next = normaliseJoinLanguage((event as CustomEvent<{ language: string }>).detail?.language);
      languageRef.current = next;
      setLanguage(next);
      applyPikiLanguage(next);
      replaceJoinLanguageQuery(next);
    };
    const onPopState = () => {
      const next = getJoinLanguage();
      languageRef.current = next;
      setLanguage(next);
      applyPikiLanguage(next);
    };
    window.addEventListener(PIKI_LANGUAGE_CHANGE_EVENT, onLanguageChange);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener(PIKI_LANGUAGE_CHANGE_EVENT, onLanguageChange);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  const changeLanguage = useCallback((value: string) => {
    const next = normaliseJoinLanguage(value);
    languageRef.current = next;
    setLanguage(next);
    replaceJoinLanguageQuery(next);
    savePikiLanguage(next);
  }, []);
  // Async receipts/timeouts must use the language selected when they finish,
  // not the language captured at the start of a request. No request is replayed.
  const currentTranslator = useCallback(() => joinTranslator(languageRef.current), []);
  return { language, t: joinTranslator(language), changeLanguage, currentTranslator };
}
