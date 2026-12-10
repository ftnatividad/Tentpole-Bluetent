"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { HomeButton } from "@/components/HomeButton";

/** Header for every admin screen: Home, back to the admin hub, title. */
export function AdminHeader({ title, back = true, children }: { title: string; back?: boolean; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-3 px-4 py-3">
      <HomeButton />
      {back && (
        <Link href="/admin" className="press flex h-12 items-center rounded-full bg-sunken px-4 font-semibold">
          ← Back office
        </Link>
      )}
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="flex-1" />
      {children}
    </header>
  );
}

/** Loads JSON from an admin endpoint and posts actions to it; every POST returns the fresh data under `key`. */
export function useAdminData<T>(url: string, key: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(url).catch(() => null);
    if (!res) return setError("No connection. Check the internet and try again.");
    if (res.status === 401 || res.status === 403) return setError("The admin passcode is needed — go Home, Lock, and unlock with the admin passcode.");
    if (!res.ok) return setError(`Could not load (${res.status}).`);
    setData(await res.json());
    setError(null);
  }, [url]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(null), 3000);
    return () => clearTimeout(t);
  }, [saved]);

  /** Returns the action result (e.g. a new id) or null on failure (error shown). */
  const act = useCallback(
    async (body: unknown, okText = "Saved"): Promise<{ id?: string } | null> => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(d.error ?? (d.issues?.[0]?.message ? `Check the form: ${d.issues[0].message}` : `Could not save (${res.status}).`));
          return null;
        }
        if (d[key]) setData(d[key]);
        setSaved(okText);
        return d;
      } catch {
        setError("No connection — nothing was saved. Try again.");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [url, key],
  );

  return { data, error, setError, busy, saved, act, reload: load };
}

export function Banner({ error, saved, onClose }: { error: string | null; saved: string | null; onClose: () => void }) {
  if (error)
    return (
      <p className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-2xl bg-danger-soft p-4 font-semibold text-danger shadow-lg" onClick={onClose}>
        {error}
      </p>
    );
  if (saved) return <p className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-2xl bg-ok-soft p-4 font-semibold text-grab-ink shadow-lg">{saved}</p>;
  return null;
}

export const inputCls = "h-12 w-full rounded-2xl bg-sunken px-4 text-ink outline-none focus:ring-2 focus:ring-store";
export const btn = "press h-12 rounded-full px-5 font-semibold disabled:opacity-40";
export const btnPrimary = `${btn} bg-store text-white`;
export const btnTonal = `${btn} bg-sunken text-ink`;

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="press flex items-center gap-3 text-left">
      <span className={`flex h-8 w-14 items-center rounded-full p-1 transition-colors ${checked ? "bg-store" : "bg-slate-300"}`}>
        <span className={`h-6 w-6 rounded-full bg-card shadow transition-transform ${checked ? "translate-x-6" : ""}`} />
      </span>
      <span className="font-semibold">{label}</span>
    </button>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/30 sm:items-center" onClick={onClose}>
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-4xl bg-card p-5 sm:rounded-4xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-2xl font-bold">{title}</h2>
          <button onClick={onClose} className={btnTonal}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function UpDown({ onUp, onDown, disabled }: { onUp: () => void; onDown: () => void; disabled?: boolean }) {
  const b = "press flex h-10 w-10 items-center justify-center rounded-full bg-sunken disabled:opacity-30";
  return (
    <span className="flex gap-1">
      <button aria-label="Move up" disabled={disabled} onClick={onUp} className={b}>
        ↑
      </button>
      <button aria-label="Move down" disabled={disabled} onClick={onDown} className={b}>
        ↓
      </button>
    </span>
  );
}
