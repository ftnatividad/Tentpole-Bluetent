"use client";

import { useRouter } from "next/navigation";

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="rounded-lg border border-slate-300 px-3 py-1 text-slate-600"
      onClick={async () => {
        await fetch("/api/auth/login", { method: "DELETE" });
        router.push("/login");
        router.refresh();
      }}
    >
      Lock
    </button>
  );
}
