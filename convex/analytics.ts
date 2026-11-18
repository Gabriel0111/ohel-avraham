import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";

// Anonymous visitor analytics for the admin stats page. Each browser carries a
// random `visitorId` (localStorage, no cookie, no IP). The client sends:
//  - `trackPageView` on every route change,
//  - `heartbeat` every HEARTBEAT_MS while the tab is visible.
// Both refresh the visitor's presence and count them once per hour/day bucket.

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
// Client heartbeat is 30s; a little slack for throttled background timers.
const ONLINE_WINDOW_MS = 70 * 1000;
const SEEN_RETENTION_MS = 2 * DAY;
const PRESENCE_RETENTION_MS = DAY;
const CLEANUP_BATCH = 500;
const ISRAEL_TZ = "Asia/Jerusalem";

type Period = "hour" | "day";

const israelParts = new Intl.DateTimeFormat("en-US", {
  timeZone: ISRAEL_TZ,
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
});

/** Israel's UTC offset (ms) at the given instant. */
function israelOffset(ms: number): number {
  const p = Object.fromEntries(
    israelParts.formatToParts(ms).map((x) => [x.type, Number(x.value)]),
  );
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return asUtc - Math.floor(ms / 60000) * 60000;
}

function hourStart(ms: number): number {
  // Israel's offset is a whole number of hours, so UTC hours line up with
  // Israel hours.
  return Math.floor(ms / HOUR) * HOUR;
}

/** UTC ms of the Israel midnight that starts the day containing `ms`. */
function israelDayStart(ms: number): number {
  const local = ms + israelOffset(ms);
  const midnightAsUtc = Math.floor(local / DAY) * DAY;
  // DST switches at 02:00, so re-read the offset at midnight itself.
  return midnightAsUtc - israelOffset(midnightAsUtc - israelOffset(ms));
}

const visitorIdArg = v.string();

function assertVisitorId(visitorId: string) {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(visitorId)) {
    throw new ConvexError({ code: "invalidVisitorId" });
  }
}

async function bumpBucket(
  ctx: MutationCtx,
  period: Period,
  start: number,
  visitorId: string,
  isMember: boolean,
  isPageView: boolean,
) {
  const seen = await ctx.db
    .query("visitorSeen")
    .withIndex("by_visitorId_and_period_and_start", (q) =>
      q.eq("visitorId", visitorId).eq("period", period).eq("start", start),
    )
    .unique();

  const newVisitor = !seen;
  // Signed in later within the same bucket: now counts as a member too.
  const newMember = isMember && !seen?.isMember;
  if (!newVisitor && !newMember && !isPageView) return;

  if (!seen) {
    await ctx.db.insert("visitorSeen", { visitorId, period, start, isMember });
  } else if (newMember) {
    await ctx.db.patch(seen._id, { isMember: true });
  }

  const stats = await ctx.db
    .query("visitStats")
    .withIndex("by_period_and_start", (q) =>
      q.eq("period", period).eq("start", start),
    )
    .unique();
  const delta = {
    visitors: newVisitor ? 1 : 0,
    members: newMember ? 1 : 0,
    pageViews: isPageView ? 1 : 0,
  };
  if (stats) {
    await ctx.db.patch(stats._id, {
      visitors: stats.visitors + delta.visitors,
      members: stats.members + delta.members,
      pageViews: stats.pageViews + delta.pageViews,
    });
  } else {
    await ctx.db.insert("visitStats", { period, start, ...delta });
  }
}

async function recordActivity(
  ctx: MutationCtx,
  visitorId: string,
  isPageView: boolean,
) {
  assertVisitorId(visitorId);
  const isMember = (await ctx.auth.getUserIdentity()) !== null;
  const now = Date.now();

  const presence = await ctx.db
    .query("presence")
    .withIndex("by_visitorId", (q) => q.eq("visitorId", visitorId))
    .unique();
  if (presence) {
    // replace (not patch) so legacy rows lose their `authUserId`.
    await ctx.db.replace(presence._id, { visitorId, isMember, lastSeen: now });
  } else {
    await ctx.db.insert("presence", { visitorId, isMember, lastSeen: now });
  }

  await bumpBucket(ctx, "hour", hourStart(now), visitorId, isMember, isPageView);
  await bumpBucket(
    ctx,
    "day",
    israelDayStart(now),
    visitorId,
    isMember,
    isPageView,
  );
}

