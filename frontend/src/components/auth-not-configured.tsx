import Link from "next/link";

export function AuthNotConfigured() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#0b0c0b] p-6 text-[#f1f0eb]">
      <div className="max-w-lg rounded-2xl border border-white/10 bg-[#111311] p-8">
        <Link href="/" className="text-sm font-semibold tracking-wide text-[#d9bd7c]">
          DEALMIND
        </Link>
        <h1 className="mt-7 text-2xl font-semibold">Live sign-in isn’t configured</h1>
        <p className="mt-3 text-sm leading-6 text-[#999a92]">
          Add your Clerk publishable and secret keys to enable real accounts. You can explore the
          complete sample workspace in demo mode now.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/demo"
            className="rounded-lg bg-[#c6a15b] px-4 py-3 text-sm font-semibold text-[#15130f]"
          >
            Open interactive demo
          </Link>
          <Link href="/" className="rounded-lg border border-white/15 px-4 py-3 text-sm">
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
