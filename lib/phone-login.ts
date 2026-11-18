// Phone + password sign-in for users without email (kosher phones, added by
// an import script). Better Auth only knows email/password, so each such user
// gets a synthetic, never-mailed email derived from their phone number. The
// login form accepts a phone number in the email field and maps it here.
// Dependency-free so both the Next.js app and Convex functions can import it.

export const PHONE_LOGIN_DOMAIN = "phone.ohel-avraham.local";

const PHONE_LIKE = /^\+?[\d\s\-().]{8,}$/;

/**
 * Normalizes a phone number to international digits without "+"
 * (e.g. "052-123-4567" / "+972 52 123 4567" → "972521234567"). Local numbers
 * starting with "0" are treated as Israeli. Returns null when the input isn't
 * a plausible phone number.
 */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  if (!PHONE_LIKE.test(trimmed)) return null;

  let digits = trimmed.replace(/\D/g, "");
  if (!trimmed.startsWith("+")) {
    if (digits.startsWith("00")) digits = digits.slice(2);
    else if (digits.startsWith("0")) digits = `972${digits.slice(1)}`;
  }

  return digits.length >= 11 && digits.length <= 15 ? digits : null;
}

export function toPhoneLoginEmail(phone: string): string | null {
  const digits = normalizePhone(phone);
  return digits ? `${digits}@${PHONE_LOGIN_DOMAIN}` : null;
}

export function isPhoneLoginEmail(email: string): boolean {
  return email.toLowerCase().endsWith(`@${PHONE_LOGIN_DOMAIN}`);
}
