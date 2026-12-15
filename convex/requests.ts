import {
  internalMutation,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { RequestStatusV } from "./validators/request";
import type { Doc } from "./_generated/dataModel";
import { extractLocation } from "./hosts";
import { isVerifiedAccount } from "./helpers/canAccessRole";

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function getUserByAuthId(ctx: QueryCtx, authUserId: string) {
  return ctx.db
    .query("users")
    .withIndex("by_authUserId", (q) => q.eq("authUserId", authUserId))
    .unique();
}

// A guest must have a phone on file before a Shabbat is arranged, so the host
// can reach them. Only legacy guest profiles (created before the phone became
// mandatory) can lack one; accounts without a guest profile are unaffected.
async function assertGuestHasPhone(ctx: QueryCtx, guestAuthUserId: string) {
  const guest = await ctx.db
    .query("guests")
    .withIndex("by_authUserId", (q) => q.eq("authUserId", guestAuthUserId))
    .unique();
  if (guest && !guest.phoneNumber) {
    throw new ConvexError({ code: "phoneRequired" });
  }
}

function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function partyLabel(adults: number, children: number) {
  const parts = [`${adults} adulte${adults > 1 ? "s" : ""}`];
  if (children > 0) parts.push(`${children} enfant${children > 1 ? "s" : ""}`);
  return parts.join(" · ");
}

// Contact details stay visible through the invitation day, then a day of grace,
// after which they're withheld — the meal is past and the connection private again.
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
function isRequestExpired(dateMs: number) {
  return Date.now() > dateMs + ONE_DAY_MS;
}

// ─── Mutations ──────────────────────────────────────────────────────────────

export const createRequest = mutation({
  args: {
    hostId: v.id("hosts"),
    date: v.number(),
    adults: v.number(),
    children: v.number(),
    message: v.optional(v.string()),
  },
  returns: v.object({ id: v.id("requests") }),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError({ code: "unauthorized" });
    const guestAuthUserId = identity.subject;

    // Only verified accounts (or admins) may ask to be hosted.
    const guestUser = await getUserByAuthId(ctx, guestAuthUserId);
    if (!isVerifiedAccount(guestUser)) {
      throw new ConvexError({ code: "notVerified" });
    }
    await assertGuestHasPhone(ctx, guestAuthUserId);

    const host = await ctx.db.get(args.hostId);
    if (!host) throw new ConvexError({ code: "hostNotFound" });
    const hostAuthUserId = host.authUserId;

    if (guestAuthUserId === hostAuthUserId) {
      throw new ConvexError({ code: "cannotRequestSelf" });
    }
    if (args.adults < 1) {
      throw new ConvexError({ code: "atLeastOneAdult" });
    }

    // Prevent stacking multiple pending requests to the same host.
    const existing = await ctx.db
      .query("requests")
      .withIndex("by_guest_host", (q) =>
        q
          .eq("guestAuthUserId", guestAuthUserId)
          .eq("hostAuthUserId", hostAuthUserId),
      )
      .collect();
    if (existing.some((r) => r.status === "pending")) {
      throw new ConvexError({ code: "requestAlreadyPending" });
    }

    const id = await ctx.db.insert("requests", {
      guestAuthUserId,
      hostAuthUserId,
      date: args.date,
      adults: args.adults,
      children: args.children,
      message: args.message?.trim() || undefined,
      status: "pending",
      createdAt: Date.now(),
    });

    // Notify the host by email (best-effort, out of band).
    const hostUser = await getUserByAuthId(ctx, hostAuthUserId);

    if (hostUser?.email) {
      const guestName = guestUser?.name ?? "Un invité";
      await ctx.scheduler.runAfter(0, internal.emails.sendEmail, {
        to: hostUser.email,
        subject: `Nouvelle demande de ${guestName} – Ohel Avraham`,
        payload: {
          type: "new_request",
          guestName,
          date: formatDate(args.date),
          partySize: partyLabel(args.adults, args.children),
          message: args.message?.trim(),
        },
      });
    }

    return { id };
  },
});

