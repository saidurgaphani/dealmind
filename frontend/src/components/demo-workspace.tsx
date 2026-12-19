"use client";

import Link from "next/link";
import { type FormEvent, type ReactNode, useEffect, useMemo, useState } from "react";
import { DEMO_PROFILE_KEY } from "@/components/demo-auth-form";

type DemoTab =
  "overview" | "customers" | "deals" | "conversations" | "memory" | "intelligence" | "outcomes";
type Customer = { id: string; name: string; website: string; industry: string };
type Deal = {
  id: string;
  customerId: string;
  name: string;
  stage: string;
  status: "open" | "won" | "lost" | "no_decision";
  amount: number;
  currency: string;
  closeDate: string;
};
type Interaction = { id: string; dealId: string; title: string; text: string; occurredAt: string };
type Insight = {
  id: string;
  dealId: string;
  interactionId: string;
  type: string;
  content: string;
  evidence: string;
  status: "pending" | "approved" | "rejected";
};
type Memory = {
  id: string;
  dealId: string;
  interactionId: string;
  type: string;
  content: string;
  createdAt: string;
};
type Outcome = {
  id: string;
  dealId: string;
  result: string;
  reason: string;
  retained: boolean;
  recordedAt: string;
};
type DemoData = {
  customers: Customer[];
  deals: Deal[];
  interactions: Interaction[];
  insights: Insight[];
  memories: Memory[];
  outcomes: Outcome[];
  drafts: Record<string, string>;
};

const DATA_KEY = "dealmind_demo_workspace_v1";
const ACME_DEAL = "demo-deal-acme-enterprise";
const ACME_CUSTOMER = "demo-customer-acme";
const tabs: { id: DemoTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "customers", label: "Customers" },
  { id: "deals", label: "Deals" },
  { id: "conversations", label: "Conversations" },
  { id: "memory", label: "Memory" },
  { id: "intelligence", label: "Intelligence" },
  { id: "outcomes", label: "Outcomes" },
];
const panel = "rounded-2xl border border-white/8 bg-[#111311] p-5 sm:p-6";
const input =
  "mt-2 w-full rounded-lg border border-white/10 bg-[#0c0e0c] px-3 py-2.5 text-sm text-white outline-none placeholder:text-[#66675f] focus:border-[#c6a15b]";
const primary =
  "inline-flex items-center justify-center rounded-lg bg-[#c6a15b] px-4 py-2.5 text-sm font-semibold text-[#15130f] hover:bg-[#d5b66f] disabled:cursor-not-allowed disabled:opacity-50";
const secondary =
  "inline-flex items-center justify-center rounded-lg border border-white/12 px-4 py-2.5 text-sm text-[#e7e6df] hover:border-white/25";

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function seedDemo(): DemoData {
  const first =
    "The initial price is above our expectations. We need to understand the value before moving forward.";
  const second =
    "Our CFO must approve the budget before we can sign. We will review the proposal at the next finance meeting.";
  const third =
    "Implementation support would make the price acceptable. The team will decide based on rollout time and support coverage.";
  const interactions: Interaction[] = [
    {
      id: "demo-interaction-pricing",
      dealId: ACME_DEAL,
      title: "Pricing discovery",
      text: first,
      occurredAt: "2026-11-20",
    },
    {
      id: "demo-interaction-budget",
      dealId: ACME_DEAL,
      title: "Budget approval",
      text: second,
      occurredAt: "2026-12-02",
    },
    {
      id: "demo-interaction-support",
      dealId: ACME_DEAL,
      title: "Implementation planning",
      text: third,
      occurredAt: "2026-12-12",
    },
  ];
  const insightRows: Insight[] = [
    {
      id: "demo-insight-pricing",
      dealId: ACME_DEAL,
      interactionId: interactions[0].id,
      type: "Objection",
      content: "The initial price is above the customer's expectations.",
      evidence: first,
      status: "approved",
    },
    {
      id: "demo-insight-budget",
      dealId: ACME_DEAL,
      interactionId: interactions[1].id,
      type: "Budget requirement",
      content: "CFO approval is required before signing.",
      evidence: second,
      status: "approved",
    },
    {
      id: "demo-insight-support",
      dealId: ACME_DEAL,
      interactionId: interactions[2].id,
      type: "Preference",
      content: "Implementation support would make the price acceptable.",
      evidence: third,
      status: "approved",
    },
    {
      id: "demo-insight-criteria",
      dealId: ACME_DEAL,
      interactionId: interactions[2].id,
      type: "Decision criteria",
      content: "The team will decide based on rollout time and support coverage.",
      evidence: third,
      status: "approved",
    },
  ];
  return {
    customers: [
      {
        id: ACME_CUSTOMER,
        name: "Acme Technologies",
        website: "acme.example",
        industry: "Enterprise software",
      },
      {
        id: "demo-customer-northstar",
        name: "Northstar Logistics",
        website: "northstar.example",
        industry: "Logistics",
      },
    ],
    deals: [
      {
        id: ACME_DEAL,
        customerId: ACME_CUSTOMER,
        name: "Enterprise Platform",
        stage: "negotiation",
        status: "open",
        amount: 120000,
        currency: "USD",
        closeDate: "2027-02-15",
      },
      {
        id: "demo-deal-northstar",
        customerId: "demo-customer-northstar",
        name: "Operations rollout",
        stage: "closed_won",
        status: "won",
        amount: 64000,
        currency: "USD",
        closeDate: "2026-10-30",
      },
    ],
    interactions,
    insights: insightRows,
    memories: insightRows
      .map((insight, index) => ({
        id: `demo-memory-${index + 1}`,
        dealId: insight.dealId,
        interactionId: insight.interactionId,
        type: insight.type,
        content: insight.content,
        createdAt:
          interactions.find((row) => row.id === insight.interactionId)?.occurredAt ?? "2026-12-12",
      }))
      .concat({
        id: "demo-memory-northstar-outcome",
        dealId: "demo-deal-northstar",
        interactionId: "outcome-record",
        type: "Deal outcome",
        content:
          "Northstar Logistics won after the rollout plan aligned with its operations timeline.",
        createdAt: "2026-10-30",
      }),
    outcomes: [
      {
        id: "demo-outcome-northstar",
        dealId: "demo-deal-northstar",
        result: "won",
        reason: "The rollout plan aligned with their operations timeline.",
        retained: true,
        recordedAt: "2026-10-30",
      },
    ],
    drafts: {},
  };
}

