import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear();
  });
});

test("landing demo toggle and demo sign-up open the sample workspace", async ({ page }) => {
  await page.goto("/");
  const toggle = page.getByRole("switch", { name: "Demo mode" });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await page.getByRole("link", { name: "Demo sign up" }).click();

  await page.getByLabel("Name").fill("Alex Morgan");
  await page.getByLabel("Email").fill("alex@example.test");
  await page.getByRole("button", { name: "Create demo profile" }).click();

  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByText("DEMO · LOCAL SAMPLE DATA")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByText("Alex Morgan", { exact: true }).first()).toBeVisible();
});

test("demo sign-in works through the normal sign-in route without a Clerk account", async ({ page }) => {
  await page.goto("/sign-in?demo=1");
  await page.getByLabel("Email").fill("jamie@example.test");
  await page.getByRole("button", { name: "Continue to demo" }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByText("jamie", { exact: true }).first()).toBeVisible();
});

test("demo workspace supports insight review, deal memory, briefing, follow-up, and outcome", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await page.getByRole("button", { name: "Conversations" }).click();
  await page.getByRole("button", { name: "Add conversation" }).click();
  await page.getByLabel("Meeting title").fill("Support planning");
  await page.getByLabel("Notes or transcript").fill(
    "Our CFO must approve the budget. Implementation support is required before launch.",
  );
  await page.getByRole("button", { name: "Save and extract demo insights" }).click();
  await expect(page.getByRole("status")).toContainText(/Demo extraction created \d+ review item\(s\). No Groq request was made\./);
  await page.getByRole("button", { name: "Approve" }).first().click();
  await page.getByRole("button", { name: "Retain approved" }).click();

  await page.getByRole("button", { name: "Memory", exact: true }).click();
  await expect(page.getByText("Implementation support would make the price acceptable.")).toBeVisible();
  await expect(page.getByText("DEMO ONLY")).toBeVisible();
  await page.getByLabel("Active deal").selectOption("demo-deal-northstar");
  await expect(page.getByText("Northstar Logistics won after the rollout plan aligned with its operations timeline.")).toBeVisible();
  await expect(page.getByText("Implementation support would make the price acceptable.")).not.toBeVisible();
  await page.getByLabel("Active deal").selectOption("demo-deal-acme-enterprise");

  await page.getByRole("button", { name: "Intelligence", exact: true }).click();
  await page.getByRole("button", { name: "Brief with demo memory" }).click();
  await expect(page.getByRole("heading", { name: "Previous context" })).toBeVisible();
  await page.getByRole("button", { name: "Generate demo draft" }).click();
  const draft = page.getByRole("textbox", { name: "Follow-up draft editor" });
  await expect(draft).toContainText("Acme Technologies");
  await draft.fill("Edited local demo draft.");
  await expect(draft).toHaveValue("Edited local demo draft.");

  await page.getByRole("button", { name: "Outcomes", exact: true }).click();
  await page.getByRole("button", { name: "Record outcome" }).click();
  await page.getByLabel("Result").selectOption("won");
  await page.getByLabel("Reason").fill("The customer approved the support-led rollout.");
  await page.getByRole("button", { name: "Save outcome" }).click();
  await page.getByRole("button", { name: "Retain outcome · demo" }).click();
  await expect(
    page
      .getByRole("article")
      .filter({ hasText: "Acme Technologies · Enterprise Platform" })
      .getByText("Added to demo memory"),
  ).toBeVisible();
  await expect(page.getByRole("status")).toContainText("No Hindsight operation was made");
});

test("demo customer and deal creation update the local workspace", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await page.getByRole("button", { name: "Customers", exact: true }).click();
  await page.getByRole("button", { name: "Add customer" }).click();
  await page.getByLabel("Company name").fill("Sample Industries");
  await page.getByLabel("Industry").fill("Manufacturing");
  await page.getByRole("button", { name: "Save customer" }).click();
  await expect(page.getByRole("heading", { name: "Sample Industries" })).toBeVisible();

  await page.getByRole("button", { name: "Deals", exact: true }).click();
  await page.getByRole("button", { name: "Create deal" }).click();
  await page.getByLabel("Deal name").fill("Factory expansion");
  await page.getByRole("button", { name: "Save deal" }).click();
  await expect(page.getByRole("heading", { name: "Factory expansion" })).toBeVisible();

  await page.getByRole("button", { name: "Conversations", exact: true }).click();
  await page.getByRole("button", { name: "Add conversation" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "rollout-notes.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("Implementation support is needed before the customer can decide."),
  });
  await expect(page.getByLabel("Notes or transcript")).toHaveValue(
    "Implementation support is needed before the customer can decide.",
  );
  await page.getByRole("button", { name: "Save and extract demo insights" }).click();
  await expect(page.getByRole("status")).toContainText("No Groq request was made");
});

test("live auth routes fail gracefully and offer the local demo when Clerk is not configured", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Live sign-in isn’t configured" })).toBeVisible();
  await page.getByRole("link", { name: "Open interactive demo" }).click();
  await expect(page).toHaveURL(/\/demo$/);
});