// Host invites a guest to their table. Mirror of createRequest in the opposite
// direction: the host is the initiator, the guest the one who'll respond. No
// party size — the host is simply offering a seat.
export const createInvitation = mutation({
  args: {
    guestId: v.id("guests"),
    date: v.number(),
    message: v.optional(v.string()),
  },
  returns: v.object({ id: v.id("requests") }),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError({ code: "unauthorized" });
    const hostAuthUserId = identity.subject;

    // Only verified hosts (or admins) may invite.
    const hostUser = await getUserByAuthId(ctx, hostAuthUserId);
    if (!isVerifiedAccount(hostUser)) {
      throw new ConvexError({ code: "notVerified" });
    }

    const guest = await ctx.db.get(args.guestId);
    if (!guest) throw new ConvexError({ code: "guestNotFound" });
    const guestAuthUserId = guest.authUserId;

    if (guestAuthUserId === hostAuthUserId) {
      throw new ConvexError({ code: "cannotRequestSelf" });
    }

    // One open thread per pair: don't let a host stack pending invitations.
    const existing = await ctx.db
      .query("requests")
      .withIndex("by_guest_host", (q) =>
        q
          .eq("guestAuthUserId", guestAuthUserId)
          .eq("hostAuthUserId", hostAuthUserId),
      )
      .collect();
    if (existing.some((r) => r.status === "pending")) {
      throw new ConvexError({ code: "requestAlreadyPending" });
    }

    const id = await ctx.db.insert("requests", {
      guestAuthUserId,
      hostAuthUserId,
      initiator: "host",
      date: args.date,
      message: args.message?.trim() || undefined,
      status: "pending",
      createdAt: Date.now(),
    });

    // Notify the guest by email (best-effort, out of band).
    const guestUser = await getUserByAuthId(ctx, guestAuthUserId);
    if (guestUser?.email) {
      const hostName = hostUser?.name ?? "Un hôte";
      await ctx.scheduler.runAfter(0, internal.emails.sendEmail, {
        to: guestUser.email,
        subject: `${hostName} vous invite à sa table – Ohel Avraham`,
        payload: {
          type: "invitation",
          hostName,
          date: formatDate(args.date),
          message: args.message?.trim(),
        },
      });
    }

    return { id };
  },
});

export const respondToRequest = mutation({
  args: {
    requestId: v.id("requests"),
    accept: v.boolean(),
  },
  returns: v.object({ status: RequestStatusV }),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError({ code: "unauthorized" });

    const request = await ctx.db.get(args.requestId);
    if (!request) throw new ConvexError({ code: "requestNotFound" });

    // The responder is the party who did NOT open the thread: a guest's
    // hosting request is answered by the host; a host's invitation is answered
    // by the guest.
    const initiator = request.initiator ?? "guest";
    const responderAuthUserId =
      initiator === "guest" ? request.hostAuthUserId : request.guestAuthUserId;
    if (responderAuthUserId !== identity.subject) {
      throw new ConvexError({ code: "forbidden" });
    }
    if (request.status !== "pending") {
      throw new ConvexError({ code: "requestNotPending" });
    }
    // A guest accepting a host's invitation must be reachable by phone.
    if (args.accept && initiator === "host") {
      await assertGuestHasPhone(ctx, request.guestAuthUserId);
    }

    const status: "accepted" | "declined" = args.accept
      ? "accepted"
      : "declined";
    await ctx.db.patch(args.requestId, { status, respondedAt: Date.now() });

    // Notify the initiator (the other party) by email.
    const [guestUser, hostUser] = await Promise.all([
      getUserByAuthId(ctx, request.guestAuthUserId),
      getUserByAuthId(ctx, request.hostAuthUserId),
    ]);
    const accepted = args.accept;

    if (initiator === "guest") {
      // Host answered the guest's hosting request → tell the guest.
      if (guestUser?.email) {
        const hostName = hostUser?.name ?? "L'hôte";
        await ctx.scheduler.runAfter(0, internal.emails.sendEmail, {
          to: guestUser.email,
          subject: accepted
            ? `${hostName} a accepté votre demande – Ohel Avraham`
            : `Réponse à votre demande – Ohel Avraham`,
          payload: { type: "request_response", hostName, date: formatDate(request.date), accepted },
        });
      }
    } else {
      // Guest answered the host's invitation → tell the host.
      if (hostUser?.email) {
        const guestName = guestUser?.name ?? "L'invité";
        await ctx.scheduler.runAfter(0, internal.emails.sendEmail, {
          to: hostUser.email,
          subject: accepted
            ? `${guestName} a accepté votre invitation – Ohel Avraham`
            : `Réponse à votre invitation – Ohel Avraham`,
          payload: { type: "invitation_response", guestName, date: formatDate(request.date), accepted },
        });
      }
    }

    return { status };
  },
});

