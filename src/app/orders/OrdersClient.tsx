"use client";

import dynamic from "next/dynamic";

export const OrdersClient = dynamic(() => import("./Orders").then((m) => m.Orders), {
  ssr: false,
  loading: () => <p className="p-6 text-slate-500">Loading orders…</p>,
});
