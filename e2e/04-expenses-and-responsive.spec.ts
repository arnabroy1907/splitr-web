import { test, expect } from "@playwright/test"
import { assertNoHorizontalOverflow, attachDiagnostics, loginAs, logout, TEST_USERS } from "./helpers"

test.describe("04 — Expenses, Split Modes, Custom Pickers & Responsive UI", () => {
  test("Equal, Exact, and Percentage split validation & edge cases with custom Select & DatePicker", async ({
    page,
  }) => {
    const diag = attachDiagnostics(page)
    const groupName = `QA Expense Suite ${Date.now().toString().slice(-5)}`

    await loginAs(page, TEST_USERS.john)

    // Create a group with Emily Doe & Jane Doe
    await page.getByRole("link", { name: "Groups" }).first().click()
    await page.waitForURL("**/groups")
    await page
      .getByRole("button", { name: /Create Group/i })
      .first()
      .click()
    const createDialog = page.getByRole("dialog", { name: "Create a new group" })
    await createDialog.getByLabel("Group Name").fill(groupName)
    const searchBox = createDialog.getByLabel(/Invite Members/i)
    await searchBox.fill(TEST_USERS.emily.username)
    await createDialog
      .getByRole("button", { name: /Emily Doe/i })
      .first()
      .click()
    await searchBox.fill(TEST_USERS.jane.username)
    await createDialog
      .getByRole("button", { name: /Jane Doe/i })
      .first()
      .click()
    await createDialog.getByRole("button", { name: "Create Group" }).click()
    await page.waitForURL("**/groups/**")

    // 1. EQUAL SPLIT EDGE CASES (REMAINDER CENTS, PAYER CHANGE, LAST-CHECKED GUARD)
    await page
      .getByRole("button", { name: /Add Expense/i })
      .first()
      .click()
    let expDialog = page.getByRole("dialog", { name: "Add an expense" })
    await expDialog.getByLabel("Description").fill("Group Dinner")
    await expDialog.getByLabel("Amount", { exact: true }).fill("100")

    // DatePicker: prev/next month navigation + Today reset
    await expDialog.getByLabel("Date").click()
    await page.getByRole("button", { name: "Previous month" }).click()
    await page.getByRole("button", { name: "Next month" }).click()
    await page.getByRole("button", { name: "Today" }).click()

    // Custom Select: Paid by Emily Doe, Category Food & Dining
    await expDialog.locator("#paid-by-select").click()
    await page.getByRole("option", { name: /Emily Doe/i }).click()
    await expect(expDialog.locator("#paid-by-select")).toContainText("Emily Doe")

    await expDialog.locator("#category-select").click()
    await page.getByRole("option", { name: "Food & Dining" }).click()
    await expect(expDialog.locator("#category-select")).toContainText("Food & Dining")

    const equalPanel = expDialog.getByRole("tabpanel", { name: /Equal/i })
    await expect(equalPanel.getByText("$33.34").first()).toBeVisible()

    // Toggle Emily & Jane off -> last remaining member ("You") cannot be unchecked
    await equalPanel.getByRole("button", { name: /Emily Doe/i }).click()
    await expect(equalPanel.getByText("$50.00").first()).toBeVisible()
    await equalPanel.getByRole("button", { name: /Jane Doe/i }).click()
    await expect(equalPanel.getByText("$100.00").first()).toBeVisible()
    await equalPanel.getByRole("button", { name: /You/i }).click()
    await expect(equalPanel.getByText("$100.00").first()).toBeVisible()

    // Re-enable Emily & Jane, save with Emily as payer -> John owes share
    await equalPanel.getByRole("button", { name: /Emily Doe/i }).click()
    await equalPanel.getByRole("button", { name: /Jane Doe/i }).click()
    await expDialog.getByRole("button", { name: "Save Expense" }).click()
    await expect(expDialog).toBeHidden()

    await expect(page.getByText("Group Dinner")).toBeVisible()
    await expect(page.getByText("you owe").first()).toBeVisible()

    // 2. COMPOUND CURRENCY INPUT STABILITY + EXACT ($) SPLIT EDGE CASES
    await page
      .getByRole("button", { name: /Add Expense/i })
      .first()
      .click()
    expDialog = page.getByRole("dialog", { name: "Add an expense" })
    await expect(expDialog).toBeVisible()
    // Wait for dialog entrance scale transition to settle before measuring pixel widths
    await page.waitForTimeout(250)

    const currencyBtn = expDialog.getByRole("button", { name: "Currency" })
    const dateBtn = expDialog.locator("#expense-date")
    const currencyBoxUsd = await currencyBtn.boundingBox()
    const dateBoxUsd = await dateBtn.boundingBox()

    // Switching to CHF (code-only currency) must not duplicate text or shrink DatePicker
    await currencyBtn.click()
    await page.getByRole("option", { name: /^CHF\b/i }).click()
    await expect(currencyBtn).toHaveText("CHF")
    const currencyBoxChf = await currencyBtn.boundingBox()
    const dateBoxChf = await dateBtn.boundingBox()
    expect(Math.abs((currencyBoxChf?.width || 0) - (currencyBoxUsd?.width || 0))).toBeLessThan(1)
    expect(Math.abs((dateBoxChf?.width || 0) - (dateBoxUsd?.width || 0))).toBeLessThan(1)

    // Switching to CAD (2-letter symbol CA$ + CAD) must also preserve widths
    await currencyBtn.click()
    await page.getByRole("option", { name: /^CAD\b/i }).click()
    await expect(currencyBtn).toContainText("CAD")
    const currencyBoxCad = await currencyBtn.boundingBox()
    const dateBoxCad = await dateBtn.boundingBox()
    expect(Math.abs((currencyBoxCad?.width || 0) - (currencyBoxUsd?.width || 0))).toBeLessThan(1)
    expect(Math.abs((dateBoxCad?.width || 0) - (dateBoxUsd?.width || 0))).toBeLessThan(1)

    // Switch back to USD for Exact ($) checks
    await currencyBtn.click()
    await page.getByRole("option", { name: /^USD\b/i }).click()

    await expDialog.getByLabel("Description").fill("Shuttle Van")
    await expDialog.getByLabel("Amount", { exact: true }).fill("50")
    await expDialog.getByRole("tab", { name: /Exact/i }).click()

    const exactInputs = expDialog.getByRole("tabpanel", { name: /Exact/i }).locator('input[placeholder="0.00"]')

    await exactInputs.nth(0).fill("20")
    await exactInputs.nth(1).fill("10")
    await exactInputs.nth(2).fill("10")
    await expect(expDialog.getByText("$10.00 left to allocate")).toBeVisible()
    await expect(expDialog.getByRole("button", { name: "Save Expense" })).toBeDisabled()

    await exactInputs.nth(0).fill("40")
    await expect(expDialog.getByText("$10.00 over total")).toBeVisible()
    await expect(expDialog.getByRole("button", { name: "Save Expense" })).toBeDisabled()

    await expDialog.getByRole("button", { name: "Distribute evenly" }).click()
    await expect(expDialog.getByText(/Full amount allocated/i)).toBeVisible()
    await expDialog.getByRole("button", { name: "Save Expense" }).click()
    await expect(expDialog).toBeHidden()
    await expect(page.getByText("Shuttle Van")).toBeVisible()

    // Edit Shuttle Van -> switch currency to INR and update title
    await page.getByRole("button", { name: /Shuttle Van/i }).click()
    await page.getByRole("button", { name: "Edit" }).click()
    const editDialog = page.getByRole("dialog", { name: "Edit expense" })
    await editDialog.getByLabel("Description").fill("Shuttle Van INR")
    await editDialog.getByRole("button", { name: "Currency" }).click()
    await page.getByRole("option", { name: /^INR\b/i }).click()
    await expect(editDialog.getByRole("tab", { name: /Exact \(₹\)/i })).toBeVisible()
    await editDialog.getByRole("button", { name: "Save Changes" }).click()
    await expect(editDialog).toBeHidden()
    await expect(page.getByText("Shuttle Van INR")).toBeVisible()
    await expect(page.getByText(/₹50\.00/).first()).toBeVisible()

    // 3. PERCENTAGE (%) SPLIT EDGE CASES (UNDER, OVER, 33.33/33.33/33.34)
    await page
      .getByRole("button", { name: /Add Expense/i })
      .first()
      .click()
    expDialog = page.getByRole("dialog", { name: "Add an expense" })
    await expDialog.getByLabel("Description").fill("Cabin Stay")
    await expDialog.getByLabel("Amount", { exact: true }).fill("100")
    await expDialog.getByRole("tab", { name: /Percent/i }).click()

    const pctInputs = expDialog.getByRole("tabpanel", { name: /Percent/i }).locator('input[placeholder="0"]')

    await pctInputs.nth(0).fill("30")
    await pctInputs.nth(1).fill("30")
    await pctInputs.nth(2).fill("30")
    await expect(expDialog.getByText("10.00% remaining")).toBeVisible()
    await expect(expDialog.getByRole("button", { name: "Save Expense" })).toBeDisabled()

    await pctInputs.nth(0).fill("60")
    await expect(expDialog.getByText("20.00% over 100%")).toBeVisible()
    await expect(expDialog.getByRole("button", { name: "Save Expense" })).toBeDisabled()

    await pctInputs.nth(0).fill("33.33")
    await pctInputs.nth(1).fill("33.33")
    await pctInputs.nth(2).fill("33.34")
    await expect(expDialog.getByText("100.00% allocated")).toBeVisible()
    await expDialog.getByRole("button", { name: "Save Expense" }).click()
    await expect(expDialog).toBeHidden()
    await expect(page.getByText("Cabin Stay")).toBeVisible()

    // Cleanup expenses & test group
    for (const title of ["Group Dinner", "Shuttle Van INR", "Cabin Stay"]) {
      await page.getByRole("button", { name: new RegExp(title, "i") }).click()
      await page.getByRole("button", { name: "Delete" }).click()
      await expect(page.getByText(title)).toBeHidden()
    }

    await page.getByRole("tab", { name: /Members/i }).click()
    await page.getByTitle("Remove Emily Doe").click()
    await expect(page.getByText(TEST_USERS.emily.fullName)).toBeHidden()
    await page.getByTitle("Remove Jane Doe").click()
    await expect(page.getByText(TEST_USERS.jane.fullName)).toBeHidden()
    await page.getByTitle("Leave group").click()
    await page.waitForURL("**/groups")

    diag.assertClean()
  })

  test("Direct friend expense context switching, non-creator delete guard, tablet 2x2 & mobile responsive", async ({
    page,
  }) => {
    const diag = attachDiagnostics(page)
    const directDesc = `Coffee Direct ${Date.now().toString().slice(-4)}`

    await loginAs(page, TEST_USERS.john)

    // Ensure Alex Mercer is a friend
    await page.getByRole("link", { name: "Friends" }).first().click()
    await page.waitForURL("**/friends")
    await expect(page.getByRole("heading", { name: "Friends", exact: true })).toBeVisible()
    const hasAlex = await page
      .getByText(TEST_USERS.alex.fullName)
      .isVisible()
      .catch(() => false)
    if (!hasAlex) {
      await page
        .getByRole("button", { name: /Add Friend/i })
        .first()
        .click()
      const fd = page.getByRole("dialog", { name: "Add a friend" })
      await fd.getByLabel(/Friend/i).fill(TEST_USERS.alex.username)
      await fd
        .getByRole("button", { name: /Alex Mercer/i })
        .first()
        .click()
      await expect(fd).toBeHidden()
    }

    // Dashboard context switch preserves typed description & amount + logs direct friend expense
    await page.getByRole("link", { name: "Dashboard" }).first().click()
    await page.waitForURL("**/")

    await page
      .getByRole("button", { name: /Add Expense/i })
      .first()
      .click()
    const expDialog = page.getByRole("dialog", { name: "Add an expense" })
    await expDialog.getByLabel("Description").fill(directDesc)
    await expDialog.getByLabel("Amount", { exact: true }).fill("16")

    await expDialog.getByRole("button", { name: /Friend \(/i }).click()
    await expect(expDialog.getByLabel("Description")).toHaveValue(directDesc)
    await expect(expDialog.getByLabel("Amount", { exact: true })).toHaveValue("16")

    await expDialog.locator("#expense-friend-select").click()
    await page.getByRole("option", { name: /Alex Mercer/i }).click()
    await expDialog.getByRole("button", { name: "Save Expense" }).click()
    await expect(expDialog).toBeHidden()
    await expect(page.getByText(directDesc)).toBeVisible()

    // Non-creator / non-payer delete guard (Alex Mercer)
    await logout(page)
    await loginAs(page, TEST_USERS.alex)
    await expect(page.getByText(directDesc)).toBeVisible()
    await page.getByRole("button", { name: new RegExp(directDesc, "i") }).click()
    await expect(page.getByText("Split equally")).toBeVisible()
    await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0)

    // Responsive Tablet (928px 2x2 features grid) check on Landing Page
    await logout(page)
    await page.setViewportSize({ width: 928, height: 875 })
    await page.goto("/")
    const featureCards = page.locator("section h3")
    await expect(featureCards.nth(2)).toBeVisible()
    const boxA = await featureCards.nth(0).boundingBox()
    const boxB = await featureCards.nth(1).boundingBox()
    const boxC = await featureCards.nth(2).boundingBox()
    expect(Math.abs((boxA?.y || 0) - (boxB?.y || 0))).toBeLessThan(2)
    expect((boxC?.y || 0) - (boxA?.y || 0)).toBeGreaterThan(40)
    await assertNoHorizontalOverflow(page)

    // Mobile (390x844) Bottom Nav & Bottom Sheet check
    await page.setViewportSize({ width: 390, height: 844 })
    await loginAs(page, TEST_USERS.john)
    await page.addStyleTag({
      content: "nextjs-portal { pointer-events: none !important; opacity: 0 !important; }",
    })
    await assertNoHorizontalOverflow(page)

    const mobileNav = page.getByRole("navigation", { name: "Mobile Navigation" })
    await expect(mobileNav).toBeVisible()

    await mobileNav.getByRole("link", { name: "Groups" }).click()
    await page.waitForURL("**/groups")
    await assertNoHorizontalOverflow(page)

    await mobileNav.getByRole("link", { name: "Friends" }).click()
    await page.waitForURL("**/friends")
    await assertNoHorizontalOverflow(page)

    await mobileNav.getByRole("link", { name: "Activity" }).click()
    await page.waitForURL("**/activity")
    await assertNoHorizontalOverflow(page)

    await page.getByTitle("My Account").click()
    await page.waitForURL("**/profile")
    await assertNoHorizontalOverflow(page)

    await mobileNav.getByRole("link", { name: "Dashboard" }).click()
    await page.waitForURL("**/")

    // Cleanup direct expense
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.getByRole("button", { name: new RegExp(directDesc, "i") }).click()
    await page.getByRole("button", { name: "Delete" }).click()
    await expect(page.getByText(directDesc)).toBeHidden()

    diag.assertClean()
  })

  test("Streamlined inline Add Friend + Expense flow from Dashboard Add Expense modal", async ({ page }) => {
    const diag = attachDiagnostics(page)
    const inlineDesc = `Inline Friend Split ${Date.now().toString().slice(-4)}`

    await loginAs(page, TEST_USERS.john)

    // Ensure Priya Sharma is not currently in John's friends list
    await page.getByRole("link", { name: "Friends" }).first().click()
    await page.waitForURL("**/friends")
    const removePriyaBtn = page.getByTitle(`Remove ${TEST_USERS.priya.fullName}`)
    if (await removePriyaBtn.isVisible().catch(() => false)) {
      await removePriyaBtn.click()
      await expect(page.getByText(TEST_USERS.priya.fullName)).toBeHidden()
    }

    // Open Add Expense from Dashboard -> Friend -> Add new friend inline
    await page.getByRole("link", { name: "Dashboard" }).first().click()
    await page.waitForURL("**/")
    await page
      .getByRole("button", { name: /Add Expense/i })
      .first()
      .click()
    const expDialog = page.getByRole("dialog", { name: "Add an expense" })

    await expDialog.getByRole("button", { name: /Friend \(/i }).click()

    const addNewFriendBtn = expDialog.getByRole("button", { name: /Add new friend/i })
    if (await addNewFriendBtn.isVisible().catch(() => false)) {
      await addNewFriendBtn.click()
    }

    const pickerInput = expDialog.getByPlaceholder("Search by name, @username, or email")
    await pickerInput.fill(TEST_USERS.priya.username)
    const priyaOption = expDialog.getByRole("button", { name: new RegExp(TEST_USERS.priya.fullName, "i") }).first()
    await expect(priyaOption).toBeVisible()
    await priyaOption.click()

    // Dialog remains open with Priya selected cleanly in Friend dropdown
    await expect(expDialog.locator("#expense-friend-select")).toContainText(TEST_USERS.priya.fullName)

    await expDialog.getByLabel("Description").fill(inlineDesc)
    await expDialog.getByLabel("Amount", { exact: true }).fill("24")
    await expDialog.getByRole("button", { name: "Save Expense" }).click()
    await expect(expDialog).toBeHidden()
    await expect(page.getByText(inlineDesc)).toBeVisible()

    // Verify Priya was connected as a friend, then cleanup expense and friendship
    await page.getByRole("button", { name: new RegExp(inlineDesc, "i") }).click()
    await page.getByRole("button", { name: "Delete" }).click()
    await expect(page.getByText(inlineDesc)).toBeHidden()

    await page.getByRole("link", { name: "Friends" }).first().click()
    await page.waitForURL("**/friends")
    await expect(page.getByText(TEST_USERS.priya.fullName).first()).toBeVisible()
    await page.getByTitle(`Remove ${TEST_USERS.priya.fullName}`).click()
    await expect(page.getByText(TEST_USERS.priya.fullName)).toBeHidden()

    diag.assertClean()
  })
})
