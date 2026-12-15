import { z } from "zod";
import type { ValidationMessages } from "@/lib/i18n/translations";

/** Phone number field shared by the host and guest forms (international format). */
export const buildPhoneSchema = (m: ValidationMessages) =>
  z
    .string({ message: m.phoneInvalid })
    .min(9, m.phoneInvalid)
    .regex(/^[0-9\-+()\s]+$/, m.phoneInvalid);
