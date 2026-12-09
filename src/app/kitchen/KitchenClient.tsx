"use client";

import dynamic from "next/dynamic";

export const KitchenClient = dynamic(() => import("./Kitchen").then((m) => m.Kitchen), {
  ssr: false,
  loading: () => <p className="p-6 text-muted">Loading kitchen…</p>,
});
