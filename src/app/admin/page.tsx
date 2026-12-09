import Link from "next/link";

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-blue-900">Admin</h1>
        <Link href="/" className="text-blue-900 underline">
          Home
        </Link>
      </header>
      <p className="text-slate-600">Menu, prices, ingredients and exports arrive in Phase 2. You are signed in with the admin passcode.</p>
    </main>
  );
}
