import { test, expect } from "@playwright/test"
import { attachDiagnostics, loginAs, TEST_USERS } from "./helpers"

test.describe("02 — Friends Flow (Success, Failure & Edge Cases)", () => {
  test("Search edge cases, self-add block, 1-click instant add, duplicate guard, and removal", async ({ page }) => {
    const diag = attachDiagnostics(page)

    await loginAs(page, TEST_USERS.john)
    await page.getByRole("link", { name: "Friends" }).first().click()
    await page.waitForURL("**/friends")
    await expect(page.getByRole("heading", { name: "Friends", exact: true })).toBeVisible()

    // Ensure Priya is not already present before test
    const existingPriyaRemove = page.getByTitle(`Remove ${TEST_USERS.priya.fullName}`)
    if (await existingPriyaRemove.isVisible().catch(() => false)) {
      await existingPriyaRemove.click()
      await expect(page.getByText(TEST_USERS.priya.fullName)).toBeHidden()
    }

    // Open Add Friend dialog
    await page
      .getByRole("button", { name: /Add Friend/i })
      .first()
      .click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()

    // Verify bottom footer buttons (Cancel / Add Friend) do NOT exist
    await expect(dialog.getByRole("button", { name: "Cancel" })).toHaveCount(0)

    const searchInput = dialog.getByLabel(/Friend/i)

    // Edge case 1: 1-character search does NOT trigger search dropdown
    await searchInput.fill("a")
    await expect(dialog.getByText(/No matching users found/i)).toBeHidden()

    // Edge case 2: Nonexistent query shows clean empty-search state
    await searchInput.fill("zzznonexistent999")
    await expect(dialog.getByText(/No matching users found/i)).toBeVisible()

    // Edge case 3: Submitting invalid manual identifier via Enter displays error alert
    await searchInput.press("Enter")
    await expect(dialog.getByRole("alert")).toContainText(/No Splitr user found/i)

    // Edge case 4: Trying to add yourself via exact username/email displays friendly error
    await searchInput.fill(TEST_USERS.john.email)
    await searchInput.press("Enter")
    await expect(dialog.getByRole("alert")).toContainText(/cannot add yourself as a friend/i)

    // Clear button works cleanly
    await dialog.getByRole("button", { name: "Clear search" }).click()
    await expect(searchInput).toHaveValue("")

    // Success: 1-click instant add Priya Sharma
    await searchInput.fill(TEST_USERS.priya.username)
    const priyaResult = dialog.getByRole("button", { name: new RegExp(TEST_USERS.priya.fullName, "i") }).first()
    await expect(priyaResult).toBeVisible()
    await priyaResult.click()

    await expect(dialog).toBeHidden()
    await expect(page.getByText(TEST_USERS.priya.fullName).first()).toBeVisible()

    // Edge case 5: Duplicate friend prevention (excluded from search + blocked on manual submit)
    await page
      .getByRole("button", { name: /Add Friend/i })
      .first()
      .click()
    const dupDialog = page.getByRole("dialog")
    const dupInput = dupDialog.getByLabel(/Friend/i)
    await dupInput.fill(TEST_USERS.priya.username)
    await expect(dupDialog.getByText(/No matching users found/i)).toBeVisible()
    await dupInput.press("Enter")
    await expect(dupDialog.getByRole("alert")).toContainText(/already connected/i)
    await dupDialog.getByRole("button", { name: "Close" }).click()

    // Success: Remove Priya Sharma and verify persistence across reload
    await page.getByTitle(`Remove ${TEST_USERS.priya.fullName}`).click()
    await expect(page.getByText(TEST_USERS.priya.fullName)).toBeHidden()
    await page.reload()
    await expect(page.getByText(TEST_USERS.priya.fullName)).toBeHidden()

    diag.assertClean()
  })
})
