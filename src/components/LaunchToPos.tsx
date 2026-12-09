"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Pages that a (re)launch of the app should not reopen: the POS is the start screen. */
const SEND_TO_POS = new Set(["/", "/orders"]);
let checked = false;

/**
 * When the app is opened or relaunched (a full page load, e.g. Bluefy restoring the last page), start on the
 * POS instead of the Home or Transactions screen. Moving between screens inside the app is not affected,
 * because this runs only once per page load.
 */
export function LaunchToPos() {
  const router = useRouter();
  useEffect(() => {
    if (checked) return;
    checked = true;
    if (SEND_TO_POS.has(window.location.pathname)) router.replace("/pos");
  }, [router]);
  return null;
}
