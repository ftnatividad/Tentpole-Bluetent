"use client";

import { useState } from "react";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"] as const;

export function LoginForm({ next }: { next: string }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!code || busy) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ passcode: code }),
    }).catch(() => null);
    if (res?.ok) {
      window.location.assign(next);
      return;
    }
    const body = res ? await res.json().catch(() => ({})) : {};
    setError(body.error ?? "Cannot reach the server. Check the internet connection.");
    setCode("");
    setBusy(false);
  }

  function press(k: (typeof KEYS)[number]) {
    setError(null);
    if (k === "clear") setCode("");
    else if (k === "back") setCode((c) => c.slice(0, -1));
    else setCode((c) => (c.length < 12 ? c + k : c));
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        aria-label="Passcode"
        value={code}
        onChange={(e) => setCode(e.target.value.slice(0, 32))}
        className="mb-3 w-full rounded-xl border border-slate-300 px-4 py-3 text-center text-3xl tracking-[0.5em]"
      />
      <div className="mb-3 grid grid-cols-3 gap-2">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className="h-16 rounded-xl bg-slate-100 text-2xl font-semibold active:bg-slate-300"
          >
            {k === "clear" ? "C" : k === "back" ? "⌫" : k}
          </button>
        ))}
      </div>
      {error && <p className="mb-3 text-center text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={busy || !code}
        className="h-16 w-full rounded-xl bg-blue-900 text-xl font-bold text-white disabled:opacity-40"
      >
        {busy ? "Checking…" : "Unlock"}
      </button>
    </form>
  );
}
