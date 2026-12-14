import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="text-5xl">📴</div>
      <h1 className="text-xl font-bold">No internet</h1>
      <p className="text-gray-600">This page has not been opened before on this phone. You can still add an expense — it will upload when you are back online.</p>
      <Link href="/expense/new" className="btn-primary w-full">
        + Add expense
      </Link>
    </main>
  );
}
