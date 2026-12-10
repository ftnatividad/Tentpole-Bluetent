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

/** Daily screens, as square tiles. The back office (admin passcode) sits apart at the bottom: owners only. */
const TILES = [
  { href: "/pos", label: "POS", note: "Take orders", tone: "bg-store-soft text-store-ink", icon: "M4 6h16M4 12h16M4 18h10" },
  { href: "/kitchen", label: "Kitchen", note: "What to cook next", tone: "bg-warn-soft text-ink", icon: "M6 4v7a3 3 0 0 0 6 0V4M9 4v16M16 4c-1.7 1.5-2 4-2 6 0 1.5 1 2.5 2 2.5V20" },
  { href: "/orders", label: "Transactions", note: "Today’s orders · reprint · void", tone: "bg-grab-soft text-grab-ink", icon: "M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21V3zM10 8h4M10 12h4" },
  { href: "/print-agent", label: "Printer", note: "Connect the receipt printer", tone: "bg-card", icon: "M7 9V3h10v6M7 17H4v-7a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v7h-3M7 14h10v7H7z" },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-mark.png?v=crown" alt="" className="h-14 w-14" />
          <div>
            <div className="text-3xl font-black tracking-tight">Tentpole</div>
            <div className="text-sm text-muted">Blue Tent Burgers &amp; Shakes</div>
          </div>
        </div>
        <Suspense fallback={null}>
          <SignedInAs />
        </Suspense>
      </header>

      {/* Brand band: the hatched stripe from the crown logo, separating the heading from the screens */}
      <div aria-hidden className="my-6 h-3 rounded-full bg-[repeating-linear-gradient(135deg,var(--color-ink)_0_10px,transparent_10px_16px)] opacity-80" />

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {TILES.map((t) => (
          <Link key={t.href} href={t.href} className={`press flex aspect-square flex-col justify-between rounded-4xl p-5 ${t.tone}`}>
            <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={t.icon} />
            </svg>
            <span>
              <span className="block text-2xl font-bold">{t.label}</span>
              <span className="block text-sm opacity-75">{t.note}</span>
            </span>
          </Link>
        ))}
      </div>

      <div className="flex-1" />
      <Link href="/admin" className="press mt-8 flex items-center justify-between rounded-full bg-sunken px-6 py-4 text-ink">
        <span>
          <span className="font-bold">Back office</span>
          <span className="ml-2 text-sm text-muted">Analytics, menu &amp; prices, recipes · admin passcode</span>
        </span>
        <span aria-hidden className="text-xl text-muted">›</span>
      </Link>
    </main>
  );
}
