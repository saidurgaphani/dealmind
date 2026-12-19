import Link from "next/link";
import { LandingActions } from "@/components/landing-actions";

export const instant = false;

export default function Home() {
  return (
    <main className="min-h-screen bg-[#0b0c0b] text-[#f1f0eb]">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link href="/" className="flex items-center gap-3 text-lg font-semibold">
          <span className="grid size-9 place-items-center rounded-xl bg-[#c6a15b] text-black">
            D
          </span>
          dealmind
        </Link>
        <Link href="/demo" className="text-sm text-[#d9bd7c] hover:text-white">
          Open demo
        </Link>
      </header>
      <section className="mx-auto grid max-w-7xl gap-12 px-6 py-20 md:grid-cols-[1.1fr_.9fr] md:items-center md:py-32">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-[#c6a15b]">
            Deal intelligence, with context
          </p>
          <h1 className="mt-6 max-w-3xl text-5xl font-semibold leading-[1.05] tracking-[-.055em] sm:text-7xl">
            Know what moves every deal forward.
          </h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-[#9b9b92]">
            Keep customer relationships, pipeline, and next steps in one calm workspace built for
            thoughtful selling.
          </p>
          <LandingActions />
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#111311] p-6 sm:p-8">
          <div className="flex items-center justify-between border-b border-white/8 pb-5">
            <div>
              <p className="text-xs text-[#898a81]">YOUR DEAL WORKSPACE</p>
              <p className="mt-2 text-2xl font-semibold">Context for every next step</p>
            </div>
            <span className="size-2 rounded-full bg-[#c6a15b]" />
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              ["01", "Customers", "Company details and shared context"],
              ["02", "Deals", "Stages, owners, close dates, and value"],
              ["03", "Insights", "A foundation for conversation memory"],
            ].map(([number, title, description]) => (
              <div key={number} className="rounded-xl border border-white/8 bg-[#151715] p-4">
                <p className="text-xs text-[#c6a15b]">{number}</p>
                <p className="mt-4 text-sm font-medium">{title}</p>
                <p className="mt-2 text-xs leading-5 text-[#85867e]">{description}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 text-xs text-[#686960]">
            Try the seeded Acme Technologies workspace without an account. Demo changes stay in this
            browser.
          </p>
        </div>
      </section>
    </main>
  );
}
