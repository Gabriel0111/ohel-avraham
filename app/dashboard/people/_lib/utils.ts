import type { Language } from "@/lib/i18n/translations";
import { dateLocaleTag, formatFullDate } from "@/lib/format-date";

export function getInitials(name?: string) {
  if (!name) return "?";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function formatDate(timestamp: number, lang: Language) {
  // Hebrew: the Israeli full form ("יום א׳ 18 בספטמבר 2026").
  if (lang === "he") return formatFullDate(timestamp, lang);
  return new Date(timestamp).toLocaleDateString(dateLocaleTag(lang), {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function mapsUrl(address: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export function computeAge(dobMs: number): number {
  const dob = new Date(dobMs);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}
