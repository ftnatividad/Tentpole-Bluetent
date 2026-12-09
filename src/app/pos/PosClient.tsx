"use client";

import dynamic from "next/dynamic";

/** The POS keeps its draft order in localStorage and may hold the printer connection, so it renders only in the browser. */
export const PosClient = dynamic(() => import("./Pos").then((m) => m.Pos), {
  ssr: false,
  loading: () => <p className="p-6 text-slate-500">Loading POS…</p>,
});
