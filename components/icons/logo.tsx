"use client";

import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/context";

// Wordmark. Rendered inside links (navbar, footer, auth) — deliberately a
// <span>, not a heading, so pages keep a single meaningful <h1>.
export const Logo = ({ className }: { className?: string }) => {
  const { lang } = useT();

  return (
    <span className={cn("block text-2xl font-bold tracking-tight", className)}>
      {lang === "he" ? (
        <>
          אוהל <span className="text-primary">אברהם</span>
        </>
      ) : (
        <>
          Ohel<span className="text-primary">Avraham</span>
        </>
      )}
    </span>
  );
};
