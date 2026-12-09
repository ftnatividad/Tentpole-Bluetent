import Link from "next/link";
import { Suspense } from "react";
import { currentRole } from "@/server/auth/require";
import { LogoutButton } from "@/components/LogoutButton";

async function SignedInAs() {
  const role = await currentRole();
  return (
    <div className="flex items-center gap-3 text-sm text-muted">
      Signed in as {role}
      <LogoutButton />
    </div>
  );
}

const TILES = [
  { href: "/pos", label: "POS", note: "Take orders", ready: true, tone: "bg-store-soft text-store-ink" },
  { href: "/orders", label: "Transactions", note: "Sales by day, week or month · reprint · void", ready: true, tone: "bg-grab-soft text-grab-ink" },
  { href: "/kitchen", label: "Kitchen", note: "Cook’s screen: what to make next", ready: true, tone: "bg-warn-soft text-ink" },
  { href: "/print-agent", label: "Printer", note: "Connect the receipt printer", ready: true, tone: "bg-card" },
  { href: "/admin", label: "Admin", note: "Needs admin passcode", ready: true, tone: "bg-card" },
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-mark.png?v=crown" alt="" className="h-14 w-14" />
          <span className="text-2xl font-bold tracking-tight">Blue Tent</span>
        </div>
        <Suspense fallback={null}>
          <SignedInAs />
        </Suspense>
      </header>
      <div className="grid grid-cols-2 gap-4">
        {TILES.map((t) =>
          t.ready ? (
            <Link key={t.href} href={t.href} className={`press rounded-4xl p-6 ${t.tone}`}>
              <div className="text-2xl font-bold">{t.label}</div>
              <div className="opacity-75">{t.note}</div>
            </Link>
          ) : (
            <div key={t.href} className="rounded-4xl bg-sunken/60 p-6 text-slate-400">
              <div className="text-2xl font-bold">{t.label}</div>
              <div>{t.note}</div>
            </div>
          ),
        )}
      </div>
    </main>
  );
}
