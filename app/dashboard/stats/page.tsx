"use client";

import { useEffect, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Activity, Eye, ShieldAlert, UserCheck, Users } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { Card, CardContent } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { PageHeader } from "@/app/dashboard/_components/dashboard-page-ui/page-header";
import { PageSection } from "@/app/dashboard/_components/dashboard-page-ui/page-section";
import { useT } from "@/lib/i18n/context";
import { dateLocaleTag } from "@/lib/format-date";
import { cn } from "@/lib/utils";

// Stats are bucketed in Israel time (see convex/analytics.ts).
const ISRAEL_TZ = "Asia/Jerusalem";
// Re-evaluates "online now" even when no heartbeat lands.
const TICK_MS = 15_000;

type Bucket = {
  start: number;
  visitors: number;
  members: number;
  pageViews: number;
};

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);
  return now;
}

function StatTile({
  label,
  value,
  detail,
  icon: Icon,
  live,
}: {
  label: string;
  value: number;
  detail?: string;
  icon: ComponentType<{ className?: string }>;
  live?: boolean;
}) {
  return (
    <Card className="border-border/60">
      <CardContent>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1.5">
              {live && (
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-green-500 opacity-60 motion-reduce:animate-none" />
                  <span className="relative inline-flex size-2 rounded-full bg-green-500" />
                </span>
              )}
              {label}
            </p>
            <p className="text-3xl font-bold text-foreground tabular-nums">
              {value}
            </p>
            {detail && (
              <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
            )}
          </div>
          <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
            <Icon className="size-5 text-primary" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Single-series bar chart (unique visitors): one hue, thin bars with a 2px
// gap, a hover tooltip per bar. Time always reads left→right, even in Hebrew.
function BarChart({
  buckets,
  label,
  tooltipTitle,
  tickEvery,
}: {
  buckets: Bucket[];
  label: (start: number) => string;
  tooltipTitle: (start: number) => string;
  tickEvery: number;
}) {
  const { t } = useT();
  const max = Math.max(1, ...buckets.map((b) => b.visitors));
  const total = buckets.reduce((sum, b) => sum + b.visitors, 0);

  return (
    <div dir="ltr">
      <div className="mb-2 flex items-baseline justify-between text-xs text-muted-foreground">
        <span>
          {t.stats.total}:{" "}
          <span className="font-semibold text-foreground tabular-nums">
            {total}
          </span>
        </span>
        <span className="tabular-nums">
          {t.stats.max} {max}
        </span>
      </div>
      <div className="flex h-40 items-end gap-0.5 border-b border-border">
        {buckets.map((b) => (
          <Tooltip key={b.start}>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="group flex h-full min-w-0 flex-1 items-end focus-visible:outline-none"
                aria-label={`${tooltipTitle(b.start)}: ${b.visitors} ${t.stats.visitors}`}
              >
                <span
                  className={cn(
                    "w-full rounded-t-[4px] bg-primary/80 transition-colors group-hover:bg-primary group-focus-visible:bg-primary",
                    b.visitors === 0 && "bg-border",
                  )}
                  style={{
                    height:
                      b.visitors === 0 ? 2 : `${(b.visitors / max) * 100}%`,
                  }}
                />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              <p className="font-semibold">{tooltipTitle(b.start)}</p>
              <p className="tabular-nums">
                {t.stats.visitors}: {b.visitors}
              </p>
              <p className="tabular-nums">
                {t.stats.members}: {b.members}
              </p>
              <p className="tabular-nums">
                {t.stats.pageViews}: {b.pageViews}
              </p>
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
      <div className="mt-1.5 flex gap-0.5 text-[10px] text-muted-foreground tabular-nums">
        {buckets.map((b, i) => (
          <span key={b.start} className="min-w-0 flex-1 text-center">
            {i % tickEvery === 0 ? label(b.start) : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function StatsPage() {
  const { t, lang } = useT();
  const router = useRouter();
  const currentUser = useQuery(api.users.getCurrentUser);
  const isAdmin = currentUser?.role === "admin";
  const now = useNow();
  const stats = useQuery(
    api.analytics.getVisitorStats,
    isAdmin ? { now } : "skip",
  );
  const [range, setRange] = useState<7 | 30>(7);

  useEffect(() => {
    if (currentUser !== undefined && !isAdmin) {
      router.replace("/dashboard");
    }
  }, [currentUser, isAdmin, router]);

  if (currentUser === undefined) {
    return (
      <div className="flex items-center justify-center flex-1 py-20">
        <Spinner className="size-6" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center flex-1 py-20 gap-4 text-center">
        <div className="size-14 rounded-full bg-destructive/10 flex items-center justify-center">
          <ShieldAlert className="size-6 text-destructive" />
        </div>
        <div className="space-y-1">
          <p className="font-semibold text-foreground">
            {t.people.accessDenied}
          </p>
          <p className="text-sm text-muted-foreground">
            {t.people.accessDeniedDesc}
          </p>
        </div>
      </div>
    );
  }

  const locale = dateLocaleTag(lang);
  const hourFmt = new Intl.DateTimeFormat(locale, {
    timeZone: ISRAEL_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const dayFmt = new Intl.DateTimeFormat(locale, {
    timeZone: ISRAEL_TZ,
    day: "numeric",
    month: "numeric",
  });
  const dayLongFmt = new Intl.DateTimeFormat(locale, {
    timeZone: ISRAEL_TZ,
    weekday: "short",
    day: "numeric",
    month: "long",
  });
  const hourRange = (start: number) =>
    `${hourFmt.format(start)}–${hourFmt.format(start + 60 * 60 * 1000)}`;

  const today = stats?.days.at(-1);
  const days = stats?.days.slice(-range) ?? [];

  return (
    <div>
      <PageHeader title={t.stats.title} subtitle={t.stats.desc} />

      {stats === undefined ? (
        <div className="flex items-center justify-center py-20">
          <Spinner className="size-6" />
        </div>
      ) : (
        <div className="flex flex-col">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatTile
              live
              icon={Activity}
              label={t.stats.onlineNow}
              value={stats.online.total}
              detail={t.stats.onlineDetail
                .replace("{members}", String(stats.online.members))
                .replace(
                  "{anonymous}",
                  String(stats.online.total - stats.online.members),
                )}
            />
            <StatTile
              icon={Users}
              label={t.stats.visitorsToday}
              value={today?.visitors ?? 0}
            />
            <StatTile
              icon={Eye}
              label={t.stats.pageViewsToday}
              value={today?.pageViews ?? 0}
            />
            <StatTile
              icon={UserCheck}
              label={t.stats.membersToday}
              value={today?.members ?? 0}
            />
          </div>

          <PageSection title={t.stats.last24h} description={t.stats.last24hDesc}>
            <BarChart
              buckets={stats.hours}
              label={(start) => hourFmt.format(start)}
              tooltipTitle={hourRange}
              tickEvery={4}
            />
          </PageSection>

          <PageSection
            title={t.stats.history}
            description={t.stats.historyDesc}
            action={
              <div className="inline-flex items-center rounded-xl border border-border bg-muted/50 p-1 gap-0.5">
                {([7, 30] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRange(r)}
                    aria-pressed={range === r}
                    className={cn(
                      "px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer",
                      range === r
                        ? "bg-background shadow-sm text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {r === 7 ? t.stats.days7 : t.stats.days30}
                  </button>
                ))}
              </div>
            }
          >
            <BarChart
              buckets={days}
              label={(start) => dayFmt.format(start)}
              tooltipTitle={(start) => dayLongFmt.format(start)}
              tickEvery={range === 7 ? 1 : 5}
            />
          </PageSection>
        </div>
      )}
    </div>
  );
}
