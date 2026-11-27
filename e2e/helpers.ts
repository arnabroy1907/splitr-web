import { expect, Page } from "@playwright/test"

export const TEST_PASSWORD = "Splitr7744$"

export const TEST_USERS = {
  john: {
    email: "splitr_john_doe@maildrop.cc",
    firstName: "John",
    fullName: "John Doe",
    username: "splitr_john_doe",
  },
  jane: {
    email: "splitr_jane_doe@maildrop.cc",
    firstName: "Jane",
    fullName: "Jane Doe",
    username: "splitr_jane_doe",
  },
  alex: {
    email: "splitr_alex_mercer@maildrop.cc",
    firstName: "Alex",
    fullName: "Alex Mercer",
    username: "splitr_alex_mercer",
  },
  priya: {
    email: "splitr_priya_sharma@maildrop.cc",
    firstName: "Priya",
    fullName: "Priya Sharma",
    username: "splitr_priya_sharma",
  },
  emily: {
    fullName: "Emily Doe",
    username: "emily_doe",
  },
  michael: {
    fullName: "Michael Doe",
    username: "michael_doe",
  },
  hannah: {
    email: "hannah.miller@dummymail.com",
    firstName: "Hannah",
    fullName: "Hannah Miller",
    username: "hannah_miller",
  },
} as const

export function attachDiagnostics(page: Page) {
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  const serverErrors: string[] = []

  page.on("console", msg => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text())
    }
  })
  page.on("pageerror", err => {
    pageErrors.push(err.message)
  })
  page.on("response", res => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`)
    }
  })

  return {
    assertClean: () => {
      expect(consoleErrors, `Console errors: ${consoleErrors.join(" | ")}`).toEqual([])
      expect(pageErrors, `Uncaught page errors: ${pageErrors.join(" | ")}`).toEqual([])
      expect(serverErrors, `5xx responses: ${serverErrors.join(" | ")}`).toEqual([])
    },
  }
}

export async function loginAs(page: Page, user: { email: string; firstName: string }) {
  await page.goto("/login")
  await page.getByLabel("Email address").fill(user.email)
  await page.getByRole("textbox", { name: "Password" }).fill(TEST_PASSWORD)
  await page.getByRole("button", { name: "Sign In" }).click()
  await page.waitForURL("**/")
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Hello, ${user.firstName}!`)
}

export async function logout(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(page.getByRole("heading", { name: /Effortless Expense Sharing with/i })).toBeVisible()
}

export async function assertNoHorizontalOverflow(page: Page) {
  const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(hasOverflow, `Horizontal overflow detected at ${page.url()}`).toBe(false)
}