function customerName(data: DemoData, id: string) {
  return data.customers.find((customer) => customer.id === id)?.name ?? "Unknown customer";
}

function dealName(data: DemoData, id: string) {
  const deal = data.deals.find((row) => row.id === id);
  return deal ? `${customerName(data, deal.customerId)} · ${deal.name}` : "Unknown deal";
}

function currency(amount: number, code: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: code,
    maximumFractionDigits: 0,
  }).format(amount);
}

function makeDemoInsights(text: string, interaction: Interaction): Insight[] {
  const lower = text.toLowerCase();
  const possibilities = [
    {
      match: /price|pricing|cost|expensive|budget/.test(lower),
      type: "Objection",
      content: "Customer raised a pricing or budget concern.",
    },
    {
      match: /cfo|finance|approve|approval/.test(lower),
      type: "Budget requirement",
      content: "A finance stakeholder or approval is part of the decision.",
    },
    {
      match: /support|implementation|onboarding/.test(lower),
      type: "Preference",
      content: "Customer mentioned implementation or support preferences.",
    },
    {
      match: /timeline|rollout|launch|date|week|month/.test(lower),
      type: "Timeline",
      content: "Customer mentioned a rollout or decision timeline.",
    },
    {
      match: /competitor|alternative|vendor/.test(lower),
      type: "Competitor",
      content: "Customer mentioned an alternative provider.",
    },
    {
      match: /follow up|send|share|will provide|we will/.test(lower),
      type: "Commitment",
      content: "A possible customer or seller commitment was mentioned.",
    },
  ];
  return possibilities
    .filter((row) => row.match)
    .map((row) => ({
      id: newId(),
      dealId: interaction.dealId,
      interactionId: interaction.id,
      type: row.type,
      content: row.content,
      evidence: text.trim(),
      status: "pending" as const,
    }));
}

