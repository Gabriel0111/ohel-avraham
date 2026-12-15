"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { format } from "date-fns";
import { enUS, fr, he } from "date-fns/locale";
import { buttonVariants } from "@/components/ui/button";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  Home,
  MapPin,
  User,
} from "lucide-react";
import { SearchBarTrigger } from "@/components/search/search-trigger";
import { EnumPill } from "@/components/ui/enum-pill";
import {
  EthnicityBadge,
  KashroutBadge,
  SectorBadge,
} from "@/components/ui/enum-badges";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useT } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import { useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

const emptySubscribe = () => () => {};

// The illustration shows THE single latest accepted invitation between a host
// and a guest, live from the backend. When a newer acceptance lands, the whole
// composition replays its spring entrance with a burst of sparkles — one
// deliberate "a new match just formed" moment; it never cycles on its own.
// Badges use the same enum values and localized system badges as the app.
type Person = {
  initials: string;
  name: string;
  /** City for the host, region for the guest. */
  sub: string;
  /** Kashrout enum value — hosts only (see app/enums/kashrout.ts). */
  kashrout?: string;
  /** Sector enum value — guests only (see app/enums/sector.ts). */
  sector?: string;
  /** Ethnicity enum value (see app/enums/ethnicity.ts). */
  ethnicity?: string;
};

type Match = { host: Person; guest: Person };

// Demo composition shown until a first real match exists in the database.
const FALLBACK_MATCH: Match = {
  host: {
    initials: "ML",
    name: "Moshé L.",
    sub: "Jérusalem",
    kashrout: "Mehadrin",
    ethnicity: "Ashkenazi",
  },
  guest: {
    initials: "SC",
    name: "Sarah C.",
    sub: "Jérusalem",
    sector: "Dati",
    ethnicity: "Sefardi",
  },
};

// The composition reads top to bottom as the story of a match:
// host → accepted invitation → guest, offset like a short conversation.

// One card of the composition. It enters once per match (the key change in
// HeroIllustration replays it), then stays still: no perpetual float.
function MatchCard({
  children,
  className,
  delay,
  entrance,
}: {
  children: ReactNode;
  className?: string;
  delay: number;
  /** Play the entrance: only for a match that arrives after the first load. */
  entrance: boolean;
}) {
  const reduce = useReducedMotion() ?? false;
  return (
    <motion.div
      className={className}
      initial={reduce || !entrance ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

// Shared source for the illustration and the plaque: the single latest
// accepted match, live. The subscription pushes a new value the moment a newer
// acceptance lands — that key change is the ONLY thing that replays the
// entrance transition (no autonomous carousel). Convex dedupes the underlying
// subscription across callers.
function useLatestMatch() {
  const { t, lang } = useT();
  const ill = t.hero.illustration;
  const latest = useQuery(api.requests.getLatestAcceptedMatch);
  // `mounted` gates client-only bits (the local-timezone timestamp) so SSR
  // never mismatches: false on the server snapshot, true after hydration.
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const match: Match = latest
    ? {
        host: {
          initials: latest.host.initials,
          name: latest.host.name ?? ill.hostLabel,
          sub: latest.host.city ?? "",
          kashrout: latest.host.kashrout,
          ethnicity: latest.host.ethnicity,
        },
        guest: {
          initials: latest.guest.initials,
          name: latest.guest.name ?? ill.guestLabel,
          sub: latest.guest.region ?? "",
          sector: latest.guest.sector,
          ethnicity: latest.guest.ethnicity,
        },
      }
    : FALLBACK_MATCH;
  // Keying by match id makes the composition remount (with transition) only
  // when the latest match actually changes.
  const matchKey = latest?.matchId ?? "fallback";

  const dateLocale = lang === "fr" ? fr : lang === "he" ? he : enUS;
  const matchedLabel =
    mounted && latest
      ? format(new Date(latest.matchedAt), "d MMM · HH:mm", {
          locale: dateLocale,
        })
      : null;

  return { match, matchKey, matchedLabel, loaded: latest !== undefined };
}

// The "latest match" plaque: live-pulse dot + label + timestamp in one quiet
// pill. Sits UNDER the illustration on desktop and under the CTAs on mobile
// (where the illustration is hidden). The timestamp crossfades when a newer
// match lands. The dot is static: it marks the item, it does not fake "live".
function LatestMatchPlaque({ className }: { className?: string }) {
  const { t } = useT();
  const { matchKey, matchedLabel } = useLatestMatch();

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2.5 rounded-full border border-border bg-card ps-3.5 pe-4 py-2",
        className,
      )}
    >
      <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden />
      <span className="text-xs font-semibold text-foreground whitespace-nowrap">
        {t.hero.illustration.latestMatch}
      </span>
      {matchedLabel && (
        <>
          <span className="h-3.5 w-px bg-border" aria-hidden />
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={matchKey}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground tabular-nums whitespace-nowrap"
            >
              <Clock className="size-3 shrink-0" />
              {matchedLabel}
            </motion.span>
          </AnimatePresence>
        </>
      )}
    </div>
  );
}

function HeroIllustration() {
  const { t } = useT();
  const ill = t.hero.illustration;
  const { match, matchKey, loaded } = useLatestMatch();
  // The first match shown after loading appears as-is; only a newer match
  // landing later replays the entrance (derived state, set during render).
  const [firstKey, setFirstKey] = useState<string | null>(null);
  if (loaded && firstKey === null) setFirstKey(matchKey);
  const entrance = firstKey !== null && matchKey !== firstKey;

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6">
      {/* Composition de la dernière rencontre. Elle se remonte par `matchKey` :
          chaque nouveau match fait sortir l'ancienne puis entrer la nouvelle.
          `initial={false}` : au premier affichage tout est visible d'emblée. */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={matchKey}
          // Space is reserved while the query loads, so nothing flashes or shifts.
          className={cn("flex flex-col gap-3", !loaded && "invisible")}
          initial={false}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
        >
          {/* ── HÔTE ── */}
          <MatchCard
            className="self-start"
            delay={0.2}
            entrance={entrance}
          >
            <div className="w-52 bg-card border border-border/70 rounded-xl p-3.5 shadow-sm">
              <div className="flex items-center gap-1.5 mb-3">
                <EnumPill color="sky" icon={Home}>
                  {ill.hostLabel}
                </EnumPill>
              </div>

              <div className="flex items-center gap-2.5 mb-3">
                <div className="size-9 rounded-full bg-primary flex items-center justify-center shrink-0">
                  <span className="text-primary-foreground font-bold text-xs">
                    {match.host.initials}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground">
                    {match.host.name}
                  </p>
                  <div className="flex items-center gap-0.5 mt-1">
                    <MapPin className="size-2.5 text-muted-foreground shrink-0" />
                    <span className="text-[11px] text-muted-foreground">
                      {match.host.sub}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {match.host.kashrout && (
                  <KashroutBadge value={match.host.kashrout} />
                )}
                {match.host.ethnicity && (
                  <EthnicityBadge value={match.host.ethnicity} />
                )}
                <span className="inline-flex items-center whitespace-nowrap rounded-full border border-transparent bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {ill.seats}
                </span>
              </div>
            </div>
          </MatchCard>

          {/* ── INVITATION ACCEPTÉE ── */}
          <MatchCard
            className="self-center"
            delay={0.42}
            entrance={entrance}
          >
            <div className="w-44 bg-primary rounded-xl p-3.5 shadow-sm">
              <div className="flex items-center gap-2 mb-2.5">
                <div className="size-7 rounded-full bg-primary-foreground/20 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="size-3.5 text-primary-foreground" />
                </div>
                <div>
                  <p className="text-xs font-bold text-primary-foreground">
                    {ill.invitation}
                  </p>
                  <p className="text-[11px] text-primary-foreground/70">
                    {ill.accepted}
                  </p>
                </div>
              </div>

              <div className="bg-primary-foreground/12 rounded-lg p-2.5">
                <p className="text-[11px] font-semibold text-primary-foreground">
                  {ill.fridayTime}
                </p>
                <div className="flex items-center gap-1 mt-0.5">
                  <MapPin className="size-2 text-primary-foreground/70 shrink-0" />
                  <p className="text-[11px] text-primary-foreground/80">
                    {match.host.sub}
                  </p>
                </div>
              </div>
            </div>
          </MatchCard>

          {/* ── INVITÉ ── */}
          <MatchCard
            className="self-end"
            delay={0.6}
            entrance={entrance}
          >
            <div className="w-44 bg-card border border-border/70 rounded-xl p-3.5 shadow-sm">
              <div className="flex items-center gap-1.5 mb-2.5">
                <EnumPill color="teal" icon={User}>
                  {ill.guestLabel}
                </EnumPill>
              </div>

              <div className="flex items-center gap-2 mb-2.5">
                <div className="size-8 rounded-full bg-guest flex items-center justify-center shrink-0">
                  <span className="text-white text-[10px] font-bold">
                    {match.guest.initials}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground">
                    {match.guest.name}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {match.guest.sub}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1 mb-2.5">
                {match.guest.sector && <SectorBadge value={match.guest.sector} />}
                {match.guest.ethnicity && (
                  <EthnicityBadge value={match.guest.ethnicity} />
                )}
              </div>

              <div className="flex items-center gap-1 pt-2 border-t border-border/60">
                <Flame className="size-2.5 text-warning shrink-0" />
                <span className="text-[11px] text-muted-foreground">
                  {ill.lookingForShabbat}
                </span>
              </div>
            </div>
          </MatchCard>
        </motion.div>
      </AnimatePresence>
      <LatestMatchPlaque className="self-center" />
    </div>
  );
}

export function HeroSection() {
  const { t } = useT();

  return (
    // First fold: the hero owns the full viewport below the fixed navbar
    // (4rem), its content centred within it. `svh` keeps mobile toolbars from
    // causing overflow; on short viewports the section simply grows.
    <section className="relative flex flex-col min-h-[calc(100svh-4rem)]">
      <div className="relative z-10 flex w-full flex-1 flex-col justify-center px-4 py-8 md:py-10">
        {/* Barre de recherche — point d'entrée principal, tout en haut */}
        <div
          className="mb-10 md:mb-12"
        >
          <SearchBarTrigger />
        </div>

        <div className="grid md:grid-cols-2 gap-10 lg:gap-16 items-center">
          {/* Gauche — texte */}
          <div className="flex flex-col gap-7">
            <h1
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-foreground leading-[1.1] text-balance"
            >
              {t.hero.titleLine1}{" "}
              <span className="text-primary">{t.hero.titleHighlight}</span>
              <br />
              {t.hero.titleLine2}
            </h1>

            <p
              className="text-lg text-muted-foreground leading-relaxed max-w-lg"
            >
              {t.hero.description}
            </p>

            <div
              className="flex flex-col sm:flex-row gap-3"
            >
              <Link
                href="/sign-up"
                className={buttonVariants({
                  size: "lg",
                  className:
                    "group text-base px-8 h-12 gap-2 rounded-lg",
                })}
              >
                {t.hero.getStarted}
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>

            {/* Mobile: the illustration is hidden, so the live "latest match"
                plaque carries the social proof here instead. */}
            <div
              className="md:hidden"
            >
              <LatestMatchPlaque />
            </div>
          </div>

          {/* Droite — illustration (desktop) */}
          <div
            className="hidden md:block"
          >
            <HeroIllustration />
          </div>
        </div>
      </div>
    </section>
  );
}