export const trackPageView = mutation({
  args: { visitorId: visitorIdArg },
  returns: v.null(),
  handler: async (ctx, { visitorId }) => {
    await recordActivity(ctx, visitorId, true);
    return null;
  },
});

export const heartbeat = mutation({
  args: { visitorId: visitorIdArg },
  returns: v.null(),
  handler: async (ctx, { visitorId }) => {
    await recordActivity(ctx, visitorId, false);
    return null;
  },
});

const BucketV = v.object({
  start: v.number(),
  visitors: v.number(),
  members: v.number(),
  pageViews: v.number(),
});

// `now` comes from the client (ticked every few seconds) so "online now" keeps
// updating even when no heartbeat write invalidates the query.
export const getVisitorStats = query({
  args: { now: v.number() },
  returns: v.object({
    online: v.object({ total: v.number(), members: v.number() }),
    hours: v.array(BucketV),
    days: v.array(BucketV),
  }),
  handler: async (ctx, { now }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError({ code: "unauthorized" });
    const caller = await ctx.db
      .query("users")
      .withIndex("by_authUserId", (q) => q.eq("authUserId", identity.subject))
      .unique();
    if (caller?.role !== "admin") throw new ConvexError({ code: "forbidden" });

    const active = await ctx.db
      .query("presence")
      .withIndex("by_lastSeen", (q) => q.gte("lastSeen", now - ONLINE_WINDOW_MS))
      .take(5000);
    const online = {
      total: active.length,
      members: active.filter(
        (p) => p.isMember ?? p.authUserId !== undefined,
      ).length,
    };

    const fill = async (period: Period, starts: number[]) => {
      const rows = await ctx.db
        .query("visitStats")
        .withIndex("by_period_and_start", (q) =>
          q.eq("period", period).gte("start", starts[0]),
        )
        .take(starts.length + 1);
      const byStart = new Map(rows.map((r) => [r.start, r]));
      return starts.map((start) => {
        const r = byStart.get(start);
        return {
          start,
          visitors: r?.visitors ?? 0,
          members: r?.members ?? 0,
          pageViews: r?.pageViews ?? 0,
        };
      });
    };

    // Last 24 hours, oldest first.
    const currentHour = hourStart(now);
    const hourStarts = Array.from(
      { length: 24 },
      (_, i) => currentHour - (23 - i) * HOUR,
    );
    // Last 30 Israel days, oldest first. Stepping back from noon keeps each
    // step inside the intended day despite 23h/25h DST days.
    const todayNoon = israelDayStart(now) + 12 * HOUR;
    const dayStarts = Array.from({ length: 30 }, (_, i) =>
      israelDayStart(todayNoon - (29 - i) * DAY),
    );

    return {
      online,
      hours: await fill("hour", hourStarts),
      days: await fill("day", dayStarts),
    };
  },
});

// Daily: drop stale presence and the per-visitor dedupe rows. Aggregated
// counters (no visitor ids) are kept.
export const cleanupVisitorData = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const stalePresence = await ctx.db
      .query("presence")
      .withIndex("by_lastSeen", (q) =>
        q.lt("lastSeen", now - PRESENCE_RETENTION_MS),
      )
      .take(CLEANUP_BATCH);
    const staleSeen = await ctx.db
      .query("visitorSeen")
      .withIndex("by_start", (q) => q.lt("start", now - SEEN_RETENTION_MS))
      .take(CLEANUP_BATCH);
    for (const doc of stalePresence) await ctx.db.delete(doc._id);
    for (const doc of staleSeen) await ctx.db.delete(doc._id);

    if (
      stalePresence.length === CLEANUP_BATCH ||
      staleSeen.length === CLEANUP_BATCH
    ) {
      await ctx.scheduler.runAfter(0, internal.analytics.cleanupVisitorData, {});
    }
    return null;
  },
});
