import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { SystemRole, UILanguage, VisitPeriod } from "./enums";
import { GuestDocFields } from "./validators/guest";
import { HostFields } from "./validators/host";
import { RequestFields } from "./validators/request";

export default defineSchema({
  users: defineTable({
    authUserId: v.string(),
    role: SystemRole,
    isVerified: v.boolean(),
    isBlocked: v.optional(v.boolean()),
    verifiedBy: v.optional(v.string()),
    verifiedAt: v.optional(v.number()),
    email: v.optional(v.string()),
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    // Avatar hosting: `image` is the URL rendered everywhere. For OAuth users
    // we copy the provider photo into Convex storage (Google rate-limits
    // hotlinking with 429s) and keep:
    //  - `imageStorageId`: the stored file, so we can delete it on replace/delete
    //  - `oauthImage`: the last provider URL we successfully ingested, to detect
    //    when the user changes their Google photo (written only on success)
    //  - `imageIsCustom`: the user uploaded their own photo — never auto-override
    imageStorageId: v.optional(v.id("_storage")),
    oauthImage: v.optional(v.string()),
    imageIsCustom: v.optional(v.boolean()),
    language: v.optional(UILanguage),
  }).index("by_authUserId", ["authUserId"]),

  hosts: defineTable({
    authUserId: v.string(),
    ...HostFields,
  })
    .index("by_authUserId", ["authUserId"])
    .index("by_sector", ["sector"])
    .index("by_ethnicity", ["ethnicity"])
    .index("by_kashrout", ["kashrout"])
    .searchIndex("search_address", {
      searchField: "address",
      filterFields: ["sector", "ethnicity", "kashrout"],
    }),

  guests: defineTable({
    authUserId: v.string(),
    ...GuestDocFields,
  })
    .index("by_authUserId", ["authUserId"])
    .index("by_region", ["region"])
    .index("by_gender", ["gender"])
    .index("by_sector", ["sector"])
    .index("by_ethnicity", ["ethnicity"]),

  requests: defineTable({
    ...RequestFields,
  })
    .index("by_guest", ["guestAuthUserId"])
    .index("by_host", ["hostAuthUserId"])
    .index("by_host_status", ["hostAuthUserId", "status"])
    .index("by_guest_status", ["guestAuthUserId", "status"])
    .index("by_guest_host", ["guestAuthUserId", "hostAuthUserId"])
    // Latest accepted match for the public hero teaser, ordered by response time.
    .index("by_status_respondedAt", ["status", "respondedAt"]),

  // Visitor analytics (admin stats page), see convex/analytics.ts.
  // `visitorId` is a random anonymous id kept in the browser's localStorage.
  // High-churn heartbeat: one doc per visitor, `lastSeen` drives "online now".
  presence: defineTable({
    visitorId: v.string(),
    // Signed in or not — never the account itself, so the id stays anonymous.
    // Optional only while legacy rows (with `authUserId`) exist: they are
    // replaced on the next heartbeat or purged by the daily cleanup, after
    // which both can be narrowed (isMember required, authUserId removed).
    isMember: v.optional(v.boolean()),
    authUserId: v.optional(v.string()),
    lastSeen: v.number(),
  })
    .index("by_visitorId", ["visitorId"])
    .index("by_lastSeen", ["lastSeen"]),

  // Aggregated counters per hour (UTC hour start) and per Israel calendar day
  // (ms of Israel midnight).
  visitStats: defineTable({
    period: VisitPeriod,
    start: v.number(),
    visitors: v.number(),
    members: v.number(),
    pageViews: v.number(),
  }).index("by_period_and_start", ["period", "start"]),

  // Dedupe for unique visitors per bucket; purged after 2 days.
  visitorSeen: defineTable({
    visitorId: v.string(),
    period: VisitPeriod,
    start: v.number(),
    isMember: v.boolean(),
  })
    .index("by_visitorId_and_period_and_start", ["visitorId", "period", "start"])
    .index("by_start", ["start"]),
});
