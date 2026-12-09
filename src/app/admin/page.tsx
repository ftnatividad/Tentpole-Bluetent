import { HomeButton } from "@/components/HomeButton";

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <header className="mb-6 flex items-center gap-3">
        <HomeButton />
        <h1 className="text-2xl font-bold">Admin</h1>
      </header>
      <p className="rounded-4xl bg-card p-6 text-muted">Menu, prices, ingredients and exports arrive in Phase 2. You are signed in with the admin passcode.</p>
    </main>
  );
}
