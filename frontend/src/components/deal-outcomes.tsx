"use client";

import { useAuth } from "@clerk/nextjs";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";

type Outcome = {
  id: string;
  outcome: "won" | "lost" | "no_decision";
  reason: string;
  customer_feedback: string | null;
  final_deal_value: string | number | null;
  winning_factors: string[];
  lost_reasons: string[];
  competitor_involvement: string | null;
  summary: string;
  recorded_at: string;
  memory_status: string;
  memory_error: string | null;
};
type FollowUp = {
  id: string;
  title: string;
  due_at: string;
  status: string;
};
const input =
  "w-full rounded-lg border border-white/10 bg-[#101210] px-3 py-2.5 text-sm text-white outline-none focus:border-[#c6a15b]";

export function DealOutcomes({ dealId, dealStatus }: { dealId: string; dealStatus: string }) {
  const { getToken } = useAuth();
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [tasks, setTasks] = useState<FollowUp[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const token = await getToken();
    const [outcomeRows, followUpRows] = await Promise.all([
      apiFetch<Outcome[]>(`/deals/${dealId}/outcomes`, undefined, token),
      apiFetch<FollowUp[]>(`/deals/${dealId}/follow-ups`, undefined, token),
    ]);
    setOutcomes(outcomeRows);
    setTasks(followUpRows);
  }, [dealId, getToken]);

  useEffect(() => {
    void load().catch((e: unknown) =>
      setError(e instanceof Error ? e.message : "Could not load deal activity"),
    );
  }, [load]);

  async function recordOutcome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const split = (value: FormDataEntryValue | undefined) =>
      String(value ?? "")
        .split("\n")
        .map((v) => v.trim())
        .filter(Boolean);
    const body = {
      outcome: data.outcome,
      reason: data.reason,
      customer_feedback: data.customer_feedback || null,
      final_deal_value: data.final_deal_value ? String(data.final_deal_value) : null,
      winning_factors: split(data.winning_factors),
      lost_reasons: split(data.lost_reasons),
      competitor_involvement: data.competitor_involvement || null,
    };
    try {
      const result = await apiFetch<Outcome>(
        `/deals/${dealId}/outcomes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
        await getToken(),
      );
      setNotice(
        result.memory_status === "completed"
          ? "Outcome recorded and retained in this deal’s memory."
          : "Outcome saved in PostgreSQL. Hindsight retention needs a retry.",
      );
      setModalOpen(false);
      await load();
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save outcome");
    } finally {
      setBusy(false);
    }
  }

  async function retryRetain(outcomeId: string) {
    setBusy(true);
    setError("");
    try {
      const result = await apiFetch<Outcome>(
        `/deals/${dealId}/outcomes/${outcomeId}/retain`,
        { method: "POST" },
        await getToken(),
      );
      setNotice(
        result.memory_status === "completed"
          ? "Outcome retained in this deal’s memory."
          : "Retention is still unavailable; the outcome remains saved.",
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not retry retention");
    } finally {
      setBusy(false);
    }
  }

  async function createFollowUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      await apiFetch(
        `/deals/${dealId}/follow-ups`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: data.title,
            due_at: new Date(String(data.due_at)).toISOString(),
          }),
        },
        await getToken(),
      );
      form.reset();
      setNotice("Follow-up scheduled.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not schedule follow-up");
    } finally {
      setBusy(false);
    }
  }

  async function completeFollowUp(taskId: string) {
    setBusy(true);
    setError("");
    try {
      await apiFetch(
        `/follow-ups/${taskId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "completed" }),
        },
        await getToken(),
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update follow-up");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 grid gap-5 xl:grid-cols-2">
      {error && (
        <p
          role="alert"
          className="xl:col-span-2 rounded-lg border border-red-900/60 bg-red-950/20 p-3 text-sm text-red-200"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="xl:col-span-2 text-sm text-[#d9bd7c]">
          {notice}
        </p>
      )}
      <div className="rounded-xl border border-white/8 bg-[#111311] p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold">Deal outcomes</h3>
            <p className="mt-1 text-xs text-[#898a81]">
              Recorded results stay attached to this deal.
            </p>
          </div>
          {dealStatus === "open" && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="rounded-lg bg-[#c6a15b] px-3 py-2 text-sm font-semibold text-[#15130f]"
            >
              Close deal
            </button>
          )}
        </div>
        {!outcomes.length ? (
          <p className="mt-5 text-sm text-[#77786f]">No outcome recorded.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {outcomes.map((item) => (
              <article key={item.id} className="rounded-lg border border-white/7 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium capitalize">{item.outcome.replaceAll("_", " ")}</p>
                  <time className="text-xs text-[#898a81]">
                    {new Date(item.recorded_at).toLocaleDateString()}
                  </time>
                </div>
                <p className="mt-2 text-sm text-[#c8c8bf]">{item.summary}</p>
                <p className="mt-2 text-xs text-[#898a81]">
                  Memory learning: {item.memory_status.replaceAll("_", " ")}
                </p>
                {item.memory_status !== "completed" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void retryRetain(item.id)}
                    className="mt-3 rounded-lg border border-white/12 px-3 py-1.5 text-xs disabled:opacity-50"
                  >
                    Retry memory retention
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
      <div className="rounded-xl border border-white/8 bg-[#111311] p-5">
        <h3 className="font-semibold">Follow-ups</h3>
        <p className="mt-1 text-xs text-[#898a81]">
          Schedule dated next steps and clear them when complete.
        </p>
        {dealStatus === "open" && (
          <form onSubmit={createFollowUp} className="mt-4 grid gap-2 sm:grid-cols-[1fr_190px_auto]">
            <input
              className={input}
              name="title"
              placeholder="Follow-up action"
              required
              maxLength={500}
            />
            <input className={input} name="due_at" type="datetime-local" required />
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg border border-[#c6a15b]/50 px-3 py-2 text-sm text-[#d9bd7c]"
            >
              Add
            </button>
          </form>
        )}
        {!tasks.length ? (
          <p className="mt-5 text-sm text-[#77786f]">No follow-ups scheduled.</p>
        ) : (
          <ul className="mt-4 divide-y divide-white/6">
            {tasks.map((task) => (
              <li key={task.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p
                    className={`text-sm ${task.status === "completed" ? "text-[#73746c] line-through" : "text-[#deded7]"}`}
                  >
                    {task.title}
                  </p>
                  <p className="mt-1 text-xs text-[#898a81]">
                    Due {new Date(task.due_at).toLocaleString()}
                  </p>
                </div>
                {task.status === "open" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void completeFollowUp(task.id)}
                    className="text-xs text-[#d9bd7c]"
                  >
                    Complete
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="outcome-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <form
            onSubmit={recordOutcome}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#111311] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 id="outcome-title" className="text-xl font-semibold">
                  Record deal outcome
                </h2>
                <p className="mt-1 text-sm text-[#898a81]">
                  The outcome is saved before the memory operation is attempted.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setModalOpen(false)}
                className="text-[#898a81]"
              >
                ✕
              </button>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-xs text-[#a5a59c]">
                Result
                <select className={input} name="outcome">
                  <option value="won">Won</option>
                  <option value="lost">Lost</option>
                  <option value="no_decision">No decision</option>
                </select>
              </label>
              <label className="grid gap-1.5 text-xs text-[#a5a59c]">
                Final deal value
                <input
                  className={input}
                  name="final_deal_value"
                  type="number"
                  min="0"
                  step="0.01"
                />
              </label>
              <label className="grid gap-1.5 text-xs text-[#a5a59c] sm:col-span-2">
                Outcome reason
                <textarea className={input} name="reason" rows={2} required maxLength={4000} />
              </label>
              <label className="grid gap-1.5 text-xs text-[#a5a59c] sm:col-span-2">
                Customer feedback
                <textarea className={input} name="customer_feedback" rows={2} maxLength={6000} />
              </label>
              <label className="grid gap-1.5 text-xs text-[#a5a59c]">
                Winning factors, one per line
                <textarea className={input} name="winning_factors" rows={3} maxLength={4000} />
              </label>
              <label className="grid gap-1.5 text-xs text-[#a5a59c]">
                Lost reasons, one per line
                <textarea className={input} name="lost_reasons" rows={3} maxLength={4000} />
              </label>
              <label className="grid gap-1.5 text-xs text-[#a5a59c] sm:col-span-2">
                Competitor involvement
                <textarea
                  className={input}
                  name="competitor_involvement"
                  rows={2}
                  maxLength={2000}
                />
              </label>
            </div>
            <p className="mt-3 text-xs text-[#898a81]">
              One outcome is anecdotal evidence. DealMind tracks repeated signals separately and
              does not claim that a factor caused a win.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-white/12 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#c6a15b] px-4 py-2 text-sm font-semibold text-[#15130f] disabled:opacity-50"
              >
                {busy ? "Saving…" : "Save outcome and close"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
