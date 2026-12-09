"use client";

import { useEffect, useState } from "react";

/**
 * Keeps the screen on (POS, kitchen, print agent) via the Screen Wake Lock API.
 * The lock is released when the page is hidden, so it is re-requested on visibility change.
 * If unsupported, shows a hint to set iPad Auto-Lock to Never.
 */
export function KeepAwake() {
  const [state, setState] = useState<"on" | "unsupported" | "failed" | "pending">("pending");

  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      if (!("wakeLock" in navigator)) {
        setState("unsupported");
        return;
      }
      try {
        lock = await navigator.wakeLock.request("screen");
        if (!cancelled) setState("on");
      } catch {
        if (!cancelled) setState("failed");
      }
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

  if (state === "on" || state === "pending") return null;
  return (
    <p className="text-xs text-amber-700">
      Screen may sleep: set iPad Settings → Display &amp; Brightness → Auto-Lock → Never.
    </p>
  );
}
