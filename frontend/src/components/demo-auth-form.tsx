"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

export const DEMO_PROFILE_KEY = "dealmind_demo_profile_v1";

export function DemoAuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const signingUp = mode === "sign-up";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const enteredName = String(form.get("name") ?? "").trim();
    const name = enteredName || email.split("@")[0]?.replace(/[._-]/g, " ") || "Demo Rep";
    if (!email.includes("@") || (signingUp && !enteredName)) {
      setError(
        signingUp ? "Enter your name and a valid email address." : "Enter a valid email address.",
      );
      setBusy(false);
      return;
    }
    try {
      localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify({ name, email, demo: true }));
      router.push("/demo");
    } catch {
      setError("This browser could not save the demo profile. Check its local storage settings.");
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#0b0c0b] px-5 py-10 text-[#f1f0eb]">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111311] p-6 sm:p-8">
        <Link href="/" className="text-sm font-semibold tracking-wide text-[#d9bd7c]">
          DEALMIND
        </Link>
        <p className="mt-7 text-xs font-semibold uppercase tracking-[.18em] text-[#c6a15b]">
          Demo account
        </p>
        <h1 className="mt-2 text-2xl font-semibold">
          {signingUp ? "Create a demo profile" : "Sign in to the demo"}
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#999a92]">
          This keeps a profile on this browser only. No account is created, and credentials are
          never sent or saved.
        </p>
        <form onSubmit={submit} className="mt-7 space-y-4">
          {signingUp && (
            <label className="block text-sm text-[#d4d4cd]">
              Name
              <input
                name="name"
                required
                autoComplete="name"
                maxLength={80}
                className="mt-2 w-full rounded-lg border border-white/10 bg-[#0c0e0c] px-3 py-3 text-white outline-none focus:border-[#c6a15b]"
                placeholder="Alex Morgan"
              />
            </label>
          )}
          <label className="block text-sm text-[#d4d4cd]">
            Email
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              maxLength={254}
              className="mt-2 w-full rounded-lg border border-white/10 bg-[#0c0e0c] px-3 py-3 text-white outline-none focus:border-[#c6a15b]"
              placeholder="you@example.com"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-rose-300">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-[#c6a15b] px-4 py-3 text-sm font-semibold text-[#15130f] disabled:opacity-60"
          >
            {busy ? "Opening demo…" : signingUp ? "Create demo profile" : "Continue to demo"}
          </button>
        </form>
        <div className="mt-5 flex justify-between text-sm text-[#a3a399]">
          <Link href="/demo" className="hover:text-white">
            Skip to demo
          </Link>
          <Link href={signingUp ? "/demo/sign-in" : "/demo/sign-up"} className="text-[#d9bd7c]">
            {signingUp ? "Demo sign in" : "Demo sign up"}
          </Link>
        </div>
        <p className="mt-6 border-t border-white/8 pt-4 text-xs leading-5 text-[#74756c]">
          Demo records and actions are simulated in your browser. Groq, Clerk, Neon, and Hindsight
          are not contacted.
        </p>
      </div>
    </main>
  );
}
