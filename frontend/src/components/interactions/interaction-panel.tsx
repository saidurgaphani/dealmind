"use client";

import { useAuth } from "@clerk/nextjs";
import { type FormEvent, useCallback, useEffect, useState } from "react";

import { ApiError, apiFetch } from "@/lib/api-client";

type Interaction = {
  id: string;
  title: string;
  occurred_at: string;
  source: "manual" | "upload";
  extracted_text: string;
  summary: string | null;
  processing_status: string;
  processing_error: string | null;
  attempt_count: number;
};
type Insight = {
  id: string;
  insight_type: string;
  content: string;
  evidence_excerpt: string;
  confidence: number;
  classification: "explicit" | "inferred";
  review_status: "pending" | "approved" | "rejected";
};
const inputClass =
  "w-full rounded-lg border border-white/10 bg-[#101210] px-3 py-2.5 text-sm text-white outline-none placeholder:text-[#66675f] focus:border-[#c6a15b]";
const buttonClass =
  "rounded-lg bg-[#c6a15b] px-3 py-2 text-xs font-semibold text-[#15130f] disabled:opacity-50";

export function InteractionPanel({ dealId }: { dealId: string }) {
  const { getToken } = useAuth();
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [insights, setInsights] = useState<Record<string, Insight[]>>({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      const rows = await apiFetch<Interaction[]>(`/deals/${dealId}/interactions`, undefined, token);
      setInteractions(rows);
      const completed = rows.filter((row) => row.processing_status === "completed");
      const result = await Promise.all(
        completed.map(
          async (row) =>
            [
              row.id,
              await apiFetch<Insight[]>(`/interactions/${row.id}/insights`, undefined, token),
            ] as const,
        ),
      );
      setInsights(Object.fromEntries(result));
    } finally {
      setLoading(false);
    }
  }, [dealId, getToken]);
  useEffect(() => {
    load().catch((reason: unknown) => setError(message(reason)));
  }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    const notes = String(data.get("raw_text") ?? "").trim();
    if ((file instanceof File && file.size > 0) === Boolean(notes)) {
      setError("Add either manual notes or one transcript file.");
      return;
    }
    setBusy(true);
    try {
      const token = await getToken();
      let created: Interaction;
      if (file instanceof File && file.size > 0) {
        const upload = new FormData();
        upload.set("title", String(data.get("title")));
        upload.set("occurred_at", new Date(String(data.get("occurred_at"))).toISOString());
        upload.set("file", file);
        created = await apiFetch<Interaction>(
          `/deals/${dealId}/interactions`,
          {
            method: "POST",
            body: upload,
          },
          token,
        );
      } else {
        created = await apiFetch<Interaction>(
          `/deals/${dealId}/interactions`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: data.get("title"),
              occurred_at: new Date(String(data.get("occurred_at"))).toISOString(),
              raw_text: notes,
            }),
          },
          token,
        );
      }
      const processed = await process(created, token);
      form.reset();
      await load();
      setExpanded(processed.id);
      setSuccess("Conversation analyzed. Review its evidence-linked insights below.");
    } catch (reason) {
      setError(message(reason));
      await load().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  async function process(row: Interaction, token?: string | null) {
    setBusy(true);
    setError("");
    try {
      const result = await apiFetch<Interaction>(
        `/interactions/${row.id}/process`,
        { method: "POST" },
        token ?? (await getToken()),
      );
      await load();
      return result;
    } catch (reason) {
      setError(message(reason));
      await load().catch(() => undefined);
      throw reason;
    } finally {
      setBusy(false);
    }
  }

  async function review(insightId: string, action: "approve" | "reject") {
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/insights/${insightId}/${action}`, { method: "POST" }, await getToken());
      await load();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }

  async function saveInsight(insight: Insight, form: HTMLFormElement) {
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      await apiFetch(
        `/insights/${insight.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: data.get("type"),
            content: data.get("content"),
            evidence_excerpt: data.get("evidence_excerpt"),
            confidence: Number(data.get("confidence")),
            classification: data.get("classification"),
          }),
        },
        await getToken(),
      );
      await load();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 rounded-xl border border-white/8 bg-[#111311] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#c6a15b]">
            Conversation intelligence
          </p>
          <h2 className="mt-2 text-xl font-semibold">Meeting notes and transcripts</h2>
          <p className="mt-1 text-sm text-[#898a81]">
            Review every AI insight before it can be used as deal memory.
          </p>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-red-900/60 px-3 py-2 text-sm text-red-200"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="mt-4 rounded-lg border border-[#c6a15b]/30 px-3 py-2 text-sm text-[#d9bd7c]"
        >
          {success}
        </p>
      )}
      <form onSubmit={submit} className="mt-5 grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-xs text-[#a5a59c]">
          Meeting title
          <input
            name="title"
            required
            maxLength={250}
            className={inputClass}
            placeholder="Discovery call"
          />
        </label>
        <label className="grid gap-1.5 text-xs text-[#a5a59c]">
          Interaction date
          <input
            name="occurred_at"
            type="datetime-local"
            required
            className={inputClass}
            defaultValue={localDateTime()}
          />
        </label>
        <label className="grid gap-1.5 text-xs text-[#a5a59c] sm:col-span-2">
          Manual notes
          <textarea
            name="raw_text"
            rows={4}
            maxLength={200000}
            className={inputClass}
            placeholder="Paste meeting notes here, or attach a transcript below."
          />
        </label>
        <label className="grid gap-1.5 text-xs text-[#a5a59c] sm:col-span-2">
          Transcript file (TXT, MD, PDF, DOCX; max 10 MB)
          <input
            name="file"
            type="file"
            accept=".txt,.md,.pdf,.docx,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="text-sm text-[#a5a59c] file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-xs file:text-white"
          />
        </label>
        <button type="submit" disabled={busy} className="sm:col-span-2 sm:justify-self-start">
          <span className={buttonClass}>
            {busy ? "Processing…" : "Save and analyze conversation"}
          </span>
        </button>
      </form>
      <div className="mt-7 space-y-3">
        {loading ? (
          <p
            role="status"
            className="rounded-lg border border-white/8 px-4 py-5 text-sm text-[#898a81]"
          >
            Loading conversation history…
          </p>
        ) : interactions.length === 0 ? (
          <p className="rounded-lg border border-white/8 px-4 py-5 text-sm text-[#898a81]">
            No conversations yet. Add notes or upload a transcript to start.
          </p>
        ) : (
          interactions.map((row) => (
            <article key={row.id} className="rounded-lg border border-white/8 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setExpanded(expanded === row.id ? null : row.id)}
                  className="text-left"
                >
                  <span className="block font-medium">{row.title}</span>
                  <span className="mt-1 block text-xs text-[#898a81]">
                    {new Date(row.occurred_at).toLocaleString()} · {row.source} ·{" "}
                    <span className="capitalize">{row.processing_status}</span>
                  </span>
                </button>
                {row.processing_status === "failed" && (
                  <button
                    type="button"
                    className={buttonClass}
                    disabled={busy}
                    onClick={() => process(row)}
                  >
                    Retry analysis
                  </button>
                )}
              </div>
              {expanded === row.id && (
                <div className="mt-4 border-t border-white/8 pt-4">
                  {row.processing_error && (
                    <p className="mb-3 text-sm text-red-200">{row.processing_error}</p>
                  )}
                  {row.summary && <p className="mb-4 text-sm text-[#c2c2b8]">{row.summary}</p>}
                  {row.processing_status === "completed" &&
                    (insights[row.id] ?? []).length === 0 && (
                      <p className="text-sm text-[#898a81]">No supported insights were found.</p>
                    )}
                  <div className="space-y-3">
                    {(insights[row.id] ?? []).map((insight) => (
                      <form
                        key={insight.id}
                        onSubmit={(event) => {
                          event.preventDefault();
                          void saveInsight(insight, event.currentTarget);
                        }}
                        className="rounded-lg border border-white/8 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wide text-[#d9bd7c]">
                            {insight.insight_type.replaceAll("_", " ")} · {insight.classification} ·{" "}
                            {Math.round(insight.confidence * 100)}%
                          </span>
                          <span className="text-xs capitalize text-[#898a81]">
                            {insight.review_status}
                          </span>
                        </div>
                        {insight.review_status === "pending" ? (
                          <>
                            <label className="mt-3 grid gap-1.5 text-xs text-[#a5a59c]">
                              Insight type
                              <select
                                name="type"
                                defaultValue={insight.insight_type}
                                className={inputClass}
                              >
                                {[
                                  "customer_requirement",
                                  "objection",
                                  "preference",
                                  "stakeholder",
                                  "budget",
                                  "timeline",
                                  "commitment",
                                  "competitor",
                                  "risk",
                                  "action_item",
                                  "unknown",
                                ].map((type) => (
                                  <option key={type} value={type}>
                                    {type.replaceAll("_", " ")}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <textarea
                              name="content"
                              defaultValue={insight.content}
                              rows={2}
                              className={`${inputClass} mt-3`}
                              aria-label="Edit insight content"
                            />
                            <textarea
                              name="evidence_excerpt"
                              defaultValue={insight.evidence_excerpt}
                              rows={2}
                              className={`${inputClass} mt-2 text-xs`}
                              aria-label="Edit evidence excerpt"
                            />
                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                              <label className="grid gap-1.5 text-xs text-[#a5a59c]">
                                Confidence (0–1)
                                <input
                                  name="confidence"
                                  type="number"
                                  min="0"
                                  max="1"
                                  step="0.01"
                                  required
                                  defaultValue={insight.confidence}
                                  className={inputClass}
                                />
                              </label>
                              <label className="grid gap-1.5 text-xs text-[#a5a59c]">
                                Classification
                                <select
                                  name="classification"
                                  defaultValue={insight.classification}
                                  className={inputClass}
                                >
                                  <option value="explicit">Explicit</option>
                                  <option value="inferred">Inferred</option>
                                </select>
                              </label>
                            </div>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button type="submit" disabled={busy} className={buttonClass}>
                                Save edit
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => review(insight.id, "approve")}
                                className={buttonClass}
                              >
                                Approve insight
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => review(insight.id, "reject")}
                                className="rounded-lg border border-white/12 px-3 py-2 text-xs text-[#c2c2b8]"
                              >
                                Reject
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <p className="mt-3 text-sm">{insight.content}</p>
                            <blockquote className="mt-2 border-l-2 border-[#c6a15b]/50 pl-3 text-xs text-[#898a81]">
                              “{insight.evidence_excerpt}”
                            </blockquote>
                          </>
                        )}
                      </form>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}

function message(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : error instanceof Error
      ? error.message
      : "Something went wrong.";
}

function localDateTime() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
