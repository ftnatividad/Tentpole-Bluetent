"use client";

import Link from "next/link";

/** The one Home button used on every screen (POS, Transactions, Printer, Admin). */
export function HomeButton({ tone = "light" }: { tone?: "light" | "onColor" }) {
  const look = tone === "onColor" ? "bg-white/20 text-white active:bg-white/30" : "bg-sunken text-ink active:bg-line";
  return (
    <Link
      href="/"
      aria-label="Home"
      onClick={(e) => {
        // Leaving the page with no internet can crash Bluefy; stay put until the connection is back.
        if (!navigator.onLine) {
          e.preventDefault();
          alert("No internet connection. Stay on this screen until it is back.");
        }
      }}
      className={`press flex h-14 w-14 shrink-0 items-center justify-center rounded-full ${look}`}>
      <HomeIcon className="h-7 w-7" />
    </Link>
  );
}

export function HomeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M3.5 10.5 12 3.8l8.5 6.7" />
      <path d="M5.8 9v10.2a1 1 0 0 0 1 1H10v-5.4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5.4h3.2a1 1 0 0 0 1-1V9" />
    </svg>
  );
}