export function DemoWorkspace() {
  const [data, setData] = useState<DemoData | null>(null);
  const [tab, setTab] = useState<DemoTab>("overview");
  const [notice, setNotice] = useState(
    "This is a browser-only demo. Provider actions below are labeled simulations.",
  );
  const [profile, setProfile] = useState({ name: "Demo Rep", email: "demo@dealmind.example" });
  const [selectedDeal, setSelectedDeal] = useState(ACME_DEAL);
  const [query, setQuery] = useState("");
  const [briefingMode, setBriefingMode] = useState<"memory" | "latest">("memory");
  const [briefingCreated, setBriefingCreated] = useState(false);
  const [objection, setObjection] = useState("The price is higher than we expected.");
  const [recommendation, setRecommendation] = useState("");
  const [addCustomerOpen, setAddCustomerOpen] = useState(false);
  const [addDealOpen, setAddDealOpen] = useState(false);
  const [addInteractionOpen, setAddInteractionOpen] = useState(false);
  const [outcomeOpen, setOutcomeOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadText, setUploadText] = useState("");
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerIndustry, setNewCustomerIndustry] = useState("");
  const [newDealName, setNewDealName] = useState("");
  const [newDealCustomer, setNewDealCustomer] = useState(ACME_CUSTOMER);
  const [newDealAmount, setNewDealAmount] = useState("50000");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DATA_KEY);
      setData(saved ? (JSON.parse(saved) as DemoData) : seedDemo());
      const savedProfile = localStorage.getItem(DEMO_PROFILE_KEY);
      if (savedProfile) {
        const parsed = JSON.parse(savedProfile) as { name?: string; email?: string };
        setProfile({
          name: parsed.name || "Demo Rep",
          email: parsed.email || "demo@dealmind.example",
        });
      }
    } catch {
      setData(seedDemo());
      setNotice("Saved demo data could not be read, so a fresh sample workspace was loaded.");
    }
  }, []);

  useEffect(() => {
    if (data) localStorage.setItem(DATA_KEY, JSON.stringify(data));
  }, [data]);

  const activeDeal = data?.deals.find((deal) => deal.id === selectedDeal) ?? data?.deals[0];
  const customerCount = data?.customers.length ?? 0;
  const openDeals = data?.deals.filter((deal) => deal.status === "open") ?? [];
  const pipeline = openDeals.reduce((sum, deal) => sum + deal.amount, 0);
  const selectedMemories = useMemo(
    () => data?.memories.filter((memory) => memory.dealId === selectedDeal) ?? [],
    [data, selectedDeal],
  );
  const recalledMemories = selectedMemories.filter(
    (memory) =>
      !query.trim() ||
      `${memory.type} ${memory.content}`.toLowerCase().includes(query.toLowerCase()),
  );

  function update(change: (current: DemoData) => DemoData) {
    setData((current) => (current ? change(current) : current));
  }

  function resetDemo() {
    setData(seedDemo());
    setSelectedDeal(ACME_DEAL);
    setTab("overview");
    setBriefingCreated(false);
    setRecommendation("");
    setNotice("Demo workspace reset to the Acme Technologies sample.");
  }

  function addCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newCustomerName.trim();
    if (!name) return;
    const customer = {
      id: newId(),
      name,
      website: "",
      industry: newCustomerIndustry.trim() || "Unspecified",
    };
    update((current) => ({ ...current, customers: [...current.customers, customer] }));
    setNewCustomerName("");
    setNewCustomerIndustry("");
    setAddCustomerOpen(false);
    setNotice(`${name} was added to this demo workspace.`);
  }

  function addDeal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newDealName.trim();
    if (!name || !newDealCustomer) return;
    const deal: Deal = {
      id: newId(),
      customerId: newDealCustomer,
      name,
      stage: "qualification",
      status: "open",
      amount: Math.max(0, Number(newDealAmount) || 0),
      currency: "USD",
      closeDate: "2027-03-31",
    };
    update((current) => ({ ...current, deals: [...current.deals, deal] }));
    setSelectedDeal(deal.id);
    setNewDealName("");
    setAddDealOpen(false);
    setNotice(`${name} was added. Its demo memory starts empty and separate from other deals.`);
  }

  function deleteCustomer(id: string) {
    if (!data) return;
    const linked = new Set(
      data.deals.filter((deal) => deal.customerId === id).map((deal) => deal.id),
    );
    update((current) => ({
      ...current,
      customers: current.customers.filter((customer) => customer.id !== id),
      deals: current.deals.filter((deal) => !linked.has(deal.id)),
      interactions: current.interactions.filter((row) => !linked.has(row.dealId)),
      insights: current.insights.filter((row) => !linked.has(row.dealId)),
      memories: current.memories.filter((row) => !linked.has(row.dealId)),
      outcomes: current.outcomes.filter((row) => !linked.has(row.dealId)),
    }));
    if (linked.has(selectedDeal))
      setSelectedDeal(data.deals.find((deal) => !linked.has(deal.id))?.id ?? "");
    setNotice("Customer and its sample deal data were removed from this browser.");
  }

  function deleteDeal(id: string) {
    update((current) => ({
      ...current,
      deals: current.deals.filter((deal) => deal.id !== id),
      interactions: current.interactions.filter((row) => row.dealId !== id),
      insights: current.insights.filter((row) => row.dealId !== id),
      memories: current.memories.filter((row) => row.dealId !== id),
      outcomes: current.outcomes.filter((row) => row.dealId !== id),
    }));
    if (selectedDeal === id) setSelectedDeal(data?.deals.find((deal) => deal.id !== id)?.id ?? "");
    setNotice("Deal and its browser-only demo memory were removed.");
  }

  function addInteraction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || !activeDeal || !uploadTitle.trim() || !uploadText.trim()) return;
    const interaction: Interaction = {
      id: newId(),
      dealId: activeDeal.id,
      title: uploadTitle.trim(),
      text: uploadText.trim(),
      occurredAt: new Date().toISOString().slice(0, 10),
    };
    const newInsights = makeDemoInsights(interaction.text, interaction);
    update((current) => ({
      ...current,
      interactions: [interaction, ...current.interactions],
      insights: [...newInsights, ...current.insights],
    }));
    setUploadTitle("");
    setUploadText("");
    setAddInteractionOpen(false);
    setTab("conversations");
    setNotice(
      `Demo extraction created ${newInsights.length} review item(s). No Groq request was made.`,
    );
  }

  async function readTranscript(file?: File) {
    if (!file) return;
    const ext = file.name.split(".").at(-1)?.toLowerCase();
    if (!ext || !["txt", "md"].includes(ext)) {
      setNotice(
        "The browser demo can read TXT and MD files only. Use the connected app for PDF or DOCX extraction.",
      );
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setNotice("That file is over the 10 MB demo limit.");
      return;
    }
    setUploadTitle(file.name.replace(/\.[^.]+$/, ""));
    setUploadText(await file.text());
    setAddInteractionOpen(true);
    setNotice("Transcript loaded locally for a simulated review. It was not uploaded to a server.");
  }

  function setInsightStatus(id: string, status: Insight["status"]) {
    update((current) => ({
      ...current,
      insights: current.insights.map((insight) =>
        insight.id === id ? { ...insight, status } : insight,
      ),
    }));
  }

  function retainApproved() {
    if (!data || !activeDeal) return;
    const approved = data.insights.filter(
      (insight) => insight.dealId === activeDeal.id && insight.status === "approved",
    );
    const alreadyRetained = new Set(
      data.memories.map((memory) => `${memory.dealId}:${memory.interactionId}:${memory.content}`),
    );
    const additions = approved
      .filter(
        (insight) =>
          !alreadyRetained.has(`${insight.dealId}:${insight.interactionId}:${insight.content}`),
      )
      .map((insight) => ({
        id: newId(),
        dealId: insight.dealId,
        interactionId: insight.interactionId,
        type: insight.type,
        content: insight.content,
        createdAt: new Date().toISOString().slice(0, 10),
      }));
    update((current) => ({ ...current, memories: [...additions, ...current.memories] }));
    setNotice(
      additions.length
        ? `${additions.length} approved item(s) were added to simulated deal memory in this browser.`
        : "No new approved insights to retain for this deal.",
    );
  }

  function retainOutcome(id: string) {
    if (!data) return;
    const outcome = data.outcomes.find((row) => row.id === id);
    if (!outcome || outcome.retained) return;
    const deal = data.deals.find((row) => row.id === outcome.dealId);
    const customer = deal ? customerName(data, deal.customerId) : "Customer";
    const memory: Memory = {
      id: newId(),
      dealId: outcome.dealId,
      interactionId: "outcome-record",
      type: "Deal outcome",
      content: `${customer} outcome: ${outcome.result}. ${outcome.reason}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    update((current) => ({
      ...current,
      memories: [memory, ...current.memories],
      outcomes: current.outcomes.map((row) => (row.id === id ? { ...row, retained: true } : row)),
    }));
    setNotice(
      "Outcome added to simulated memory for this deal only. No Hindsight operation was made.",
    );
  }

  function createBriefing(mode: "memory" | "latest") {
    setBriefingMode(mode);
    setBriefingCreated(true);
    setNotice(
      mode === "memory"
        ? "Demo briefing prepared from this deal’s sample memory and interactions."
        : "Demo baseline prepared from the latest interaction only.",
    );
  }

  function generateRecommendation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const support = selectedMemories.find((memory) =>
      /support|implementation/i.test(memory.content),
    );
    const budget = selectedMemories.find((memory) => /budget|cfo|approval/i.test(memory.content));
    setRecommendation(
      support
        ? `Acknowledge the pricing concern, then ask whether a phased implementation plan with clear support coverage would address the value gap. This suggestion is grounded in the customer's stated preference for implementation support${budget ? " and the CFO approval requirement" : ""}. Validate the plan and budget path before making a commitment.`
        : "Acknowledge the concern and ask what value or evaluation criteria would make the offer workable. No prior deal memory is available to personalize this suggestion.",
    );
    setNotice(
      "A local template suggestion is ready. It is not an AI response or a proven sales tactic.",
    );
  }

  function generateDraft() {
    if (!data || !activeDeal) return;
    const memories = data.memories.filter((memory) => memory.dealId === activeDeal.id);
    const support = memories.some((memory) => /support|implementation/i.test(memory.content));
    const text = `Hi ${customerName(data, activeDeal.customerId)} team,\n\nThank you for the recent conversation. I’ve noted your questions about pricing and the approval process. ${support ? "I can also outline implementation support and rollout coverage so your team can evaluate the full plan." : "I can share a clearer breakdown against the priorities you discussed."}\n\nWould it be helpful to review the next steps together?\n\nBest,\n${profile.name}`;
    update((current) => ({ ...current, drafts: { ...current.drafts, [activeDeal.id]: text } }));
    setNotice("Follow-up draft created from demo interaction notes. It has not been sent.");
  }

  function saveOutcome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || !activeDeal) return;
    const form = new FormData(event.currentTarget);
    const result = String(form.get("result") ?? "won");
    const reason = String(form.get("reason") ?? "").trim();
    if (!reason) return;
    const outcome: Outcome = {
      id: newId(),
      dealId: activeDeal.id,
      result,
      reason,
      retained: false,
      recordedAt: new Date().toISOString().slice(0, 10),
    };
    update((current) => ({
      ...current,
      deals: current.deals.map((deal) =>
        deal.id === activeDeal.id
          ? {
              ...deal,
              status: result as Deal["status"],
              stage:
                result === "won" ? "closed_won" : result === "lost" ? "closed_lost" : "negotiation",
            }
          : deal,
      ),
      outcomes: [outcome, ...current.outcomes],
    }));
    setOutcomeOpen(false);
    setNotice("Outcome saved to this browser. Choose Retain to add it to simulated deal memory.");
  }

  if (!data) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#0b0c0b] text-sm text-[#aaa99f]">
        Loading local demo…
      </main>
    );
  }

  const pending = data.insights.filter(
    (insight) => insight.dealId === selectedDeal && insight.status === "pending",
  );
  const dealInteractions = data.interactions.filter((row) => row.dealId === selectedDeal);
  const stageCounts = openDeals.reduce<Record<string, number>>((counts, deal) => {
    counts[deal.stage] = (counts[deal.stage] ?? 0) + 1;
    return counts;
  }, {});

  return (
    <main className="min-h-screen bg-[#0b0c0b] text-[#f1f0eb]">
      <header className="sticky top-0 z-20 border-b border-white/8 bg-[#0b0c0b]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-7">
          <Link href="/" className="flex shrink-0 items-center gap-2 text-base font-semibold">
            <span className="grid size-8 place-items-center rounded-lg bg-[#c6a15b] text-sm text-black">
              D
            </span>
            DealMind
          </Link>
          <span className="hidden rounded-full border border-[#c6a15b]/25 bg-[#c6a15b]/10 px-3 py-1.5 text-[11px] font-medium text-[#e5c777] sm:inline-flex">
            DEMO · LOCAL SAMPLE DATA
          </span>
          <div className="flex items-center gap-2 text-xs text-[#aaa99f] sm:gap-3 sm:text-sm">
            <span className="hidden sm:inline">{profile.name}</span>
            <Link
              href="/demo/sign-in"
              className="rounded-md border border-white/10 px-2.5 py-1.5 hover:text-white"
            >
              Sign in
            </Link>
            <Link
              href="/demo/sign-up"
              className="hidden rounded-md border border-white/10 px-2.5 py-1.5 hover:text-white sm:inline-flex"
            >
              Sign up
            </Link>
            <button type="button" onClick={resetDemo} className="text-[#d9bd7c] hover:text-white">
              Reset
            </button>
          </div>
        </div>
        <nav
          aria-label="Demo workspace"
          className="mx-auto flex max-w-[1440px] gap-1 overflow-x-auto px-3 pb-2 sm:px-7"
        >
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-current={tab === item.id ? "page" : undefined}
              className={`shrink-0 rounded-lg px-3 py-2 text-xs transition sm:text-sm ${tab === item.id ? "bg-[#c6a15b]/15 text-[#e5c777]" : "text-[#92938a] hover:bg-white/5 hover:text-white"}`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-7 sm:py-9">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[#c6a15b]">
              Interactive demo workspace
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              {tabs.find((item) => item.id === tab)?.label}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#92938a]">
              Explore CRM, conversation review, deal memory, and meeting preparation. Changes stay
              in this browser.
            </p>
          </div>
          <label className="max-w-xs text-xs text-[#92938a]">
            Active deal
            <select
              value={selectedDeal}
              onChange={(event) => {
                setSelectedDeal(event.target.value);
                setBriefingCreated(false);
              }}
              className={input}
            >
              {data.deals.map((deal) => (
                <option key={deal.id} value={deal.id}>
                  {customerName(data, deal.customerId)} · {deal.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div
          role="status"
          className="mb-6 rounded-xl border border-[#c6a15b]/15 bg-[#c6a15b]/5 px-4 py-3 text-xs leading-5 text-[#c4b487]"
        >
          {notice}
        </div>

        {tab === "overview" && (
          <section className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <Metric label="Customers" value={customerCount} />
              <Metric label="Active deals" value={openDeals.length} />
              <Metric label="Open pipeline" value={currency(pipeline, "USD")} />
              <Metric
                label="Won deals"
                value={data.deals.filter((deal) => deal.status === "won").length}
              />
              <Metric
                label="Pending insight review"
                value={data.insights.filter((row) => row.status === "pending").length}
              />
            </div>
            <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
              <div className={panel}>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">Pipeline by stage</h2>
                    <p className="mt-1 text-xs text-[#82837a]">
                      Live totals from this browser’s demo records
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab("deals")}
                    className="text-xs text-[#d9bd7c]"
                  >
                    Manage deals →
                  </button>
                </div>
                <div className="mt-6 space-y-4">
                  {Object.entries(stageCounts).length ? (
                    Object.entries(stageCounts).map(([stage, count]) => (
                      <div key={stage}>
                        <div className="mb-1 flex justify-between text-sm">
                          <span className="capitalize text-[#aaa99f]">
                            {stage.replaceAll("_", " ")}
                          </span>
                          <span>
                            {count} deal{count === 1 ? "" : "s"}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/8">
                          <div
                            className="h-1.5 rounded-full bg-[#c6a15b]"
                            style={{
                              width: `${Math.max(8, (count / Math.max(openDeals.length, 1)) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))
                  ) : (
                    <Empty>No active deals. Add a deal to start the pipeline.</Empty>
                  )}
                </div>
              </div>
              <div className={panel}>
                <h2 className="font-semibold">Acme Technologies</h2>
                <p className="mt-1 text-xs text-[#82837a]">
                  A seeded deal with prior conversation context
                </p>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <Mini label="Stage" value={activeDeal?.stage.replaceAll("_", " ") ?? "—"} />
                  <Mini
                    label="Deal value"
                    value={activeDeal ? currency(activeDeal.amount, activeDeal.currency) : "—"}
                  />
                  <Mini label="Conversations" value={dealInteractions.length} />
                  <Mini label="Demo memories" value={selectedMemories.length} />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDeal(ACME_DEAL);
                    setTab("intelligence");
                  }}
                  className={`${primary} mt-5 w-full`}
                >
                  Prepare Acme meeting
                </button>
              </div>
            </div>
            <div className={panel}>
              <h2 className="font-semibold">Demo path</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  [
                    "01",
                    "Add a conversation",
                    "Create local review items from notes or a TXT/MD transcript.",
                  ],
                  [
                    "02",
                    "Approve insights",
                    "Review each suggested fact and approve or reject it.",
                  ],
                  [
                    "03",
                    "Retain and recall",
                    "See how approved facts appear in this deal’s demo memory.",
                  ],
                  [
                    "04",
                    "Brief and close",
                    "Compare briefings, edit a follow-up, and record an outcome.",
                  ],
                ].map(([n, title, description]) => (
                  <div key={n} className="rounded-xl border border-white/8 bg-[#0d0f0d] p-4">
                    <span className="text-xs text-[#c6a15b]">{n}</span>
                    <h3 className="mt-3 text-sm font-medium">{title}</h3>
                    <p className="mt-2 text-xs leading-5 text-[#82837a]">{description}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {tab === "customers" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#92938a]">
                Create and remove sample customers in this browser.
              </p>
              <button
                type="button"
                onClick={() => setAddCustomerOpen((value) => !value)}
                className={primary}
              >
                Add customer
              </button>
            </div>
            {addCustomerOpen && (
              <form onSubmit={addCustomer} className={`${panel} grid gap-3 sm:grid-cols-3`}>
                <label className="text-xs text-[#aaa99f]">
                  Company name
                  <input
                    className={input}
                    required
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                  />
                </label>
                <label className="text-xs text-[#aaa99f]">
                  Industry
                  <input
                    className={input}
                    value={newCustomerIndustry}
                    onChange={(e) => setNewCustomerIndustry(e.target.value)}
                  />
                </label>
                <div className="flex items-end">
                  <button type="submit" className={primary}>
                    Save customer
                  </button>
                </div>
              </form>
            )}
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {data.customers.map((customer) => (
                <article key={customer.id} className={panel}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">{customer.name}</h2>
                      <p className="mt-1 text-xs text-[#82837a]">
                        {customer.industry} {customer.website && `· ${customer.website}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCustomer(customer.id)}
                      className="text-xs text-rose-300 hover:text-rose-200"
                    >
                      Delete
                    </button>
                  </div>
                  <div className="mt-5 border-t border-white/8 pt-4 text-xs text-[#92938a]">
                    {data.deals.filter((deal) => deal.customerId === customer.id).length} associated
                    deal(s)
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === "deals" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#92938a]">
                Change a stage, create a deal, or remove sample records.
              </p>
              <button
                type="button"
                onClick={() => setAddDealOpen((value) => !value)}
                className={primary}
              >
                Create deal
              </button>
            </div>
            {addDealOpen && (
              <form onSubmit={addDeal} className={`${panel} grid gap-3 sm:grid-cols-4`}>
                <label className="text-xs text-[#aaa99f]">
                  Deal name
                  <input
                    required
                    className={input}
                    value={newDealName}
                    onChange={(e) => setNewDealName(e.target.value)}
                  />
                </label>
                <label className="text-xs text-[#aaa99f]">
                  Customer
                  <select
                    className={input}
                    value={newDealCustomer}
                    onChange={(e) => setNewDealCustomer(e.target.value)}
                  >
                    {data.customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-[#aaa99f]">
                  Amount (USD)
                  <input
                    type="number"
                    min="0"
                    className={input}
                    value={newDealAmount}
                    onChange={(e) => setNewDealAmount(e.target.value)}
                  />
                </label>
                <div className="flex items-end">
                  <button type="submit" className={primary}>
                    Save deal
                  </button>
                </div>
              </form>
            )}
            <div className="space-y-3">
              {data.deals.map((deal) => (
                <article
                  key={deal.id}
                  className={`${panel} flex flex-col justify-between gap-4 md:flex-row md:items-center`}
                >
                  <div>
                    <p className="text-xs text-[#c6a15b]">{customerName(data, deal.customerId)}</p>
                    <h2 className="mt-1 font-semibold">{deal.name}</h2>
                    <p className="mt-1 text-sm text-[#92938a]">
                      {currency(deal.amount, deal.currency)} · {deal.status.replaceAll("_", " ")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Stage for ${deal.name}`}
                      value={deal.stage}
                      onChange={(event) => {
                        const stage = event.target.value;
                        update((current) => ({
                          ...current,
                          deals: current.deals.map((row) =>
                            row.id === deal.id
                              ? {
                                  ...row,
                                  stage,
                                  status:
                                    stage === "closed_won"
                                      ? "won"
                                      : stage === "closed_lost"
                                        ? "lost"
                                        : row.status === "won" || row.status === "lost"
                                          ? "open"
                                          : row.status,
                                }
                              : row,
                          ),
                        }));
                      }}
                      className="rounded-lg border border-white/10 bg-[#0c0e0c] px-3 py-2 text-xs text-white"
                    >
                      <option value="qualification">qualification</option>
                      <option value="discovery">discovery</option>
                      <option value="evaluation">evaluation</option>
                      <option value="proposal">proposal</option>
                      <option value="negotiation">negotiation</option>
                      <option value="closed_won">closed_won</option>
                      <option value="closed_lost">closed_lost</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDeal(deal.id);
                        setTab("conversations");
                      }}
                      className={secondary}
                    >
                      Open workflow
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDeal(deal.id)}
                      className="rounded-lg border border-rose-300/20 px-3 py-2 text-xs text-rose-300"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === "conversations" && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">Conversation notes and transcript review</h2>
                <p className="mt-1 text-xs text-[#82837a]">
                  Local demo extraction uses simple keyword rules, not Groq.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddInteractionOpen((value) => !value)}
                className={primary}
              >
                Add conversation
              </button>
            </div>
            {addInteractionOpen && (
              <form onSubmit={addInteraction} className={`${panel} grid gap-4`}>
                <label className="text-xs text-[#aaa99f]">
                  Meeting title
                  <input
                    required
                    className={input}
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="Pricing discovery"
                  />
                </label>
                <label className="text-xs text-[#aaa99f]">
                  Notes or transcript
                  <textarea
                    required
                    rows={5}
                    className={input}
                    value={uploadText}
                    onChange={(e) => setUploadText(e.target.value)}
                    placeholder="Paste a short meeting note…"
                  />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="text-xs text-[#92938a]">
                    Load TXT or MD locally
                    <input
                      className="ml-2 text-xs"
                      type="file"
                      accept=".txt,.md,text/plain,text/markdown"
                      onChange={(e) => void readTranscript(e.target.files?.[0])}
                    />
                  </label>
                  <button type="submit" className={primary}>
                    Save and extract demo insights
                  </button>
                </div>
              </form>
            )}
            <div className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
              <div className="space-y-3">
                {dealInteractions.map((interaction) => (
                  <article key={interaction.id} className={panel}>
                    <div className="flex justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#c6a15b]">{interaction.occurredAt}</p>
                        <h3 className="mt-1 font-medium">{interaction.title}</h3>
                      </div>
                      <span className="h-fit rounded-full bg-white/5 px-2.5 py-1 text-[10px] text-[#aaa99f]">
                        Saved locally
                      </span>
                    </div>
                    <p className="mt-3 text-sm leading-6 text-[#b9b9b1]">{interaction.text}</p>
                  </article>
                ))}
                {!dealInteractions.length && (
                  <div className={panel}>
                    <Empty>No conversations for this deal. Add notes to start.</Empty>
                  </div>
                )}
              </div>
              <div className={panel}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">Insight review</h2>
                    <p className="mt-1 text-xs text-[#82837a]">{pending.length} awaiting review</p>
                  </div>
                  <button
                    type="button"
                    disabled={
                      !data.insights.some(
                        (row) => row.dealId === selectedDeal && row.status === "approved",
                      )
                    }
                    onClick={retainApproved}
                    className={secondary}
                  >
                    Retain approved
                  </button>
                </div>
                <div className="mt-4 space-y-3">
                  {data.insights
                    .filter((row) => row.dealId === selectedDeal)
                    .map((insight) => (
                      <div
                        key={insight.id}
                        className="rounded-xl border border-white/8 bg-[#0d0f0d] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#d9bd7c]">
                            {insight.type}
                          </span>
                          <span
                            className={`text-[10px] uppercase tracking-wide ${insight.status === "approved" ? "text-emerald-300" : insight.status === "rejected" ? "text-rose-300" : "text-[#c9c6b9]"}`}
                          >
                            {insight.status}
                          </span>
                        </div>
                        <p className="mt-2 text-sm">{insight.content}</p>
                        <blockquote className="mt-3 border-l border-[#c6a15b]/50 pl-3 text-xs leading-5 text-[#92938a]">
                          “{insight.evidence}”
                        </blockquote>
                        {insight.status === "pending" && (
                          <div className="mt-3 flex gap-2">
                            <button
                              type="button"
                              onClick={() => setInsightStatus(insight.id, "approved")}
                              className="rounded-md bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-200"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => setInsightStatus(insight.id, "rejected")}
                              className="rounded-md bg-rose-400/10 px-3 py-1.5 text-xs text-rose-200"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {tab === "memory" && (
          <section className="grid gap-5 xl:grid-cols-[.8fr_1.2fr]">
            <div className="space-y-5">
              <div className={panel}>
                <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#c6a15b]">
                  Demo memory center
                </p>
                <h2 className="mt-2 text-xl font-semibold">Deal-specific context</h2>
                <p className="mt-2 text-sm leading-6 text-[#92938a]">
                  These records are stored only in this browser and separated by demo deal. They are
                  not Hindsight Cloud memories.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button type="button" onClick={retainApproved} className={primary}>
                    Retain approved insights
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNotice(
                        recalledMemories.length
                          ? `Recall simulation found ${recalledMemories.length} matching memory item(s).`
                          : "Recall simulation found no matching memories.",
                      )
                    }
                    className={secondary}
                  >
                    Recall
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNotice(
                        selectedMemories.length
                          ? `Reflect simulation: ${selectedMemories
                              .map((memory) => memory.content)
                              .slice(0, 3)
                              .join(" ")}`
                          : "There is no deal memory to reflect on yet.",
                      )
                    }
                    className={secondary}
                  >
                    Reflect
                  </button>
                </div>
              </div>
              <div className={panel}>
                <label className="text-xs text-[#aaa99f]">
                  Search this deal’s memories
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className={input}
                    placeholder="Try: pricing, support, budget"
                  />
                </label>
                <p className="mt-3 text-xs text-[#82837a]">
                  {recalledMemories.length} matching of {selectedMemories.length} deal memories
                </p>
              </div>
            </div>
            <div className={panel}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-semibold">Memory activity</h2>
                  <p className="mt-1 text-xs text-[#82837a]">
                    Historical facts · source-linked · local simulation
                  </p>
                </div>
                <span className="rounded-full border border-amber-300/20 px-2.5 py-1 text-[10px] text-amber-200">
                  DEMO ONLY
                </span>
              </div>
              <div className="mt-5 space-y-3">
                {recalledMemories.map((memory) => (
                  <article
                    key={memory.id}
                    className="rounded-xl border border-white/8 bg-[#0d0f0d] p-4"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-xs text-[#d9bd7c]">{memory.type}</span>
                      <time className="text-[11px] text-[#77786f]">{memory.createdAt}</time>
                    </div>
                    <p className="mt-2 text-sm leading-6">{memory.content}</p>
                    <p className="mt-2 text-[11px] text-[#77786f]">
                      Source:{" "}
                      {memory.interactionId === "outcome-record"
                        ? "deal outcome"
                        : (data.interactions.find((row) => row.id === memory.interactionId)
                            ?.title ?? "source interaction")}
                    </p>
                  </article>
                ))}
                {!recalledMemories.length && (
                  <Empty>
                    No matching memories for this deal. Approve and retain an insight to add demo
                    memory.
                  </Empty>
                )}
              </div>
            </div>
          </section>
        )}

        {tab === "intelligence" && (
          <section className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
            <div className="space-y-5">
              <div className={panel}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#c6a15b]">
                      Meeting preparation
                    </p>
                    <h2 className="mt-2 text-xl font-semibold">
                      {customerName(data, activeDeal?.customerId ?? "")} · {activeDeal?.name}
                    </h2>
                    <p className="mt-2 text-xs text-[#82837a]">
                      Demo briefing template. No LLM or Hindsight call is made.
                    </p>
                  </div>
                  <span className="rounded-full border border-amber-300/20 px-2.5 py-1 text-[10px] text-amber-200">
                    SIMULATED
                  </span>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => createBriefing("latest")}
                    className={secondary}
                  >
                    Latest-interaction baseline
                  </button>
                  <button
                    type="button"
                    onClick={() => createBriefing("memory")}
                    className={primary}
                  >
                    Brief with demo memory
                  </button>
                </div>
                {briefingCreated && (
                  <div className="mt-5 space-y-4 rounded-xl border border-white/8 bg-[#0d0f0d] p-4">
                    <p className="text-xs text-[#92938a]">
                      {briefingMode === "memory"
                        ? "Includes this deal’s simulated historical memories."
                        : "Uses only the latest interaction; historical memory excluded."}
                    </p>
                    <BriefSection
                      title="Previous context"
                      items={
                        briefingMode === "memory"
                          ? selectedMemories.map((memory) => memory.content)
                          : dealInteractions
                              .slice()
                              .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
                              .slice(0, 1)
                              .map((row) => row.text)
                      }
                    />
                    <BriefSection
                      title="Suggested meeting objective"
                      items={
                        selectedMemories.length && briefingMode === "memory"
                          ? [
                              "Confirm the approval path and discuss a support plan that addresses the customer's stated rollout criteria.",
                            ]
                          : ["Ask the customer to clarify evaluation criteria and next steps."]
                      }
                    />
                    <p className="border-t border-white/8 pt-3 text-[11px] leading-5 text-[#77786f]">
                      Every item above is a deterministic demo template. Check sources before using
                      recommendations in a real customer conversation.
                    </p>
                  </div>
                )}
              </div>
              <div className={panel}>
                <h2 className="font-semibold">Objection response helper</h2>
                <p className="mt-1 text-xs text-[#82837a]">
                  Local template suggestions use only the selected demo deal’s stored context.
                </p>
                <form onSubmit={generateRecommendation} className="mt-4 space-y-3">
                  <textarea
                    rows={3}
                    value={objection}
                    onChange={(e) => setObjection(e.target.value)}
                    className={input}
                    aria-label="Current objection"
                  />
                  <button type="submit" className={secondary}>
                    Suggest response
                  </button>
                </form>
                {recommendation && (
                  <div className="mt-4 rounded-xl border border-white/8 bg-[#0d0f0d] p-4">
                    <p className="text-sm leading-6">{recommendation}</p>
                    <p className="mt-3 text-[11px] text-[#77786f]">
                      Suggested action · Verify with the customer. No outcome is guaranteed.
                    </p>
                  </div>
                )}
              </div>
            </div>
            <div className={panel}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">Follow-up draft</h2>
                  <p className="mt-1 text-xs text-[#82837a]">
                    Edit, save, or copy. The demo never sends messages.
                  </p>
                </div>
                <span className="text-[10px] text-[#d9bd7c]">NOT SENT</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={generateDraft} className={primary}>
                  Generate demo draft
                </button>
                <button type="button" onClick={generateDraft} className={secondary}>
                  Regenerate
                </button>
                <button
                  type="button"
                  disabled={!data.drafts[selectedDeal]}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(data.drafts[selectedDeal] ?? "");
                      setNotice("Draft copied to clipboard.");
                    } catch {
                      setNotice(
                        "Clipboard access is unavailable in this browser. Select and copy the draft text instead.",
                      );
                    }
                  }}
                  className={secondary}
                >
                  Copy
                </button>
              </div>
              <textarea
                aria-label="Follow-up draft editor"
                rows={14}
                value={data.drafts[selectedDeal] ?? ""}
                onChange={(event) =>
                  update((current) => ({
                    ...current,
                    drafts: { ...current.drafts, [selectedDeal]: event.target.value },
                  }))
                }
                className={`${input} mt-4 resize-y leading-6`}
                placeholder="Generate a draft to begin editing…"
              />
              <p className="mt-3 text-[11px] text-[#77786f]">
                Saved locally as you edit. External email is not connected.
              </p>
            </div>
          </section>
        )}

        {tab === "outcomes" && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">Outcome learning</h2>
                <p className="mt-1 text-xs text-[#82837a]">
                  Capture an example, then explicitly retain it in this deal’s demo memory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOutcomeOpen((value) => !value)}
                className={primary}
              >
                Record outcome
              </button>
            </div>
            {outcomeOpen && (
              <form onSubmit={saveOutcome} className={`${panel} grid gap-4 sm:grid-cols-3`}>
                <label className="text-xs text-[#aaa99f]">
                  Result
                  <select name="result" className={input}>
                    <option value="won">Won</option>
                    <option value="lost">Lost</option>
                    <option value="no_decision">No decision</option>
                  </select>
                </label>
                <label className="text-xs text-[#aaa99f] sm:col-span-2">
                  Reason
                  <input
                    name="reason"
                    required
                    maxLength={500}
                    className={input}
                    placeholder="What influenced the outcome?"
                  />
                </label>
                <div className="sm:col-span-3">
                  <button type="submit" className={primary}>
                    Save outcome
                  </button>
                </div>
              </form>
            )}
            <div className="grid gap-5 xl:grid-cols-[1fr_.8fr]">
              <div className="space-y-3">
                {data.outcomes.map((outcome) => (
                  <article key={outcome.id} className={panel}>
                    <div className="flex flex-wrap justify-between gap-2">
                      <div>
                        <p className="text-xs text-[#c6a15b]">{dealName(data, outcome.dealId)}</p>
                        <h3 className="mt-1 font-semibold capitalize">
                          {outcome.result.replaceAll("_", " ")}
                        </h3>
                      </div>
                      <time className="text-xs text-[#77786f]">{outcome.recordedAt}</time>
                    </div>
                    <p className="mt-3 text-sm leading-6 text-[#b9b9b1]">{outcome.reason}</p>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <span
                        className={`text-xs ${outcome.retained ? "text-emerald-300" : "text-amber-200"}`}
                      >
                        {outcome.retained ? "Added to demo memory" : "Not yet retained"}
                      </span>
                      {!outcome.retained && (
                        <button
                          type="button"
                          onClick={() => retainOutcome(outcome.id)}
                          className={secondary}
                        >
                          Retain outcome · demo
                        </button>
                      )}
                    </div>
                  </article>
                ))}
                {!data.outcomes.length && (
                  <div className={panel}>
                    <Empty>No outcomes recorded yet.</Empty>
                  </div>
                )}
              </div>
              <div className={panel}>
                <h2 className="font-semibold">How to read this</h2>
                <p className="mt-3 text-sm leading-6 text-[#92938a]">
                  A single outcome is an anecdote, not proof that a sales strategy works. This demo
                  keeps the outcome in its deal context and labels the memory action as simulated.
                </p>
                <div className="mt-5 rounded-xl border border-[#c6a15b]/15 bg-[#c6a15b]/5 p-4">
                  <p className="text-xs font-medium text-[#e5c777]">Memory separation</p>
                  <p className="mt-2 text-xs leading-5 text-[#aaa99f]">
                    The Acme and Northstar memory lists remain attached to their own demo deal IDs.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("memory")}
                  className={`${secondary} mt-5`}
                >
                  Open memory center
                </button>
              </div>
            </div>
          </section>
        )}

        <footer className="mt-10 flex flex-col justify-between gap-2 border-t border-white/8 pt-5 text-[11px] text-[#6f7068] sm:flex-row">
          <span>DealMind demo · simulated workflows · no external services</span>
          <span>
            Signed in as {profile.name} ·{" "}
            <Link href="/" className="text-[#b3a579] hover:text-white">
              Exit demo
            </Link>
          </span>
        </footer>
      </div>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-white/8 bg-[#111311] p-4">
      <p className="text-xs text-[#898a81]">{label}</p>
      <p className="mt-2 text-xl font-semibold">{value}</p>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg bg-[#0b0d0b] p-3">
      <p className="text-[10px] uppercase tracking-wide text-[#77786f]">{label}</p>
      <p className="mt-1 truncate text-sm capitalize text-[#e9e8e1]">{value}</p>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-white/10 px-4 py-8 text-center text-sm text-[#82837a]">
      {children}
    </p>
  );
}

function BriefSection({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[#c8c8bf]">{title}</h3>
      {items.length ? (
        <ul className="mt-2 space-y-2">
          {items.map((item) => (
            <li
              key={`${title}-${item}`}
              className="border-l border-[#c6a15b]/45 pl-3 text-sm leading-5 text-[#deddd5]"
            >
              {item}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-[#77786f]">No supporting details found.</p>
      )}
    </div>
  );
}
