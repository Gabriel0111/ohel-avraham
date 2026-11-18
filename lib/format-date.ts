import { enUS, fr, he, type Locale } from "date-fns/locale";
import type { Language } from "@/lib/i18n/translations";

/** BCP 47 tag for `Intl` / `toLocaleDateString` in the active language. */
export function dateLocaleTag(lang: Language): string {
  return lang === "he" ? "he-IL" : lang === "fr" ? "fr-FR" : "en-US";
}

/** date-fns locale (calendars, `format`) for the active language. */
export function dateFnsLocale(lang: Language): Locale {
  return lang === "he" ? he : lang === "fr" ? fr : enUS;
}

/**
 * Full date with the weekday. Hebrew uses the Israeli form
 * "יום א׳ 18 בספטמבר 2026" — Intl inserts a comma after the weekday, which
 * Israeli usage drops.
 */
export function formatFullDate(ms: number, lang: Language): string {
  const formatted = new Date(ms).toLocaleDateString(dateLocaleTag(lang), {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return lang === "he" ? formatted.replace(",", "") : formatted;
}
