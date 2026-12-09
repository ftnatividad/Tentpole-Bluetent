/** On-screen receipt preview: same 32-column text the printer gets, with the logo bitmap in place of [LOGO]. */
export function ReceiptPreview({ text }: { text: string }) {
  const parts = text.split("[LOGO]");
  return (
    <div className="mx-auto my-2 w-[22rem] max-w-full rounded bg-white p-3 shadow-inner ring-1 ring-slate-200">
      {parts.map((p, i) => (
        <div key={i}>
          {i > 0 && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/receipt-logo.png" alt="Receipt logo" className="w-full [image-rendering:pixelated]" />
          )}
          <pre className="overflow-hidden font-mono text-[11px] leading-tight whitespace-pre">{p.replace(/^\n/, "")}</pre>
        </div>
      ))}
    </div>
  );
}
