"use client";

import { Clock, ShieldCheck } from "lucide-react";
import { useT } from "@/lib/i18n/context";
import { formatFullDate } from "@/lib/format-date";

interface VerificationStatusProps {
  isVerified: boolean;
  verifiedBy?: string;
  verifiedAt?: number;
}

/** Account verification state: one icon in the state's colour, a title, a detail line. */
export const VerificationStatus = ({
  isVerified,
  verifiedBy,
  verifiedAt,
}: VerificationStatusProps) => {
  const { t, lang } = useT();

  const verifiedDate = verifiedAt
    ? lang === "he"
      ? formatFullDate(verifiedAt, lang)
      : new Date(verifiedAt).toLocaleDateString(
          lang === "fr" ? "fr-FR" : "en-GB",
          { day: "numeric", month: "short", year: "numeric" },
        )
    : null;

  const Icon = isVerified ? ShieldCheck : Clock;

  return (
    <div className="flex items-start gap-3">
      <Icon
        className={`mt-0.5 size-5 shrink-0 ${isVerified ? "text-success" : "text-warning"}`}
      />
      <div className="space-y-0.5">
        <p className="text-sm font-medium">
          {isVerified ? t.profile.verifiedAccount : t.profile.identityPending}
        </p>
        {isVerified && verifiedBy && verifiedDate ? (
          <p className="text-sm text-muted-foreground">
            {t.profile.verifiedByLabel}{" "}
            <span className="font-medium text-foreground">{verifiedBy}</span>
            {" · "}
            {verifiedDate}
          </p>
        ) : !isVerified ? (
          <p className="text-sm text-muted-foreground">
            {t.profile.manualReview}
          </p>
        ) : null}
      </div>
    </div>
  );
};
