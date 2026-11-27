import { test, expect } from "@playwright/test"
import { attachDiagnostics, loginAs, TEST_USERS } from "./helpers"

test.describe("06 — My Account (/profile), Preferred Currency & Fixed Navbar", () => {
  test("My Account nav, profile validation, preferred currency propagates to Add Expense & clean restore", async ({
    page,
  }) => {
    const diag = attachDiagnostics(page)

    await loginAs(page, TEST_USERS.john)

    // 1. Header My Account link navigates to /profile
    await page.getByTitle("My Account").click()
    await page.waitForURL("**/profile")
    await expect(page.getByRole("heading", { name: "My Account", exact: true })).toBeVisible()
    await expect(page.getByLabel("Email address")).toBeDisabled()

    // 2. Client validation guard on short Full Name
    const nameInput = page.locator("#profile-full-name")
    const cityInput = page.locator("#profile-city")
    const occInput = page.locator("#profile-occupation")
    const bioInput = page.locator("#profile-bio")

    await nameInput.fill("A")
    await page.getByRole("button", { name: "Save Profile" }).click()
    await expect(page.getByRole("alert").filter({ hasText: /at least 2 characters/i })).toBeVisible()

    // 3. Update profile details + Preferred Currency -> EUR
    await nameInput.fill(TEST_USERS.john.fullName)
    await cityInput.fill("Berlin")
    await occInput.fill("Systems Engineer")
    await bioInput.fill("Testing preferred currency default.")

    await page.locator("#profile-currency").click()
    await page.getByRole("option", { name: /^EUR\b/i }).click()
    await page.getByRole("button", { name: "Save Profile" }).click()
    await expect(page.getByText("Profile updated successfully.")).toBeVisible()

    // Verify persistence across reload
    await page.reload()
    await expect(page.locator("#profile-city")).toHaveValue("Berlin")
    await expect(page.locator("#profile-occupation")).toHaveValue("Systems Engineer")
    await expect(page.locator("#profile-bio")).toHaveValue("Testing preferred currency default.")
    await expect(page.locator("#profile-currency")).toContainText("EUR")

    // 4. Add Expense dialog defaults to user's updated preferred currency (EUR)
    await page.getByRole("link", { name: "Dashboard" }).first().click()
    await page.waitForURL("**/")
    await page
      .getByRole("button", { name: /Add Expense/i })
      .first()
      .click()
    const expDialog = page.getByRole("dialog", { name: "Add an expense" })
    await expect(expDialog.getByRole("button", { name: "Currency" })).toContainText("EUR")
    await expDialog.getByRole("button", { name: "Close" }).click()

    // 5. Security form password mismatch guard
    await page.getByTitle("My Account").click()
    await page.waitForURL("**/profile")
    await page.locator("#current-password").fill("Splitr7744$")
    await page.locator("#new-password").fill("ValidPass1$")
    await page.locator("#confirm-new-password").fill("MismatchPass1$")
    await page.getByRole("button", { name: "Update Password" }).click()
    await expect(page.getByRole("alert").filter({ hasText: /New passwords do not match/i })).toBeVisible()

    // 6. Restore John's clean metadata & USD preferred currency
    await page.locator("#profile-city").fill("")
    await page.locator("#profile-occupation").fill("")
    await page.locator("#profile-bio").fill("")
    await page.locator("#profile-currency").click()
    await page.getByRole("option", { name: /^USD\b/i }).click()
    await page.getByRole("button", { name: "Save Profile" }).click()
    await expect(page.getByText("Profile updated successfully.")).toBeVisible()

    diag.assertClean()
  })

  test("Fixed top navbar stays pinned at top when scrolling long Activity timeline", async ({ page }) => {
    const diag = attachDiagnostics(page)

    await loginAs(page, TEST_USERS.hannah)
    await page.getByRole("link", { name: "Activity" }).first().click()
    await page.waitForURL("**/activity")
    await expect(page.locator('[class*="itemCard"]').first()).toBeVisible()

    // Ensure scrollable height by loading another page if available
    const loadMoreBtn = page.getByRole("button", { name: "Load more activity" })
    if (await loadMoreBtn.isVisible().catch(() => false)) {
      await loadMoreBtn.click()
      await expect.poll(async () => await page.locator('[class*="itemCard"]').count()).toBeGreaterThan(15)
    }

    const header = page.locator("header").first()
    const boxBefore = await header.boundingBox()
    expect(Math.abs(boxBefore?.y || 0)).toBeLessThan(2)

    await page.evaluate(() => window.scrollTo(0, 900))
    await page.waitForTimeout(100)

    const scrollY = await page.evaluate(() => window.scrollY)
    expect(scrollY).toBeGreaterThan(200)

    const boxAfter = await header.boundingBox()
    expect(Math.abs(boxAfter?.y || 0)).toBeLessThan(2)

    diag.assertClean()
  })
})