export const cancelRequest = mutation({
  args: { requestId: v.id("requests") },
  returns: v.object({ cancelled: v.boolean() }),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError({ code: "unauthorized" });

    const request = await ctx.db.get(args.requestId);
    if (!request) throw new ConvexError({ code: "requestNotFound" });
    // The initiator cancels their own thread: a guest cancels their request, a
    // host cancels their invitation.
    const initiator = request.initiator ?? "guest";
    const initiatorAuthUserId =
      initiator === "guest" ? request.guestAuthUserId : request.hostAuthUserId;
    if (initiatorAuthUserId !== identity.subject) {
      throw new ConvexError({ code: "forbidden" });
    }
    if (request.status !== "pending") {
      throw new ConvexError({ code: "requestNotPending" });
    }

    await ctx.db.patch(args.requestId, {
      status: "cancelled",
      respondedAt: Date.now(),
    });
    return { cancelled: true };
  },
});

// ─── Queries ────────────────────────────────────────────────────────────────

type RequestDoc = Doc<"requests">;

function baseRequest(r: RequestDoc) {
  return {
    _id: r._id,
    _creationTime: r._creationTime,
    status: r.status,
    date: r.date,
    adults: r.adults,
    children: r.children,
    message: r.message,
    createdAt: r.createdAt,
    respondedAt: r.respondedAt,
  };
}

// Who started the thread, defaulting to the legacy guest-initiated direction.
function initiatorOf(r: RequestDoc): "guest" | "host" {
  return r.initiator ?? "guest";
}

// Enrich a request from the viewer's perspective. The counterparty is whoever
// the viewer is NOT in the row: a viewer on the host side sees the guest, a
// viewer on the guest side sees the host. Contact details are revealed only
// once accepted and before the date lapses.
async function enrichRequest(
  ctx: QueryCtx,
  r: RequestDoc,
  viewerAuthUserId: string,
) {
  const expired = isRequestExpired(r.date);
  const reveal = r.status === "accepted" && !expired;
  const viewerIsHostSide = r.hostAuthUserId === viewerAuthUserId;
  const counterpartyKind: "host" | "guest" = viewerIsHostSide
    ? "guest"
    : "host";
  const counterpartyAuthId = viewerIsHostSide
    ? r.guestAuthUserId
    : r.hostAuthUserId;

  const user = await getUserByAuthId(ctx, counterpartyAuthId);
  const guest =
    counterpartyKind === "guest"
      ? await ctx.db
          .query("guests")
          .withIndex("by_authUserId", (q) =>
            q.eq("authUserId", counterpartyAuthId),
          )
          .unique()
      : null;
  const host =
    counterpartyKind === "host"
      ? await ctx.db
          .query("hosts")
          .withIndex("by_authUserId", (q) =>
            q.eq("authUserId", counterpartyAuthId),
          )
          .unique()
      : null;

  // One flat shape for both kinds (irrelevant fields stay undefined), so the
  // client gets a single object type and narrows on `counterpartyKind`.
  const party = {
    name: user?.name,
    image: user?.image,
    sector: guest?.sector ?? host?.sector,
    ethnicity: guest?.ethnicity ?? host?.ethnicity,
    // Guest-only traits
    gender: guest?.gender,
    region: guest?.region,
    dob: guest?.dob,
    // Host-only traits
    kashrout: host?.kashrout,
    hasDisabilityAccess: host?.hasDisabilityAccess,
    // Contact — revealed once accepted and before the date lapses
    email: reveal ? user?.email : undefined,
    notes: reveal ? guest?.notes : undefined,
    phoneNumber: reveal ? (host?.phoneNumber ?? guest?.phoneNumber) : undefined,
    address: reveal ? host?.address : undefined,
    floor: reveal ? host?.floor : undefined,
    entrance: reveal ? host?.entrance : undefined,
  };

  return {
    ...baseRequest(r),
    initiator: initiatorOf(r),
    isExpired: expired,
    counterpartyKind,
    party,
  };
}

