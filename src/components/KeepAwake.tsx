"use client";

import { useEffect } from "react";

/**
 * Keeps the screen on (POS, kitchen, print agent) via the Screen Wake Lock API, where the browser supports it.
 * The lock is released when the page is hidden, so it is re-requested on visibility change. Shows nothing
 * (owner 2026-12-12: no Auto-Lock hint on screen; set iPad Auto-Lock to Never once in Settings instead).
 */
export function KeepAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      if (!("wakeLock" in navigator)) return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (cancelled) void l.release().catch(() => {});
        else lock = l;
      } catch {}
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void request();
    };
    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => {});
    };
  }, []);
  return null;
}
