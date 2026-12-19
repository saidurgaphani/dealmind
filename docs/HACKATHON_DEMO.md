# DealMind hackathon demo: Acme Technologies

## Before the demo

- From the landing page, enable **Demo mode** and use **Demo sign up** (a local-only demo profile) or open the interactive demo directly. The browser-only demo works without Clerk or provider keys and labels all simulated extraction/memory/AI actions. It is suitable as an offline click-through, not as evidence of live Groq/Hindsight behavior.
- Configure development Clerk, Neon/PostgreSQL, Groq structured-output model, and Hindsight Cloud credentials.
- Start the API and frontend; confirm `/api/v1/health/database` returns 200.
- Sign in, create/select a demo organization, and open Deals. Use a fresh customer/deal named `Acme Technologies` / `Enterprise Platform Demo` (or delete the previous demo records first; deletion also removes the deal's Hindsight bank).
- Have the Memory Center, Conversation Intelligence, and Deal Intelligence sections visible on the deal page.

## Live flow

1. Create an Acme Technologies customer and an open deal in the qualification stage.
2. Add interaction 1 titled `Pricing discovery` with: “The initial price is above our expectations. We need to understand the value before moving forward.” Wait for Groq extraction. Review the evidence excerpt, approve the pricing objection, and leave unrelated or uncertain items pending/rejected.
3. In Memory Center, retain approved insights. Show the successful Retain job and stored historical memory.
4. Add interaction 2 titled `Budget approval` with: “Our CFO must approve the budget before we can sign. We will review the proposal at the next finance meeting.” Approve the budget-approval requirement and the next-meeting commitment; retain again. Show the second successful operation.
5. Add interaction 3 titled `Implementation planning` with: “Implementation support would make the price acceptable. The team will decide based on rollout time and support coverage.” Approve implementation preference and stakeholder criteria; retain again.
6. Run Recall for `pricing objection, CFO approval, implementation support`. Show returned text, historical timestamp, source interaction when supplied, and the Retain/Recall activity timeline. Run Reflect and show its `based_on` provenance.
7. In Deal Intelligence, click **Latest-interaction baseline**. It explicitly receives current CRM facts and only the latest interaction. Then click **Brief with memory**. Compare the evidence cards: the full briefing can use prior pricing and CFO approval context; the baseline disclosure states that older interactions and persistent memory were excluded.
8. Explain that results are generated, source-checked, and still need human judgment. Do not present suggestions as proven sales tactics.
9. Open the deal's outcome workflow. Record Won, Lost, or No decision with a reason and relevant feedback/value/factors. The UI reports whether PostgreSQL saved the outcome and whether Hindsight Retain completed. Show the outcome operation in activity.
10. If time permits, create another appropriate deal in the same organization and generate an objection response. Same-organization outcome aggregates may appear as anecdotal evidence; Hindsight Recall remains restricted to the active deal's bank.

## If a provider is unavailable

Do not claim live AI or memory success. The missing provider is disclosed in the interface and failed operations are recorded. Demonstrate the Acme workflow only after configuring the provider, or use the automated suite as a workflow check and clearly label its provider doubles as test-only.