// Load every row the viewer is part of, on either side, once.
async function myRequests(ctx: QueryCtx, me: string) {
  const [asHost, asGuest] = await Promise.all([
    ctx.db
      .query("requests")
      .withIndex("by_host", (q) => q.eq("hostAuthUserId", me))
      .collect(),
    ctx.db
      .query("requests")
      .withIndex("by_guest", (q) => q.eq("guestAuthUserId", me))
      .collect(),
  ]);
  return { asHost, asGuest };
}

// The viewer's inbox — threads where they are the responder: guest requests
// addressed to them as host, and host invitations addressed to them as guest.
export const getMyIncomingRequests = query({
  args: {},
  returns: v.array(v.any()),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const me = identity.subject;

    const { asHost, asGuest } = await myRequests(ctx, me);
    const incoming = [
      ...asHost.filter((r) => initiatorOf(r) === "guest"),
      ...asGuest.filter((r) => initiatorOf(r) === "host"),
    ].sort((a, b) => b.createdAt - a.createdAt);

    return Promise.all(incoming.map((r) => enrichRequest(ctx, r, me)));
  },
});

// The viewer's sent threads — those they initiated: hosting requests they sent
// as guest, and invitations they sent as host.
export const getMyOutgoingRequests = query({
  args: {},
  returns: v.array(v.any()),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const me = identity.subject;

    const { asHost, asGuest } = await myRequests(ctx, me);
    const outgoing = [
      ...asGuest.filter((r) => initiatorOf(r) === "guest"),
      ...asHost.filter((r) => initiatorOf(r) === "host"),
    ].sort((a, b) => b.createdAt - a.createdAt);

    return Promise.all(outgoing.map((r) => enrichRequest(ctx, r, me)));
  },
});

// ─── Guest visit history (reference check for hosts) ────────────────────────
// A guest's past accepted stays ("chez qui il est allé") with each former
// host's contact details, so a host can take references BEFORE accepting a
// request or sending an invitation.

const VisitHistoryReturns = v.array(
  v.object({
    requestId: v.id("requests"),
    date: v.number(),
    hostName: v.optional(v.string()),
    hostImage: v.optional(v.string()),
    hostEmail: v.optional(v.string()),
    hostPhoneNumber: v.optional(v.string()),
    hostSector: v.optional(v.string()),
    hostKashrout: v.optional(v.string()),
  }),
);

// Completed visits only (accepted AND the date has passed), most recent
// first, capped. Includes stays at the viewer's own table — the counter must
// reflect the guest's full track record.
async function buildVisitHistory(ctx: QueryCtx, guestAuthUserId: string) {
  const accepted = await ctx.db
    .query("requests")
    .withIndex("by_guest_status", (q) =>
      q.eq("guestAuthUserId", guestAuthUserId).eq("status", "accepted"),
    )
    .collect();

  const now = Date.now();
  const visits = accepted
    .filter((r) => r.date < now)
    .sort((a, b) => b.date - a.date)
    .slice(0, 20);

  return Promise.all(
    visits.map(async (r) => {
      const [hostUser, host] = await Promise.all([
        getUserByAuthId(ctx, r.hostAuthUserId),
        ctx.db
          .query("hosts")
          .withIndex("by_authUserId", (q) =>
            q.eq("authUserId", r.hostAuthUserId),
          )
          .unique(),
      ]);
      return {
        requestId: r._id,
        date: r.date,
        hostName: hostUser?.name,
        hostImage: hostUser?.image,
        hostEmail: hostUser?.email,
        hostPhoneNumber: host?.phoneNumber,
        hostSector: host?.sector as string | undefined,
        hostKashrout: host?.kashrout as string | undefined,
      };
    }),
  );
}

// Via an existing thread: only the host side of that request may look.
export const getGuestVisitHistory = query({
  args: { requestId: v.id("requests") },
  returns: VisitHistoryReturns,
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError({ code: "unauthorized" });

    const request = await ctx.db.get(args.requestId);
    if (!request) throw new ConvexError({ code: "requestNotFound" });
    // Only the host of this thread (or an admin) may check this guest's
    // references.
    if (request.hostAuthUserId !== identity.subject) {
      const viewer = await getUserByAuthId(ctx, identity.subject);
      if (viewer?.role !== "admin") {
        throw new ConvexError({ code: "forbidden" });
      }
    }

    return buildVisitHistory(ctx, request.guestAuthUserId);
  },
});

