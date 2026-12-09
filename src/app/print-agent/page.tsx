import { HomeButton } from "@/components/HomeButton";
import { PrintAgentClient } from "./PrintAgentClient";

export default function PrintAgentPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <header className="mb-6 flex items-center gap-3">
        <HomeButton />
        <h1 className="text-2xl font-bold">Receipt printer</h1>
      </header>
      <PrintAgentClient />
    </main>
  );
}
