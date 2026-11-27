import { test, expect } from "@playwright/test"
import { attachDiagnostics, loginAs, logout, TEST_USERS } from "./helpers"

test.describe("03 — Groups, Multi-Pill Invites, Tabs & Role Permissions", () => {
  test("Group validation, batch invites, tab stability, Make/Remove Admin, cross-user auth & sole-admin guard", async ({
    page,
  }) => {
    const diag = attachDiagnostics(page)
    const groupName = `QA Roles Trip ${Date.now().toString().slice(-5)}`

    await loginAs(page, TEST_USERS.john)
    await page.getByRole("link", { name: "Groups" }).first().click()
    await page.waitForURL("**/groups")

    // 1. Create Group validation & chip removal edge case
    await page
      .getByRole("button", { name: /Create Group/i })
      .first()
      .click()
    const createDialog = page.getByRole("dialog")

    // 1-char group name keeps Create Group disabled
    await createDialog.getByLabel("Group Name").fill("A")
    await expect(createDialog.getByRole("button", { name: "Create Group" })).toBeDisabled()

    await createDialog.getByLabel("Group Name").fill(groupName)
    await createDialog.getByLabel("Description (optional)").fill("Role & permission edge tests")

    const createSearch = createDialog.getByLabel(/Invite Members/i)
    await createSearch.fill(TEST_USERS.jane.username)
    await createDialog
      .getByRole("button", { name: /Jane Doe/i })
      .first()
      .click()
    await expect(createDialog.getByText(`@${TEST_USERS.jane.username}`)).toBeVisible()

    // Remove Jane chip, then re-add Jane + Emily
    await createDialog.getByRole("button", { name: "Remove Jane Doe" }).click()
    await expect(createDialog.getByText(`@${TEST_USERS.jane.username}`)).toBeHidden()

    await createSearch.fill(TEST_USERS.jane.username)
    await createDialog
      .getByRole("button", { name: /Jane Doe/i })
      .first()
      .click()
    await createSearch.fill(TEST_USERS.emily.username)
    await createDialog
      .getByRole("button", { name: /Emily Doe/i })
      .first()
      .click()

    await createDialog.getByRole("button", { name: "Create Group" }).click()
    await page.waitForURL("**/groups/**")
    const groupUrl = page.url()
    await expect(page.getByRole("heading", { name: groupName, exact: true })).toBeVisible()

    // 2. Tab switch stability check (no height jump, no white outline flash)
    const expensesTab = page.getByRole("tab", { name: /Expenses/i })
    const membersTab = page.getByRole("tab", { name: /Members/i })
    const box1 = await expensesTab.boundingBox()

    for (let i = 0; i < 2; i++) {
      await membersTab.click()
      await expect(membersTab).toHaveAttribute("data-state", "active")
      const box2 = await expensesTab.boundingBox()
      expect(Math.abs((box1?.height || 0) - (box2?.height || 0))).toBeLessThan(0.5)
      const outlineStyle = await membersTab.evaluate(el => getComputedStyle(el).outlineStyle)
      expect(outlineStyle).toBe("none")

      await expensesTab.click()
      await expect(expensesTab).toHaveAttribute("data-state", "active")
    }

    await membersTab.click()

    // 3. Batch multi-pill Invite Member (Michael Doe + Alex Mercer at once)
    await page.getByRole("button", { name: /Invite Member/i }).click()
    const inviteDialog = page.getByRole("dialog")
    const inviteSearch = inviteDialog.getByLabel(/Invite Members/i)

    await inviteSearch.fill(TEST_USERS.michael.username)
    await inviteDialog
      .getByRole("button", { name: /Michael Doe/i })
      .first()
      .click()
    await inviteSearch.fill(TEST_USERS.alex.username)
    await inviteDialog
      .getByRole("button", { name: /Alex Mercer/i })
      .first()
      .click()

    // Button label reflects multi-member count
    await inviteDialog.getByRole("button", { name: "Invite 2 Members" }).click()
    await expect(inviteDialog).toBeHidden()
    await expect(page.getByText(TEST_USERS.michael.fullName)).toBeVisible()
    await expect(page.getByText(TEST_USERS.alex.fullName)).toBeVisible()

    // 4. Duplicate invite error guard via manual identifier
    await page.getByRole("button", { name: /Invite Member/i }).click()
    const dupInvite = page.getByRole("dialog")
    await dupInvite.getByLabel(/Invite Members/i).fill(TEST_USERS.jane.username)
    await dupInvite.getByRole("button", { name: "Add to Group" }).click()
    await expect(dupInvite.getByRole("alert")).toContainText(/already members/i)
    await dupInvite.getByRole("button", { name: "Close" }).click()

    // 5. Make Admin -> verify persisted across reload -> Remove Admin -> Remove batch members
    await page.getByTitle("Make Emily Doe an admin").click()
    await expect(page.getByTitle("Remove admin access from Emily Doe")).toBeVisible()

    await page.reload()
    await page.getByRole("tab", { name: /Members/i }).click()
    await expect(page.getByTitle("Remove admin access from Emily Doe")).toBeVisible()

    await page.getByTitle("Remove admin access from Emily Doe").click()
    await expect(page.getByTitle("Make Emily Doe an admin")).toBeVisible()

    await page.getByTitle("Remove Michael Doe").click()
    await expect(page.getByText(TEST_USERS.michael.fullName)).toBeHidden()
    await page.getByTitle("Remove Alex Mercer").click()
    await expect(page.getByText(TEST_USERS.alex.fullName)).toBeHidden()

    // 6. Cross-user permission & 404/unauthorized guard (Jane Doe = non-admin member)
    await logout(page)
    await loginAs(page, TEST_USERS.jane)

    // Nonexistent / unauthorized group UUID renders friendly not-found card
    await page.goto("/groups/00000000-0000-0000-0000-000000000000")
    await expect(page.getByRole("heading", { name: "Group not found" })).toBeVisible()
    await page.getByRole("link", { name: /Back to Groups/i }).click()
    await page.waitForURL("**/groups")

    await page.goto(groupUrl)
    await expect(page.getByRole("heading", { name: groupName, exact: true })).toBeVisible()
    // Non-admin must NOT see Invite Member
    await expect(page.getByRole("button", { name: /Invite Member/i })).toHaveCount(0)

    await page.getByRole("tab", { name: /Members/i }).click()
    await expect(page.getByRole("button", { name: /Make Admin/i })).toHaveCount(0)
    await expect(page.getByRole("button", { name: /Remove Admin/i })).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Remove", exact: true })).toHaveCount(0)

    // Jane leaves group -> redirects to /groups and group disappears
    await page.getByTitle("Leave group").click()
    await page.waitForURL("**/groups")
    await expect(page.getByText(groupName)).toBeHidden()

    // 7. Sole-admin leave guard & final cleanup as John Doe
    await logout(page)
    await loginAs(page, TEST_USERS.john)
    await page.goto(groupUrl)
    await page.getByRole("tab", { name: /Members/i }).click()

    // John tries to leave while Emily is still a member -> blocked with alert
    await page.getByTitle("Leave group").click()
    await expect(page.getByRole("tabpanel").getByRole("alert")).toContainText(/sole admin/i)

    // John removes Emily, then leaves cleanly
    await page.getByTitle("Remove Emily Doe").click()
    await expect(page.getByText(TEST_USERS.emily.fullName)).toBeHidden()

    await page.getByTitle("Leave group").click()
    await page.waitForURL("**/groups")
    await expect(page.getByText(groupName)).toBeHidden()

    diag.assertClean()
  })
})
