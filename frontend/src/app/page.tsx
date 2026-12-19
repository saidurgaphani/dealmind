"use client";

import { useEffect, useState } from "react";

import { API_BASE_URL, ApiError, apiFetch } from "@/lib/api-client";

type Health = { status: string; service: string; version: string };
type DatabaseHealth = { status: string; database: string };
type CheckState = "checking" | "ready" | "unavailable" | "not-configured";

export default function Home() {
  const [apiState, setApiState] = useState<CheckState>("checking");
  const [databaseState, setDatabaseState] = useState<CheckState>("checking");

  useEffect(() => {
    let active = true;
    apiFetch<Health>("/health")
      .then(() => active && setApiState("ready"))
      .catch(() => active && setApiState("unavailable"));
    apiFetch<DatabaseHealth>("/health/database")
      .then(() => active && setDatabaseState("ready"))
      .catch((error: unknown) => {
        if (!active) return;
        setDatabaseState(
          error instanceof ApiError && error.code === "database_not_configured"
            ? "not-configured"
            : "unavailable",
        );
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#f6f6f3] text-[#20211f]">
      <header className="border-b border-black/8 bg-white/85">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 sm:px-8">
          <a href="/" className="flex items-center gap-3" aria-label="DealMind home">
            <span className="grid size-9 place-items-center rounded-xl bg-[#272a26] text-sm font-semibold text-[#f4c96b]">
              D
            </span>
            <span className="text-[17px] font-semibold tracking-[-0.03em]">dealmind</span>
          </a>
          <div className="flex items-center gap-2 rounded-full border border-[#e6e4dc] bg-white px-3 py-1.5 text-xs font-medium text-[#62645e]">
            <span className="size-1.5 rounded-full bg-[#d6a43e]" />
            Foundation setup
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl gap-14 px-5 pb-20 pt-16 sm:px-8 sm:pt-24 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-20">
        <div>
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.18em] text-[#9c7428]">
            Deal intelligence, with context
          </p>
          <h1 className="max-w-2xl text-5xl font-semibold leading-[1.06] tracking-[-0.055em] sm:text-6xl">
            Every conversation moves the deal forward.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#696b64]">
            DealMind is taking shape. This foundation connects the web app to its API and checks the
            services needed for the first CRM workflows.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a
              className="rounded-xl bg-[#292c27] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#3b3e38]"
              href="https://github.com/saidurgaphani/dealmind"
            >
              View project on GitHub <span aria-hidden="true">↗</span>
            </a>
            <a
              className="rounded-xl border border-[#deddd5] bg-white px-5 py-3 text-sm font-medium text-[#42443e] transition hover:bg-[#fbfaf7]"
              href={`${API_BASE_URL}/health`}
              target="_blank"
              rel="noreferrer"
            >
              API status
            </a>
          </div>
          <p className="mt-5 text-xs text-[#85877f]">
            CRM workflows and authentication are not enabled yet.
          </p>
        </div>

        <section
          aria-labelledby="system-status"
          className="rounded-3xl border border-[#e7e5dd] bg-white p-6 shadow-[0_20px_70px_-38px_rgba(28,31,25,0.2)] sm:p-8"
        >
          <div className="flex items-start justify-between gap-4 border-b border-[#efeee9] pb-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#8a8c84]">
                Environment
              </p>
              <h2 id="system-status" className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
                System status
              </h2>
            </div>
            <span className="rounded-full bg-[#f4f1e9] px-3 py-1.5 text-xs font-medium text-[#827144]">
              Development
            </span>
          </div>
          <div className="divide-y divide-[#efeee9]">
            <StatusRow label="Frontend" detail="Next.js application" state="ready" />
            <StatusRow label="API" detail="FastAPI · v1" state={apiState} />
            <StatusRow
              label="PostgreSQL"
              detail="Async database connection"
              state={databaseState}
            />
          </div>
          <div className="mt-6 rounded-2xl bg-[#f7f7f3] px-4 py-3.5 text-sm leading-6 text-[#73756d]">
            Configure{" "}
            <code className="rounded bg-white px-1.5 py-0.5 text-xs text-[#494b45]">.env</code> and
            start the API to see live readiness here.
          </div>
        </section>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-col gap-2 border-t border-black/8 px-5 py-6 text-xs text-[#888a82] sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <span>DealMind · MVP foundation</span>
        <span>PostgreSQL is the source of truth. AI suggestions will require human review.</span>
      </footer>
    </main>
  );
}

function StatusRow({ label, detail, state }: { label: string; detail: string; state: CheckState }) {
  const copy: Record<CheckState, string> = {
    checking: "Checking",
    ready: "Ready",
    unavailable: "Unavailable",
    "not-configured": "Not configured",
  };
  const color: Record<CheckState, string> = {
    checking: "bg-[#d6a43e]",
    ready: "bg-[#398466]",
    unavailable: "bg-[#bd5a51]",
    "not-configured": "bg-[#a6a69e]",
  };
  return (
    <div className="flex items-center justify-between gap-4 py-5 first:pt-6 last:pb-1">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="mt-1 text-xs text-[#8a8c84]">{detail}</p>
      </div>
      <span className="flex shrink-0 items-center gap-2 text-xs font-medium text-[#666860]">
        <span className={`size-2 rounded-full ${color[state]}`} />
        {copy[state]}
      </span>
    </div>
  );
}
