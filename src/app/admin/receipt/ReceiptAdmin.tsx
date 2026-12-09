"use client";

import { useState } from "react";
import { ReceiptPreview } from "@/components/ReceiptPreview";
import { blocksToText, layoutReceipt } from "@/lib/receipt/layout32";
import { sampleReceipt } from "@/lib/receipt/sample";
import { AdminHeader, Banner, btnPrimary, btnTonal, Field, useAdminData } from "../ui";

interface Receipt {
  header: string[];
  footer: string[];
}

/** Admin: receipt header/footer text with a live preview of the exact 32-column layout. */
export function ReceiptAdmin() {
  const { data, error, setError, busy, saved, act } = useAdminData<Receipt>("/api/admin/receipt", "receipt");
  return (
    <div className="flex min-h-dvh flex-col">
      <AdminHeader title="Receipt" />
      {!data && !error && <p className="p-6 text-muted">Loading…</p>}
      {data && <Editor key={JSON.stringify(data)} saved={data} busy={busy} act={act} onError={setError} />}
      <Banner error={error} saved={saved} onClose={() => setError(null)} />
    </div>
  );
}

function Editor({
  saved,
  busy,
  act,
  onError,
}: {
  saved: Receipt;
  busy: boolean;
  act: (body: unknown, ok?: string) => Promise<unknown>;
  onError: (e: string | null) => void;
}) {
  const [header, setHeader] = useState(saved.header.join("\n"));
  const [footer, setFooter] = useState(saved.footer.join("\n"));
  const [grab, setGrab] = useState(false);
  const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
  const tooLong = [...lines(header), ...lines(footer)].filter((l) => l.length > 32);
  const tooMany = lines(header).length > 4 || lines(footer).length > 4;
  const changed = header !== saved.header.join("\n") || footer !== saved.footer.join("\n");

  const preview = blocksToText(
    layoutReceipt(sampleReceipt({ grab, date: "2026-12-10", time: "12:34", header: lines(header), footer: lines(footer) })),
  );

  async function testPrint() {
    const res = await fetch("/api/print-jobs/test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ grab }) }).catch(() => null);
    onError(res?.ok ? null : "Could not queue the test print.");
    if (res?.ok) alert("Test receipt sent to the printer queue (it prints at the counter iPad).");
  }

  return (
    <main className="grid flex-1 gap-4 p-4 pt-0 md:grid-cols-2">
      <section className="space-y-4 rounded-4xl bg-card p-5">
        <Field label="Header — printed under the logo" hint="One line per row, up to 4 rows, 32 characters each.">
          <textarea value={header} onChange={(e) => setHeader(e.target.value)} rows={4} className="w-full rounded-2xl bg-sunken p-4 font-mono text-sm outline-none focus:ring-2 focus:ring-store" />
        </Field>
        <Field label="Footer — printed at the bottom" hint="e.g. Thank you! / Follow us @bluetent">
          <textarea value={footer} onChange={(e) => setFooter(e.target.value)} rows={4} className="w-full rounded-2xl bg-sunken p-4 font-mono text-sm outline-none focus:ring-2 focus:ring-store" />
        </Field>
        {tooLong.length > 0 && <p className="rounded-2xl bg-warn-soft p-3 text-sm">Too long for one receipt line: {tooLong.map((l) => `“${l}” (${l.length})`).join(", ")}</p>}
        {tooMany && <p className="rounded-2xl bg-warn-soft p-3 text-sm">At most 4 rows each.</p>}
        <div className="flex flex-wrap gap-2">
          <button
            disabled={busy || !changed || tooLong.length > 0 || tooMany}
            onClick={() => act({ header: lines(header), footer: lines(footer) }, "Receipt text saved")}
            className={btnPrimary}
          >
            Save
          </button>
          <button disabled={busy || changed} onClick={testPrint} className={btnTonal} title={changed ? "Save first" : undefined}>
            Test print
          </button>
        </div>
        <p className="text-xs text-muted">Test print uses the saved text. New orders use it as soon as it is saved.</p>
      </section>
      <section className="rounded-4xl bg-card p-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold">Preview</h2>
          <div className="flex rounded-full bg-sunken p-1">
            {[false, true].map((g) => (
              <button key={String(g)} onClick={() => setGrab(g)} className={`h-9 rounded-full px-4 text-sm font-semibold ${grab === g ? (g ? "bg-grab text-white" : "bg-store text-white") : ""}`}>
                {g ? "Grab" : "Store"}
              </button>
            ))}
          </div>
        </div>
        <ReceiptPreview text={preview} />
      </section>
    </main>
  );
}
