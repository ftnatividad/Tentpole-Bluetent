import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

async function LoginBody({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/";
  const needAdmin = sp.need === "admin";
  return (
    <>
      <p className="mb-5 text-center text-white/60">{needAdmin ? "This page needs the admin passcode." : "Enter the staff or admin passcode"}</p>
      <LoginForm next={next} />
    </>
  );
}

/** Passcode screen, designed around the black Blue Tent banner. */
export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-black px-6 py-10 text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/banner.png" alt="Blue Tent — Burgers and Shakes" className="mb-6 w-full max-w-lg" />
      <div className="w-full max-w-xs">
        <Suspense fallback={null}>
          <LoginBody searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
