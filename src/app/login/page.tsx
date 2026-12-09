import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

async function LoginBody({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/";
  const needAdmin = sp.need === "admin";
  return (
    <>
      <p className="mb-6 text-center text-sm text-slate-500">
        {needAdmin ? "This page needs the admin passcode." : "Staff or admin passcode."}
      </p>
      <LoginForm next={next} />
    </>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-512.png" alt="Blue Tent" className="mx-auto mb-4 h-28 w-28" />
        <h1 className="mb-1 text-center text-2xl font-bold">Enter passcode</h1>
        <Suspense fallback={null}>
          <LoginBody searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
