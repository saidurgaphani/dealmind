"use client";

import { useAuth, useOrganization } from "@clerk/nextjs";
import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { DealIntelligence } from "@/components/deal-intelligence";
import { DealOutcomes } from "@/components/deal-outcomes";
import { InteractionPanel } from "@/components/interactions/interaction-panel";
import { MemoryCenter } from "@/components/memory-center";
import { ApiError, apiFetch } from "@/lib/api-client";

type Customer = {
  id: string;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  created_at: string;
};
type Deal = {
  id: string;
  customer_id: string;
  name: string;
  stage: string;
  status: string;
  amount: number | string;
  currency: string;
  expected_close_date: string | null;
};
type Page<T> = { items: T[]; total: number; page: number; page_size: number };
type Metrics = {
  customer_count: number;
  active_deal_count: number;
  pipeline_amount: number | string;
  won_amount: number | string;
  won_deal_count: number;
  deals_by_stage: Record<string, number>;
  lost_deal_count: number;
  no_decision_deal_count: number;
  conversion_rate: number;
  average_deal_value: number | string;
  recent_interaction_count: number;
  follow_ups_due: number;
};
type Pipeline = {
  total_pipeline_value: number | string;
  active_deal_count: number;
  stages: { stage: string; deal_count: number; pipeline_value: number | string }[];
};
type Activity = {
  recent_interactions: {
    id: string;
    deal_id: string;
    deal_name: string;
    customer_name: string;
    title: string;
    occurred_at: string;
    summary: string | null;
  }[];
  recent_outcomes: {
    id: string;
    deal_id: string;
    deal_name: string;
    customer_name: string;
    outcome: string;
    summary: string;
    recorded_at: string;
  }[];
  follow_ups_due: {
    id: string;
    deal_id: string;
    deal_name: string;
    customer_name: string;
    title: string;
    due_at: string;
    status: string;
  }[];
};
type Kind = "customers" | "deals";

const stages = [
  "qualification",
  "discovery",
  "evaluation",
  "proposal",
  "negotiation",
  "closed_won",
  "closed_lost",
];
const inputClass =
  "w-full rounded-lg border border-white/10 bg-[#101210] px-3 py-2.5 text-sm text-white outline-none placeholder:text-[#66675f] focus:border-[#c6a15b]";
const buttonClass =
  "rounded-lg bg-[#c6a15b] px-4 py-2.5 text-sm font-semibold text-[#15130f] disabled:opacity-50";

