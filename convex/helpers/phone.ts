import { ConvexError } from "convex/values";

/**
 * Server-side guard for a phone number sent by the client: trims it and
 * rejects anything that isn't a plausible international number (9–15 digits,
 * E.164 bounds). The form already validates; this keeps bad data out of the
 * table when the client is bypassed.
 */
export function requireValidPhone(phone: string): string {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 15) {
    throw new ConvexError({ code: "phoneRequired" });
  }
  return trimmed;
}
