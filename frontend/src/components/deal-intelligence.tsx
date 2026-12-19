"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";

type Evidence = { source_type: string; source_id: string; excerpt: string };
type Item = { text: string; classification: string; evidence: Evidence[]; uncertainty: string };
type Briefing = {
  customer_name: string;
  memory_available: boolean;
  mode: "memory" | "latest_interaction_only";
  memory_disclosure: string;
  briefing: Record<string, Item[]>;
  model: string;
};
type Recommendation = {
  id: string;
  objection: string;
  response: string;
  rationale: string;
  evidence: Evidence[];
  uncertainties: string[];
};
type Draft = { id: string; content: string; evidence: Evidence[] };

const panel = "mt-5 rounded-xl border border-white/8 bg-[#111311] p-5";
const field =
  "w-full rounded-lg border border-white/10 bg-[#101210] px-3 py-2.5 text-sm text-white outline-none focus:border-[#c6a15b]";

export function DealIntelligence({ dealId }: { dealId: string }) {
  const { getToken } = useAuth();
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [baseline, setBaseline] = useState<Briefing | null>(null);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [objection, setObjection] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadRecommendations = useCallback(async () => {
    setRecommendations(
      await apiFetch<Recommendation[]>(
        `/deals/${dealId}/recommendations`,
        undefined,
        await getToken(),
      ),
    );
  }, [dealId, getToken]);

  useEffect(() => {
    void loadRecommendations().catch((e: unknown) =>
      setError(e instanceof Error ? e.message : "Could not load recommendations"),
    );
  }, [loadRecommendations]);

  async function action<T>(name: string, work: () => Promise<T>, done: (value: T) => void) {
    setBusy(name);
    setError("");
    setNotice("");
    try {
      done(await work());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy("");
    }
  }

  async function generateBriefing(mode: Briefing["mode"]) {
    await action(
      mode,
      async () =>
        apiFetch<Briefing>(
          `/deals/${dealId}/briefing`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode }),
          },
          await getToken(),
        ),
      (result) => (mode === "memory" ? setBriefing(result) : setBaseline(result)),
    );
  }

  async function recommend(event: React.FormEvent) {
    event.preventDefault();
    if (!objection.trim()) return;
    await action(
      "recommendation",
      async () =>
        apiFetch<Recommendation>(
          `/deals/${dealId}/recommendations`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ objection }),
          },
          await getToken(),
        ),
      async (result) => {
        setRecommendations([result, ...recommendations]);
        setObjection("");
      },
    );
  }

  async function generateDraft(regenerate = false) {
    await action(
      "draft",
      async () =>
        apiFetch<Draft>(
          `/deals/${dealId}/follow-up-draft`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ draft_id: draft?.id ?? null, regenerate }),
          },
          await getToken(),
        ),
      setDraft,
    );
  }

  async function saveDraft() {
    if (!draft) return;
    await action(
      "save",
      async () =>
        apiFetch<Draft>(
          `/deals/${dealId}/follow-up-draft`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ draft_id: draft.id, content: draft.content }),
          },
          await getToken(),
        ),
      (saved) => {
        setDraft(saved);
        setNotice("Draft saved.");
      },
    );
  }

  return (
    <section aria-labelledby="intelligence-title" className="mt-8 border-t border-white/8 pt-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#c6a15b]">
            Deal intelligence
          </p>
          <h2 id="intelligence-title" className="mt-2 text-2xl font-semibold">
            Prepare with customer context
          </h2>
          <p className="mt-2 text-sm text-[#898a81]">
            Briefings and suggestions use this deal’s CRM, conversations, approved insights, and
            available memory.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!!busy}
            className="rounded-lg bg-[#c6a15b] px-4 py-2.5 text-sm font-semibold text-[#15130f] disabled:opacity-50"
            onClick={() => void generateBriefing("memory")}
          >
            {busy === "memory" ? "Preparing…" : "Brief with memory"}
          </button>
          <button
            type="button"
            disabled={!!busy}
            className="rounded-lg border border-white/12 px-4 py-2.5 text-sm disabled:opacity-50"
            onClick={() => void generateBriefing("latest_interaction_only")}
          >
            {busy === "latest_interaction_only" ? "Preparing baseline…" : "Latest-only baseline"}
          </button>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-red-900/60 bg-red-950/20 p-3 text-sm text-red-200"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 text-sm text-[#d9bd7c]">
          {notice}
        </p>
      )}
      {briefing && <BriefingCard briefing={briefing} title="Memory-informed briefing" />}
      {baseline && <BriefingCard briefing={baseline} title="Latest-interaction baseline" />}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className={panel}>
          <h3 className="font-semibold">Objection handling</h3>
          <p className="mt-1 text-xs text-[#898a81]">
            Suggestions are grounded in prior history and clearly labeled.
          </p>
          <form onSubmit={recommend} className="mt-4 space-y-3">
            <textarea
              className={field}
              rows={3}
              maxLength={3000}
              required
              placeholder="What objection did the customer raise?"
              value={objection}
              onChange={(e) => setObjection(e.target.value)}
            />
            <button
              type="submit"
              className="rounded-lg border border-[#c6a15b]/60 px-3 py-2 text-sm text-[#d9bd7c] disabled:opacity-50"
              disabled={!!busy || !objection.trim()}
            >
              {busy === "recommendation" ? "Thinking…" : "Suggest a response"}
            </button>
          </form>
          <div className="mt-5 space-y-3">
            {recommendations.map((item) => (
              <article key={item.id} className="rounded-lg border border-white/7 p-4">
                <p className="text-xs text-[#898a81]">Objection</p>
                <p className="mt-1 text-sm">{item.objection}</p>
                <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#c6a15b]">
                  Suggested response
                </p>
                <p className="mt-1 text-sm">{item.response}</p>
                <p className="mt-3 text-xs text-[#b7b7ae]">Why: {item.rationale}</p>
                {item.evidence.map((ref) => (
                  <blockquote
                    key={`${ref.source_id}-${ref.excerpt}`}
                    className="mt-2 border-l border-[#c6a15b]/60 pl-2 text-xs text-[#92938a]"
                  >
                    “{ref.excerpt}” · {ref.source_type} · {ref.source_id}
                  </blockquote>
                ))}
                {!!item.uncertainties.length && (
                  <p className="mt-3 text-xs text-[#92938a]">
                    Uncertain: {item.uncertainties.join("; ")}
                  </p>
                )}
              </article>
            ))}
          </div>
        </div>
        <div className={panel}>
          <h3 className="font-semibold">Follow-up draft</h3>
          <p className="mt-1 text-xs text-[#898a81]">
            A saved draft only. DealMind never sends email.
          </p>
          {draft ? (
            <>
              <textarea
                aria-label="Edit follow-up draft"
                className={`${field} mt-4`}
                rows={11}
                maxLength={12000}
                value={draft.content}
                onChange={(e) => setDraft({ ...draft, content: e.target.value })}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void saveDraft()}
                  className="rounded-lg bg-[#c6a15b] px-3 py-2 text-sm font-semibold text-[#15130f]"
                >
                  {busy === "save" ? "Saving…" : "Save edits"}
                </button>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void generateDraft(true)}
                  className="rounded-lg border border-white/12 px-3 py-2 text-sm"
                >
                  Regenerate
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(draft.content)
                      .then(() => setNotice("Draft copied."))
                  }
                  className="rounded-lg border border-white/12 px-3 py-2 text-sm"
                >
                  Copy
                </button>
              </div>
              {draft.evidence.map((ref) => (
                <blockquote
                  key={`${ref.source_id}-${ref.excerpt}`}
                  className="mt-2 border-l border-[#c6a15b]/60 pl-2 text-xs text-[#92938a]"
                >
                  “{ref.excerpt}” · {ref.source_type} · {ref.source_id}
                </blockquote>
              ))}
            </>
          ) : (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => void generateDraft()}
              className="mt-4 rounded-lg border border-[#c6a15b]/60 px-3 py-2 text-sm text-[#d9bd7c]"
            >
              {busy === "draft" ? "Drafting…" : "Generate follow-up"}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function BriefingCard({ briefing, title }: { briefing: Briefing; title: string }) {
  return (
    <div className={panel}>
      <h3 className="text-lg font-semibold">
        {briefing.customer_name} · {title}
      </h3>
      <p className="mt-2 text-xs text-[#898a81]">{briefing.memory_disclosure}</p>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {Object.entries(briefing.briefing).map(([key, items]) => (
          <div key={key} className="rounded-lg border border-white/7 p-4">
            <h4 className="text-sm font-semibold capitalize">{key.replaceAll("_", " ")}</h4>
            {items.length ? (
              <ul className="mt-3 space-y-3">
                {items.map((item) => (
                  <li key={`${key}-${item.text}`} className="text-sm text-[#deded7]">
                    <p>{item.text}</p>
                    <p className="mt-1 text-[11px] uppercase tracking-wide text-[#c6a15b]">
                      {item.classification.replaceAll("_", " ")}
                    </p>
                    {item.evidence.map((ref) => (
                      <blockquote
                        key={`${ref.source_id}-${ref.excerpt}`}
                        className="mt-2 border-l border-[#c6a15b]/60 pl-2 text-xs text-[#92938a]"
                      >
                        “{ref.excerpt}”{" "}
                        <span className="text-[#6f7069]">
                          · {ref.source_type} · {ref.source_id}
                        </span>
                      </blockquote>
                    ))}
                    {item.uncertainty && (
                      <p className="mt-1 text-xs text-[#92938a]">Uncertain: {item.uncertainty}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-[#77786f]">No supported information found.</p>
            )}
          </div>
        ))}
      </div>
      <p className="mt-4 text-right text-[11px] text-[#66675f]">Generated with {briefing.model}</p>
    </div>
  );
}
