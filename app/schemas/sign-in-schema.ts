import { z } from "zod";
import type { ValidationMessages } from "@/lib/i18n/translations";
import { normalizePhone } from "@/lib/phone-login";

// Built from the active language's messages (mirrors buildHostSchema /
// buildGuestSchema) so validation errors are localized.
// The email field also silently accepts a phone number (see lib/phone-login).
export const buildSignInSchema = (m: ValidationMessages) =>
  z.object({
    email: z
      .string()
      .trim()
      .refine(
        (value) =>
          z.email().safeParse(value).success || normalizePhone(value) !== null,
        m.emailInvalid,
      ),
    password: z.string().min(8, m.passwordMin),
  });

export type SignInSchema = z.infer<ReturnType<typeof buildSignInSchema>>;

export const signInSchemaDV: SignInSchema = {
  email: "",
  password: "",
};
