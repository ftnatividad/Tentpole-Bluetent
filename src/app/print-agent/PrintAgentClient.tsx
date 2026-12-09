"use client";

import dynamic from "next/dynamic";

/** The agent touches navigator.bluetooth and localStorage, so it renders only in the browser. */
export const PrintAgentClient = dynamic(() => import("./PrintAgent").then((m) => m.PrintAgent), {
  ssr: false,
  loading: () => <p className="text-slate-500">Loading printer controls…</p>,
});
