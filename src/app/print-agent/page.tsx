import Link from "next/link";
import { PrintAgentClient } from "./PrintAgentClient";

export default function PrintAgentPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-blue-900">Receipt printer</h1>
        <Link href="/" className="text-blue-900 underline">
          Home
        </Link>
      </header>
      <PrintAgentClient />
    </main>
  );
}
