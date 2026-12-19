"use client";

import { useAuth, useOrganization } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";

type Memory = {
  id: string;
  text: string;
  type: string | null;
  context: string | null;
  mentioned_at: string | null;
  source_interaction_id: string | null;
  category: string | null;
  time_kind: "historical" | "current";
};
type Activity = {
  id: string;
  interaction_id: string | null;
  job_type: string;
  status: string;
  attempt: number;
  error_message: string | null;
  started_at: string;
  created_at: string;
};
type MemoryCenterResult = {
  memories: Memory[];
  activity: Activity[];
  available: boolean;
  enabled: boolean;
  empty: boolean;
  message?: string | null;
};
type CurrentDeal = { stage: string; status: string; amount: number | string; currency: string };

const button =
  "rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#e5e3dc] hover:border-[#c6a15b] disabled:opacity-50";

export function MemoryCenter({
  dealId,
  currentDeal,
}: {
  dealId: string;
  currentDeal: CurrentDeal;
}) {
  const { getToken, isLoaded } = useAuth();
  const { organization } = useOrganization();
  const [data, setData] = useState<MemoryCenterResult | null>(null);
  const [query, setQuery] = useState("");
  const [recall, setRecall] = useState<Memory[] | null>(null);
  const [reflection, setReflection] = useState("");
  const [reflectionSources, setReflectionSources] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!isLoaded || !organization) return;
    try {
      setData(
        await apiFetch<MemoryCenterResult>(
          `/deals/${dealId}/memories`,
          undefined,
          await getToken(),
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Memory activity could not be loaded.");
    }
  }, [dealId, getToken, isLoaded, organization]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: "recall" | "reflect") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await apiFetch<{
        memories?: Memory[];
        answer?: string;
        based_on?: string[];
        available: boolean;
        empty: boolean;
        message?: string;
      }>(
        `/deals/${dealId}/memories/${action}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query }),
        },
        await getToken(),
      );
      if (!result.available) throw new Error(result.message || "Hindsight memory is unavailable.");
      setRecall(action === "recall" ? (result.memories ?? []) : null);
      setReflection(action === "reflect" ? (result.answer ?? "") : "");
      setReflectionSources(action === "reflect" ? (result.based_on ?? []) : []);
      setNotice(
        result.empty ? "No relevant historical memory was found." : "Memory results loaded.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Memory request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function retain() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await apiFetch<{ retained: number; failed: number; skipped: number }>(
        `/deals/${dealId}/memories/retain`,
        { method: "POST" },
        await getToken(),
      );
      setNotice(
        `${result.retained} approved insight(s) retained; ${result.failed} failed; ${result.skipped} already complete.`,
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Approved insights could not be retained.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="mt-8 rounded-2xl border border-white/8 bg-[#111311] p-5 sm:p-6"
      aria-labelledby="memory-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#c6a15b]">
            Deal-specific memory
          </p>
          <h2 id="memory-heading" className="mt-2 text-xl font-semibold">
            Memory Center
          </h2>
          <p className="mt-1 text-sm text-[#898a81]">
            Historical context stored for this deal only.
          </p>
        </div>
        <button className={button} type="button" disabled={busy} onClick={() => void retain()}>
          Retain approved insights / retry
        </button>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-white/8 bg-[#0b0d0b] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#898a81]">Current CRM facts</p>
          <p className="mt-2 text-sm capitalize">
            {currentDeal.stage.replaceAll("_", " ")} · {currentDeal.status}
          </p>
          <p className="mt-1 text-sm text-[#b6b6ad]">
            {currentDeal.currency} {Number(currentDeal.amount).toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#0b0d0b] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#898a81]">Memory connection</p>
          <p className="mt-2 text-sm">
            {!data?.enabled ? "Not enabled yet" : data.available ? "Connected" : "Unavailable"}
          </p>
          <p className="mt-1 text-xs text-[#898a81]">
            Memory remains historical; CRM fields above are current.
          </p>
        </div>
      </div>

      <form
        className="mt-5 flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          void run("recall");
        }}
      >
        <input
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0b0d0b] px-3 py-2.5 text-sm outline-none focus:border-[#c6a15b]"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          minLength={3}
          maxLength={2000}
          placeholder="Ask about objections, requirements, preferences…"
          required
        />
        <button
          className="rounded-lg bg-[#c6a15b] px-4 py-2.5 text-sm font-semibold text-[#15130f] disabled:opacity-50"
          type="submit"
          disabled={busy}
        >
          Recall
        </button>
        <button
          className={button}
          type="button"
          disabled={busy || query.trim().length < 3}
          onClick={() => void run("reflect")}
        >
          Reflect
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-3 text-sm text-[#ff9188]">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-3 text-sm text-[#c6a15b]">
          {notice}
        </p>
      )}
      {reflection && (
        <div className="mt-4 rounded-xl border border-[#c6a15b]/20 bg-[#17150f] p-4">
          <p className="whitespace-pre-wrap text-sm leading-6">{reflection}</p>
          {!!reflectionSources.length && (
            <ul className="mt-3 space-y-1 border-t border-white/10 pt-3 text-xs text-[#898a81]">
              {reflectionSources.map((source) => (
                <li key={source}>Based on historical memory: {source}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {recall && <MemoryList memories={recall} />}

      <div className="mt-6">
        <h3 className="text-sm font-semibold">Stored deal memories</h3>
        {!data ? (
          <p className="mt-3 text-sm text-[#898a81]">Loading memory…</p>
        ) : data.message ? (
          <p className="mt-3 text-sm text-[#ffb6ad]">{data.message}</p>
        ) : data.empty ? (
          <p className="mt-3 rounded-lg border border-dashed border-white/12 p-4 text-sm text-[#898a81]">
            No memories have been retained for this deal yet. Approve insights, then retain them
            here.
          </p>
        ) : (
          <MemoryList memories={data.memories} />
        )}
      </div>

      <div className="mt-6">
        <h3 className="text-sm font-semibold">Memory activity</h3>
        {!data?.activity.length ? (
          <p className="mt-3 text-sm text-[#898a81]">No memory operations yet.</p>
        ) : (
          <ol className="mt-3 space-y-2">
            {data.activity.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-white/8 bg-[#0b0d0b] px-3 py-3 text-sm"
              >
                <div>
                  <p className="font-medium">
                    {item.job_type.replace("hindsight_", "").replaceAll("_", " ")}
                  </p>
                  <p className="mt-1 text-xs text-[#898a81]">
                    Attempt {item.attempt} · {new Date(item.created_at).toLocaleString()}
                  </p>
                  {item.error_message && (
                    <p className="mt-1 text-xs text-[#ff9188]">{item.error_message}</p>
                  )}
                </div>
                <span
                  className={
                    item.status === "completed"
                      ? "text-xs text-[#9ac7a5]"
                      : item.status === "failed"
                        ? "text-xs text-[#ff9188]"
                        : "text-xs text-[#c6a15b]"
                  }
                >
                  {item.status}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function MemoryList({ memories }: { memories: Memory[] }) {
  if (!memories.length)
    return <p className="mt-3 text-sm text-[#898a81]">No matching historical facts found.</p>;
  return (
    <ul className="mt-3 space-y-2">
      {memories.map((memory) => (
        <li key={memory.id} className="rounded-xl border border-white/8 bg-[#0b0d0b] p-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wider text-[#c6a15b]">
            <span>{memory.category || memory.type || "memory"}</span>
            <span>Historical</span>
            {memory.mentioned_at && <time>{new Date(memory.mentioned_at).toLocaleString()}</time>}
          </div>
          <p className="mt-2 text-sm leading-6 text-[#e5e3dc]">{memory.text}</p>
          {memory.context && <p className="mt-2 text-xs text-[#898a81]">{memory.context}</p>}
          {memory.source_interaction_id && (
            <p className="mt-2 text-xs text-[#898a81]">
              Source interaction: {memory.source_interaction_id}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
