"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";

// Anonymous visitor analytics (admin stats page, see convex/analytics.ts):
// a random id in localStorage — no cookie, no personal data — renewed every
// 90 days. Counts a page view on every route change and sends a heartbeat
// while the tab is visible.

const STORAGE_KEY = "oa_visitor_id";
const HEARTBEAT_MS = 30_000;
const ID_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

let memoryId: string | null = null;

function randomId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function getVisitorId(): string {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
      id?: unknown;
      createdAt?: unknown;
    } | null;
    if (
      typeof stored?.id === "string" &&
      typeof stored.createdAt === "number" &&
      Date.now() - stored.createdAt < ID_MAX_AGE_MS
    ) {
      return stored.id;
    }
    const id = randomId();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ id, createdAt: Date.now() }),
    );
    return id;
  } catch {
    // Storage blocked (private mode, etc.): stable for this page load only.
    memoryId ??= randomId();
    return memoryId;
  }
}

export function VisitTracker() {
  const pathname = usePathname();
  const trackPageView = useMutation(api.analytics.trackPageView);
  const heartbeat = useMutation(api.analytics.heartbeat);

  useEffect(() => {
    trackPageView({ visitorId: getVisitorId() }).catch(() => {});
  }, [pathname, trackPageView]);

  useEffect(() => {
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      heartbeat({ visitorId: getVisitorId() }).catch(() => {});
    };
    const id = setInterval(beat, HEARTBEAT_MS);
    document.addEventListener("visibilitychange", beat);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [heartbeat]);

  return null;
}