// Via the guest search, before any thread exists: reserved for admin-verified
// hosts — the same bar as being allowed to invite at all.
export const getGuestVisitHistoryByGuestId = query({
  args: { guestId: v.id("guests") },
  returns: VisitHistoryReturns,
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError({ code: "unauthorized" });

    const viewer = await getUserByAuthId(ctx, identity.subject);
    const isHost = viewer?.role === "host" || viewer?.role === "guest:host";
    const isAdmin = viewer?.role === "admin";
    if (!isAdmin && (!isVerifiedAccount(viewer) || !isHost)) {
      throw new ConvexError({ code: "forbidden" });
    }

    const guest = await ctx.db.get(args.guestId);
    if (!guest) throw new ConvexError({ code: "guestNotFound" });

    return buildVisitHistory(ctx, guest.authUserId);
  },
});

// ─── Public latest match (landing hero) ─────────────────────────────────────

// "First-name L." — enough to feel real on the public landing page without
// exposing full identities to signed-out visitors.
function publicName(name?: string) {
  if (!name) return undefined;
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

function initialsOf(name?: string) {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

// The single most recently ACCEPTED invitation/request, sanitized for the
// public hero illustration: abbreviated names, city/region only (never a
// precise address), and the parties' matching traits. Null when no match has
// been accepted yet (the hero falls back to a demo composition).
export const getLatestAcceptedMatch = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      matchId: v.id("requests"),
      matchedAt: v.number(),
      host: v.object({
        name: v.optional(v.string()),
        initials: v.string(),
        city: v.optional(v.string()),
        kashrout: v.optional(v.string()),
        ethnicity: v.optional(v.string()),
      }),
      guest: v.object({
        name: v.optional(v.string()),
        initials: v.string(),
        region: v.optional(v.string()),
        sector: v.optional(v.string()),
        ethnicity: v.optional(v.string()),
      }),
    }),
  ),
  handler: async (ctx) => {
    const latest = await ctx.db
      .query("requests")
      .withIndex("by_status_respondedAt", (q) => q.eq("status", "accepted"))
      .order("desc")
      .first();
    if (!latest) return null;

    const [hostUser, guestUser, host, guest] = await Promise.all([
      getUserByAuthId(ctx, latest.hostAuthUserId),
      getUserByAuthId(ctx, latest.guestAuthUserId),
      ctx.db
        .query("hosts")
        .withIndex("by_authUserId", (q) =>
          q.eq("authUserId", latest.hostAuthUserId),
        )
        .unique(),
      ctx.db
        .query("guests")
        .withIndex("by_authUserId", (q) =>
          q.eq("authUserId", latest.guestAuthUserId),
        )
        .unique(),
    ]);

    return {
      matchId: latest._id,
      matchedAt: latest.respondedAt ?? latest.createdAt,
      host: {
        name: publicName(hostUser?.name),
        initials: initialsOf(hostUser?.name),
        city: host ? extractLocation(host.address).city : undefined,
        kashrout: host?.kashrout as string | undefined,
        ethnicity: host?.ethnicity as string | undefined,
      },
      guest: {
        name: publicName(guestUser?.name),
        initials: initialsOf(guestUser?.name),
        region: guest ? extractLocation(guest.region).city : undefined,
        sector: guest?.sector as string | undefined,
        ethnicity: guest?.ethnicity as string | undefined,
      },
    };
  },
});

// Pending count of threads awaiting the viewer's response, for the navbar/menu
// badge: guest requests to answer as host + host invitations to answer as guest.
export const getIncomingPendingCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return 0;
    const me = identity.subject;

    const [asHostPending, asGuestPending] = await Promise.all([
      ctx.db
        .query("requests")
        .withIndex("by_host_status", (q) =>
          q.eq("hostAuthUserId", me).eq("status", "pending"),
        )
        .collect(),
      ctx.db
        .query("requests")
        .withIndex("by_guest_status", (q) =>
          q.eq("guestAuthUserId", me).eq("status", "pending"),
        )
        .collect(),
    ]);

    const toAnswerAsHost = asHostPending.filter(
      (r) => initiatorOf(r) === "guest",
    ).length;
    const toAnswerAsGuest = asGuestPending.filter(
      (r) => initiatorOf(r) === "host",
    ).length;
    return toAnswerAsHost + toAnswerAsGuest;
  },
});

