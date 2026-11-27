import { test, expect } from "@playwright/test"
import { attachDiagnostics, loginAs, TEST_USERS } from "./helpers"

test.describe("05 — Settlements, Simplified Debts & Activity Pagination", () => {
  test("Group Settle Up flow (partial + swap + full), simplified debts & activity filter tabs", async ({ page }) => {
    const diag = attachDiagnostics(page)
    const groupName = `QA Settle Trip ${Date.now().toString().slice(-5)}`

    await loginAs(page, TEST_USERS.john)

    // 1. Create a group with Jane Doe and log a $60 equal expense (Jane owes John $30)
    await page.getByRole("link", { name: "Groups" }).first().click()
    await page.waitForURL("**/groups")
    await page
      .getByRole("button", { name: /Create Group/i })
      .first()
      .click()

    const createDialog = page.getByRole("dialog", { name: "Create a new group" })
    await createDialog.getByLabel("Group Name").fill(groupName)
    await createDialog.getByLabel(/Invite Members/i).fill(TEST_USERS.jane.username)
    await createDialog
      .getByRole("button", { name: /Jane Doe/i })
      .first()
      .click()
    await createDialog.getByRole("button", { name: "Create Group" }).click()
    await page.waitForURL("**/groups/**")

    await page
      .getByRole("button", { name: /Add Expense/i })
      .first()
      .click()
    const expDialog = page.getByRole("dialog", { name: "Add an expense" })
    await expDialog.getByLabel("Description").fill("Resort Deposit")
    await expDialog.getByLabel("Amount", { exact: true }).fill("60")
    await expDialog.getByRole("button", { name: "Save Expense" }).click()
    await expect(expDialog).toBeHidden()
    await expect(page.getByText("Resort Deposit")).toBeVisible()

    // 2. Switch to Balances tab -> verify simplified debt Jane -> You ($30.00)
    await page.getByRole("tab", { name: /Balances \(1\)/i }).click()
    await expect(page.getByText("You are owed overall")).toBeVisible()
    await expect(page.getByText("$30.00").first()).toBeVisible()

    // Partial settlement ($10.00) directly from suggested debt card
    await page
      .getByRole("tabpanel", { name: /Balances/i })
      .getByRole("button", { name: /Settle Up/i })
      .first()
      .click()

    let settleDialog = page.getByRole("dialog", { name: "Settle Up" })
    await expect(settleDialog).toBeVisible()
    await settleDialog.locator("#settlement-amount").fill("10.00")
    await settleDialog.locator("#settlement-notes").fill("Venmo part 1")
    await settleDialog.getByRole("button", { name: "Record Payment" }).click()

    // UI updates immediately after modal closes cleanly
    await expect(settleDialog).toBeHidden()
    await expect(page.getByText("$20.00").first()).toBeVisible()
    await expect(page.getByText("Recorded Settlements (1)")).toBeVisible()
    await expect(page.getByText("Jane Doe paid You").first()).toBeVisible()
    await expect(page.getByText(/Venmo part 1/)).toBeVisible()

    // 3. Test Swap button twice & settle remaining $20.00 in full
    await page
      .getByRole("tabpanel", { name: /Balances/i })
      .getByRole("button", { name: /Settle Up/i })
      .first()
      .click()
    settleDialog = page.getByRole("dialog", { name: "Settle Up" })

    await settleDialog.getByRole("button", { name: /Swap payer\/payee/i }).click()
    await expect(settleDialog.locator("#settlement-payer-select")).toContainText("John Doe")
    await settleDialog.getByRole("button", { name: /Swap payer\/payee/i }).click()
    await expect(settleDialog.locator("#settlement-payer-select")).toContainText("Jane Doe")

    await settleDialog.locator("#settlement-notes").fill("Cash final")
    await settleDialog.getByRole("button", { name: "Record Payment" }).click()
    await expect(settleDialog).toBeHidden()

    await expect(page.getByText("You are settled up")).toBeVisible()
    await expect(page.getByText("All settled up!")).toBeVisible()
    await expect(page.getByText("Recorded Settlements (2)")).toBeVisible()

    // Reload preserves settled state & recorded settlement history on Balances tab
    await page.reload()
    await page.getByRole("tab", { name: /Balances/i }).click()
    await expect(page.getByText("You are settled up")).toBeVisible()
    await expect(page.getByText("All settled up!")).toBeVisible()
    await expect(page.getByText("Recorded Settlements (2)")).toBeVisible()
    await expect(page.getByText(/Venmo part 1/)).toBeVisible()
    await expect(page.getByText(/Cash final/)).toBeVisible()

    // Cleanup: remove Jane & leave settled temp group
    await page.getByRole("tab", { name: /Members/i }).click()
    await page.getByTitle("Remove Jane Doe").click()
    await expect(page.getByText(TEST_USERS.jane.fullName)).toBeHidden()
    await page.getByTitle("Leave group").click()
    await page.waitForURL("**/groups")

    diag.assertClean()
  })

  test("Dashboard shows recent <=5 activity cap & Hannah's /activity supports pagination + filters", async ({
    page,
  }) => {
    const diag = attachDiagnostics(page)

    await loginAs(page, TEST_USERS.hannah)

    // Dashboard caps Recent Activity at <= 5 entries and links to /activity
    const dashboardCards = page.locator('#activity [class*="itemCard"]')
    const dashboardCount = await dashboardCards.count()
    expect(dashboardCount).toBeGreaterThan(0)
    expect(dashboardCount).toBeLessThanOrEqual(5)

    const viewAllLink = page.getByRole("link", { name: /View all activity/i })
    await expect(viewAllLink).toHaveAttribute("href", "/activity")
    await viewAllLink.click()
    await page.waitForURL("**/activity")
    await expect(page.getByRole("heading", { name: "Activity", exact: true })).toBeVisible()

    // Initial page renders 15 items with Load more button for 34 total seeded items
    const activityCards = page.locator('[class*="itemCard"]')
    await expect(activityCards).toHaveCount(15)

    const loadMoreBtn = page.getByRole("button", { name: "Load more activity" })
    await expect(loadMoreBtn).toBeVisible()
    await loadMoreBtn.click()
    await expect.poll(async () => await activityCards.count()).toBeGreaterThan(15)

    // Scroll to bottom / trigger infinite scroll or click until end of activity
    for (let i = 0; i < 3; i++) {
      const stillVisible = await loadMoreBtn.isVisible().catch(() => false)
      if (!stillVisible) break
      await loadMoreBtn.scrollIntoViewIfNeeded()
      await page.waitForTimeout(300)
      if (await loadMoreBtn.isVisible().catch(() => false)) {
        await loadMoreBtn.click()
      }
    }

    await expect(page.getByText("You have reached the beginning of your activity.")).toBeVisible()
    expect(await activityCards.count()).toBeGreaterThanOrEqual(30)

    // Multi-currency seeded entries display properly
    await expect(page.getByText(/S\$/).first()).toBeVisible()
    await expect(page.getByText(/¥/).first()).toBeVisible()

    // Filter pills switch between Settlements, Expenses, and All cleanly
    await page.getByRole("button", { name: "Settlements", exact: true }).click()
    await expect(page.getByText(/paid/i).first()).toBeVisible()

    await page.getByRole("button", { name: "Expenses", exact: true }).click()
    await expect(activityCards.first()).toBeVisible()

    await page.getByRole("button", { name: "All", exact: true }).click()
    await expect(activityCards).toHaveCount(15)

    diag.assertClean()
  })
})
