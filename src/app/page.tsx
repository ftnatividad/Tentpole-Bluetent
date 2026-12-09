import Link from "next/link";
import { Suspense } from "react";
import { currentRole } from "@/server/auth/require";
import { LogoutButton } from "@/components/LogoutButton";

async function SignedInAs() {
  const role = await currentRole();
  return (
    <div className="flex items-center gap-3 text-sm text-slate-500">
      Signed in as {role}
      <LogoutButton />
    </div>
  );
}

const TILES = [
  { href: "/pos", label: "POS", note: "Take orders", ready: true },
  { href: "/orders", label: "Orders", note: "Today's orders, reprint, void, day total", ready: true },
  { href: "/kitchen", label: "Kitchen", note: "Coming in Phase 3", ready: false },
  { href: "/print-agent", label: "Printer", note: "Connect the receipt printer", ready: true },
  { href: "/admin", label: "Admin", note: "Needs admin passcode", ready: true },
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-3xl font-bold text-blue-900">Blue Tent</h1>
        <Suspense fallback={null}>
          <SignedInAs />
        </Suspense>
      </header>
      <div className="grid grid-cols-2 gap-4">
        {TILES.map((t) =>
          t.ready ? (
            <Link key={t.href} href={t.href} className="rounded-2xl bg-white p-6 shadow active:bg-slate-100">
              <div className="text-2xl font-bold">{t.label}</div>
              <div className="text-slate-500">{t.note}</div>
            </Link>
          ) : (
            <div key={t.href} className="rounded-2xl bg-white/60 p-6 text-slate-400 shadow-sm">
              <div className="text-2xl font-bold">{t.label}</div>
              <div>{t.note}</div>
            </div>
          ),
        )}
      </div>
    </main>
  );
}