// ─── Reminder crons ──────────────────────────────────────────────────────────
// Both jobs are idempotent via a `*ReminderSentAt` stamp on the row, so the
// daily cron (convex/crons.ts) can run at any time without double-sending.

const PENDING_REMINDER_DELAY_MS = 3 * ONE_DAY_MS;
// A window, not a point in time — the cron runs once a day, so this must be
// wider than the run interval or a Shabbat 1–2 days out could fall between
// two runs and never get reminded.
const SHABBAT_REMINDER_MIN_MS = 1 * ONE_DAY_MS;
const SHABBAT_REMINDER_MAX_MS = 2 * ONE_DAY_MS;

// Nudges whoever hasn't answered a thread open for more than 3 days (and
// still relevant — the date hasn't passed).
export const sendPendingResponseReminders = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const pending = await ctx.db
      .query("requests")
      .withIndex("by_status_respondedAt", (q) => q.eq("status", "pending"))
      .collect();

    const due = pending.filter(
      (r) =>
        !r.pendingReminderSentAt &&
        now - r.createdAt >= PENDING_REMINDER_DELAY_MS &&
        r.date >= now,
    );

    for (const r of due) {
      const initiator = initiatorOf(r);
      const responderAuthUserId =
        initiator === "guest" ? r.hostAuthUserId : r.guestAuthUserId;
      const initiatorAuthUserId =
        initiator === "guest" ? r.guestAuthUserId : r.hostAuthUserId;

      const [responder, initiatorUser] = await Promise.all([
        getUserByAuthId(ctx, responderAuthUserId),
        getUserByAuthId(ctx, initiatorAuthUserId),
      ]);

      if (responder?.email) {
        await ctx.scheduler.runAfter(0, internal.emails.sendEmail, {
          to: responder.email,
          subject:
            initiator === "guest"
              ? "Une demande attend toujours votre réponse – Ohel Avraham"
              : "Une invitation attend toujours votre réponse – Ohel Avraham",
          payload: {
            type: "pending_response_reminder",
            counterpartyName:
              initiatorUser?.name ?? (initiator === "guest" ? "Un invité" : "Un hôte"),
            date: formatDate(r.date),
            kind: initiator === "guest" ? "request" : "invitation",
          },
        });
      }

      await ctx.db.patch(r._id, { pendingReminderSentAt: now });
    }
    return null;
  },
});

// Reminds both parties of an accepted match roughly 1–2 days before the date.
export const sendShabbatReminders = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const accepted = await ctx.db
      .query("requests")
      .withIndex("by_status_respondedAt", (q) => q.eq("status", "accepted"))
      .collect();

    const due = accepted.filter((r) => {
      if (r.shabbatReminderSentAt) return false;
      const delta = r.date - now;
      return delta >= SHABBAT_REMINDER_MIN_MS && delta <= SHABBAT_REMINDER_MAX_MS;
    });

    for (const r of due) {
      const [guestUser, hostUser] = await Promise.all([
        getUserByAuthId(ctx, r.guestAuthUserId),
        getUserByAuthId(ctx, r.hostAuthUserId),
      ]);
      const date = formatDate(r.date);

      if (hostUser?.email) {
        await ctx.scheduler.runAfter(0, internal.emails.sendEmail, {
          to: hostUser.email,
          subject: "Votre Chabbat approche – Ohel Avraham",
          payload: {
            type: "shabbat_reminder",
            counterpartyName: guestUser?.name ?? "Votre invité",
            date,
            viewerRole: "host",
          },
        });
      }
      if (guestUser?.email) {
        await ctx.scheduler.runAfter(0, internal.emails.sendEmail, {
          to: guestUser.email,
          subject: "Votre Chabbat approche – Ohel Avraham",
          payload: {
            type: "shabbat_reminder",
            counterpartyName: hostUser?.name ?? "Votre hôte",
            date,
            viewerRole: "guest",
          },
        });
      }

      await ctx.db.patch(r._id, { shabbatReminderSentAt: now });
    }
    return null;
  },
});

