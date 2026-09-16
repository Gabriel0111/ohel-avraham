import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Nudge whoever hasn't answered a request/invitation open for 3+ days.
crons.interval(
  "pending response reminders",
  { hours: 24 },
  internal.requests.sendPendingResponseReminders,
  {},
);

// Remind both parties of an accepted match 1–2 days before the date.
crons.interval(
  "shabbat reminders",
  { hours: 24 },
  internal.requests.sendShabbatReminders,
  {},
);

export default crons;
