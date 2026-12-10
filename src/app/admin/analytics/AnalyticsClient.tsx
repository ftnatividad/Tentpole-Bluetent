"use client";

import dynamic from "next/dynamic";

export const AnalyticsClient = dynamic(() => import("./Analytics").then((m) => m.Analytics), {
  ssr: false,
  loading: () => <p className="p-6 text-muted">Loading analytics…</p>,
});