export function DashboardHome() {
  const { getToken, isLoaded } = useAuth();
  const { organization } = useOrganization();
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [pipeline, setPipeline] = useState<Pipeline | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    if (!isLoaded || !organization) return;
    getToken()
      .then(async (token) => {
        const [metricRows, pipelineRows, activityRows] = await Promise.all([
          apiFetch<Metrics>("/dashboard/metrics", undefined, token),
          apiFetch<Pipeline>("/dashboard/pipeline", undefined, token),
          apiFetch<Activity>("/dashboard/activity", undefined, token),
        ]);
        setMetrics(metricRows);
        setPipeline(pipelineRows);
        setActivity(activityRows);
      })
      .catch((e: unknown) => setError(message(e)))
      .finally(() => setBusy(false));
  }, [getToken, isLoaded, organization]);
  return (
    <>
      <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#c6a15b]">
        Workspace overview
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">Good to see you.</h1>
      <p className="mt-2 text-sm text-[#898a81]">Your organization’s CRM at a glance.</p>
      {!organization ? (
        <Notice>Choose or create an organization from the switcher above to continue.</Notice>
      ) : error ? (
        <Notice error>{error}</Notice>
      ) : busy ? (
        <Notice>Loading live workspace metrics…</Notice>
      ) : metrics ? (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {[
              ["Customers", metrics.customer_count],
              ["Active deals", metrics.active_deal_count],
              ["Total pipeline", money(metrics.pipeline_amount)],
              ["Won value", money(metrics.won_amount)],
              ["Average closed deal", money(metrics.average_deal_value)],
              ["Won", metrics.won_deal_count],
              ["Lost", metrics.lost_deal_count],
              ["No decision", metrics.no_decision_deal_count],
              ["Conversion", `${Math.round(metrics.conversion_rate * 100)}%`],
              ["Interactions · 30 days", metrics.recent_interaction_count],
              ["Follow-ups due", metrics.follow_ups_due],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/8 bg-[#111311] p-5">
                <p className="text-xs text-[#898a81]">{label}</p>
                <p className="mt-3 text-2xl font-semibold">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-white/8 bg-[#111311] p-6">
              <h2 className="font-semibold">Active pipeline by stage</h2>
              <div className="mt-4 space-y-3">
                {(pipeline?.stages ?? []).map((row) => (
                  <div key={row.stage} className="flex justify-between text-sm">
                    <span className="capitalize text-[#a3a399]">
                      {row.stage.replaceAll("_", " ")}
                    </span>
                    <span>
                      {row.deal_count} · {money(row.pipeline_value)}
                    </span>
                  </div>
                ))}
                {!pipeline?.stages.length && (
                  <p className="text-sm text-[#77786f]">No active deals.</p>
                )}
                <p className="border-t border-white/8 pt-3 text-sm font-medium">
                  Total · {pipeline ? money(pipeline.total_pipeline_value) : "—"}
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#111311] p-6">
              <h2 className="font-semibold">Get started</h2>
              <p className="mt-2 text-sm text-[#898a81]">
                Add a customer or create a deal to start building your pipeline.
              </p>
              <div className="mt-5 flex gap-3">
                <Link className={buttonClass} href="/dashboard/customers">
                  View customers
                </Link>
                <Link
                  className="rounded-lg border border-white/12 px-4 py-2.5 text-sm"
                  href="/dashboard/deals"
                >
                  View deals
                </Link>
              </div>
            </div>
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <ActivityCard
              title="Recent conversations"
              empty="No recent interactions."
              items={
                activity?.recent_interactions.map((item) => ({
                  id: item.id,
                  href: `/dashboard/deals/${item.deal_id}`,
                  title: item.title,
                  detail: `${item.customer_name} · ${new Date(item.occurred_at).toLocaleDateString()}`,
                })) ?? []
              }
            />
            <ActivityCard
              title="Recent outcomes"
              empty="No deals closed yet."
              items={
                activity?.recent_outcomes.map((item) => ({
                  id: item.id,
                  href: `/dashboard/deals/${item.deal_id}`,
                  title: `${item.customer_name} · ${item.outcome.replaceAll("_", " ")}`,
                  detail: new Date(item.recorded_at).toLocaleDateString(),
                })) ?? []
              }
            />
            <ActivityCard
              title="Follow-ups due"
              empty="Nothing due right now."
              items={
                activity?.follow_ups_due.map((item) => ({
                  id: item.id,
                  href: `/dashboard/deals/${item.deal_id}`,
                  title: item.title,
                  detail: `${item.customer_name} · due ${new Date(item.due_at).toLocaleString()}`,
                })) ?? []
              }
            />
          </div>
        </>
      ) : null}
    </>
  );
}

export function CrmWorkspace({ kind, recordId }: { kind: Kind; recordId?: string }) {
  const { getToken, isLoaded } = useAuth();
  const { organization } = useOrganization();
  const [rows, setRows] = useState<(Customer | Deal)[]>([]);
  const [record, setRecord] = useState<Customer | Deal | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sort, setSort] = useState(kind === "customers" ? "name" : "created_at");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const title = kind === "customers" ? "Customers" : "Deals";

  const load = useCallback(async () => {
    if (!isLoaded || !organization) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (recordId) {
        setRecord(await apiFetch<Customer | Deal>(`/${kind}/${recordId}`, undefined, token));
      } else {
        const params = new URLSearchParams({
          search,
          page: String(page),
          page_size: "20",
          sort,
          order: sort === "name" || sort === "industry" ? "asc" : "desc",
        });
        if (kind === "deals" && filter) params.set("stage", filter);
        if (kind === "deals" && statusFilter) params.set("status", statusFilter);
        const result = await apiFetch<Page<Customer | Deal>>(
          `/${kind}?${params}`,
          undefined,
          token,
        );
        setRows(result.items);
        setTotal(result.total);
      }
      if (kind === "deals") {
        const result = await apiFetch<Page<Customer>>(
          "/customers?page=1&page_size=100&sort=name&order=asc",
          undefined,
          token,
        );
        setCustomers(result.items);
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }, [filter, getToken, isLoaded, kind, organization, page, recordId, search, sort, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (kind === "deals") {
      data.amount = String(data.amount || "0");
      data.currency = String(data.currency || "USD").toUpperCase();
      data.expected_close_date = String(data.expected_close_date || "") || "";
    }
    try {
      const token = await getToken();
      const body = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== ""));
      const result = await apiFetch<Customer | Deal>(
        recordId ? `/${kind}/${recordId}` : `/${kind}`,
        {
          method: recordId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
        token,
      );
      setSuccess(
        recordId ? "Changes saved." : `${kind === "customers" ? "Customer" : "Deal"} created.`,
      );
      if (recordId) setRecord(result);
      else {
        event.currentTarget.reset();
        setFormOpen(false);
        await load();
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!recordId || !window.confirm(`Delete this ${kind === "customers" ? "customer" : "deal"}?`))
      return;
    setSaving(true);
    setError("");
    try {
      await apiFetch<void>(`/${kind}/${recordId}`, { method: "DELETE" }, await getToken());
      window.location.assign(`/dashboard/${kind}`);
    } catch (e) {
      setError(message(e));
      setSaving(false);
    }
  }

  const customerRecord = kind === "customers" ? (record as Customer | null) : null;
  const dealRecord = kind === "deals" ? (record as Deal | null) : null;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/dashboard" className="text-xs text-[#8d8e85] hover:text-white">
            ← Workspace
          </Link>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            {recordId ? (record?.name ?? title) : title}
          </h1>
          <p className="mt-2 text-sm text-[#898a81]">
            {recordId
              ? "Manage record details and keep your CRM current."
              : kind === "customers"
                ? "Keep customer context and company details in one place."
                : "Track deal value, stage, owner, and expected close."}
          </p>
        </div>
        {!recordId && (
          <button type="button" className={buttonClass} onClick={() => setFormOpen(!formOpen)}>
            + New {kind === "customers" ? "customer" : "deal"}
          </button>
        )}
      </div>
      {!organization ? (
        <Notice>Choose or create an organization from the switcher above to continue.</Notice>
      ) : null}
      {error && <Notice error>{error}</Notice>}
      {success && <Notice>{success}</Notice>}
      {formOpen && !recordId && (
        <form
          onSubmit={submit}
          className="mt-6 grid gap-3 rounded-xl border border-white/8 bg-[#111311] p-5 sm:grid-cols-2"
        >
          <h2 className="sm:col-span-2 font-semibold">
            New {kind === "customers" ? "customer" : "deal"}
          </h2>
          {kind === "customers" ? (
            <>
              <Field label="Company name" name="name" required />
              <Field label="Website" name="website" type="url" placeholder="https://example.com" />
              <Field label="Industry" name="industry" />
              <Field label="Notes" name="notes" />
            </>
          ) : (
            <>
              <Field label="Deal name" name="name" required />
              <label className="grid gap-1.5 text-xs text-[#a5a59c]">
                Customer
                <select name="customer_id" required className={inputClass}>
                  <option value="">Select a customer</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-xs text-[#a5a59c]">
                Stage
                <select name="stage" className={inputClass}>
                  {stages.map((stage) => (
                    <option key={stage} value={stage}>
                      {stage.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
              <Field label="Amount" name="amount" type="number" min="0" step="0.01" />
              <Field label="Currency" name="currency" defaultValue="USD" />
              <Field label="Expected close" name="expected_close_date" type="date" />
            </>
          )}
          <button
            type="submit"
            disabled={saving || (kind === "deals" && customers.length === 0)}
            className={`${buttonClass} sm:col-span-2`}
          >
            {saving ? "Saving…" : `Create ${kind === "customers" ? "customer" : "deal"}`}
          </button>
          {kind === "deals" && customers.length === 0 && (
            <p className="text-xs text-[#c6a15b] sm:col-span-2">
              Create a customer before adding a deal.
            </p>
          )}
        </form>
      )}
      {recordId && record && (
        <form
          onSubmit={submit}
          className="mt-7 grid gap-3 rounded-xl border border-white/8 bg-[#111311] p-5 sm:grid-cols-2"
        >
          {kind === "customers" ? (
            <>
              <Field
                label="Company name"
                name="name"
                defaultValue={customerRecord?.name}
                required
              />
              <Field
                label="Website"
                name="website"
                type="url"
                defaultValue={customerRecord?.website ?? ""}
              />
              <Field
                label="Industry"
                name="industry"
                defaultValue={customerRecord?.industry ?? ""}
              />
              <Field label="Notes" name="notes" defaultValue={customerRecord?.notes ?? ""} />
            </>
          ) : (
            <>
              <Field label="Deal name" name="name" defaultValue={dealRecord?.name} required />
              <label className="grid gap-1.5 text-xs text-[#a5a59c]">
                Customer
                <select
                  name="customer_id"
                  defaultValue={dealRecord?.customer_id}
                  className={inputClass}
                >
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-xs text-[#a5a59c]">
                Stage
                <select name="stage" defaultValue={dealRecord?.stage} className={inputClass}>
                  {stages.map((stage) => (
                    <option key={stage}>{stage}</option>
                  ))}
                </select>
              </label>
              <div className="grid content-center gap-1.5 text-xs text-[#a5a59c]">
                Deal status
                <p className="rounded-lg border border-white/10 bg-[#101210] px-3 py-2.5 text-sm capitalize text-white">
                  {dealRecord?.status.replaceAll("_", " ")}
                </p>
              </div>
              <Field
                label="Amount"
                name="amount"
                type="number"
                min="0"
                step="0.01"
                defaultValue={String(dealRecord?.amount)}
              />
              <Field label="Currency" name="currency" defaultValue={dealRecord?.currency} />
              <Field
                label="Expected close"
                name="expected_close_date"
                type="date"
                defaultValue={dealRecord?.expected_close_date ?? ""}
              />
            </>
          )}
          <div className="flex gap-3 sm:col-span-2">
            <button type="submit" disabled={saving} className={buttonClass}>
              {saving ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={remove}
              className="rounded-lg border border-red-900/60 px-4 py-2.5 text-sm text-red-300"
            >
              Delete
            </button>
          </div>
        </form>
      )}
      {recordId && kind === "deals" && record && (
        <>
          <Link
            href={`/dashboard/deals/${recordId}/meeting-prep`}
            className="mt-6 inline-flex rounded-lg border border-[#c6a15b]/50 px-3 py-2 text-sm text-[#d9bd7c] hover:bg-white/[.025]"
          >
            Prepare for a meeting →
          </Link>
          <InteractionPanel dealId={recordId} />
          <DealOutcomes dealId={recordId} dealStatus={(record as Deal).status} />
          <MemoryCenter dealId={recordId} currentDeal={record as Deal} />
          <DealIntelligence dealId={recordId} />
        </>
      )}
      {!recordId && (
        <div className="mt-7 flex flex-wrap gap-3">
          <input
            className={`${inputClass} max-w-sm`}
            aria-label={`Search ${kind}`}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={`Search ${kind}…`}
          />
          {kind === "deals" && (
            <select
              className="rounded-lg border border-white/10 bg-[#101210] px-3 py-2 text-sm"
              aria-label="Filter stage"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All stages</option>
              {stages.map((stage) => (
                <option key={stage} value={stage}>
                  {stage.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          )}
          {kind === "deals" && (
            <select
              className="rounded-lg border border-white/10 bg-[#101210] px-3 py-2 text-sm"
              aria-label="Filter deal status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="won">Won</option>
              <option value="lost">Lost</option>
              <option value="no_decision">No decision</option>
            </select>
          )}
          <select
            className="rounded-lg border border-white/10 bg-[#101210] px-3 py-2 text-sm"
            aria-label={`Sort ${kind}`}
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            {kind === "customers" ? (
              <>
                <option value="name">Name</option>
                <option value="industry">Industry</option>
                <option value="created_at">Recently added</option>
              </>
            ) : (
              <>
                <option value="created_at">Recently added</option>
                <option value="name">Name</option>
                <option value="amount">Amount</option>
                <option value="expected_close_date">Expected close</option>
              </>
            )}
          </select>
        </div>
      )}
      {loading ? (
        <Notice>Loading {title.toLowerCase()}…</Notice>
      ) : !recordId && rows.length === 0 ? (
        <Notice>
          No {kind} found.{" "}
          {search
            ? "Try a different search."
            : `Create your first ${kind === "customers" ? "customer" : "deal"} to get started.`}
        </Notice>
      ) : null}
      {!recordId && rows.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-xl border border-white/8 bg-[#111311]">
          {kind === "customers"
            ? (rows as Customer[]).map((item) => (
                <Link
                  key={item.id}
                  href={`/dashboard/customers/${item.id}`}
                  className="flex items-center justify-between gap-4 border-b border-white/6 p-4 last:border-0 hover:bg-white/[.025]"
                >
                  <div>
                    <p className="text-sm font-medium">{item.name}</p>
                    <p className="mt-1 text-xs text-[#85867e]">
                      {item.industry || item.website || "Customer"}
                    </p>
                  </div>
                  <span className="text-xs text-[#c6a15b]">Open →</span>
                </Link>
              ))
            : (rows as Deal[]).map((item) => (
                <Link
                  key={item.id}
                  href={`/dashboard/deals/${item.id}`}
                  className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-white/6 p-4 last:border-0 hover:bg-white/[.025] sm:grid-cols-[1fr_150px_120px_auto]"
                >
                  <div>
                    <p className="text-sm font-medium">{item.name}</p>
                    <p className="mt-1 text-xs capitalize text-[#85867e]">
                      {item.stage.replaceAll("_", " ")}
                    </p>
                  </div>
                  <span className="hidden text-xs capitalize text-[#a3a399] sm:block">
                    {item.status}
                  </span>
                  <span className="text-sm text-[#d9bd7c]">
                    {money(item.amount, item.currency)}
                  </span>
                  <span className="text-xs text-[#c6a15b]">Open →</span>
                </Link>
              ))}
        </div>
      )}
      {!recordId && total > 20 && (
        <div className="mt-4 flex items-center justify-between text-sm text-[#898a81]">
          <span>
            Page {page} of {Math.ceil(total / 20)} · {total} records
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-lg border border-white/10 px-3 py-2 disabled:opacity-40"
              disabled={page <= 1 || loading}
              onClick={() => setPage((value) => value - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="rounded-lg border border-white/10 px-3 py-2 disabled:opacity-40"
              disabled={page >= Math.ceil(total / 20) || loading}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
      {recordId && loading && <Notice>Loading record…</Notice>}
    </>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  placeholder,
  defaultValue,
  min,
  step,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  defaultValue?: string;
  min?: string;
  step?: string;
}) {
  return (
    <label className="grid gap-1.5 text-xs text-[#a5a59c]">
      {label}
      <input
        className={inputClass}
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        defaultValue={defaultValue}
        min={min}
        step={step}
      />
    </label>
  );
}

function ActivityCard({
  title,
  empty,
  items,
}: {
  title: string;
  empty: string;
  items: { id: string; href: string; title: string; detail: string }[];
}) {
  return (
    <div className="rounded-xl border border-white/8 bg-[#111311] p-5">
      <h2 className="font-semibold">{title}</h2>
      {!items.length ? (
        <p className="mt-4 text-sm text-[#77786f]">{empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-white/6">
          {items.map((item) => (
            <li key={item.id} className="py-3 first:pt-0 last:pb-0">
              <Link href={item.href} className="text-sm text-[#deded7] hover:text-[#d9bd7c]">
                {item.title}
              </Link>
              <p className="mt-1 text-xs text-[#898a81]">{item.detail}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
function Notice({ children, error = false }: { children: React.ReactNode; error?: boolean }) {
  return (
    <div
      role={error ? "alert" : "status"}
      className={`mt-6 rounded-xl border px-4 py-3 text-sm ${error ? "border-red-900/60 bg-red-950/25 text-red-200" : "border-white/8 bg-[#111311] text-[#a3a399]"}`}
    >
      {children}
    </div>
  );
}
function money(value: number | string, currency = "USD") {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number(value));
}
function message(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : error instanceof Error
      ? error.message
      : "Something went wrong.";
}
