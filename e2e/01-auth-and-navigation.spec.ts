import { test, expect } from "@playwright/test"
import { attachDiagnostics, loginAs, logout, TEST_PASSWORD, TEST_USERS } from "./helpers"

test.describe("01 — Auth, Token Lifecycle, Route Protection & Landing", () => {
  test("Landing page, theme toggle, footer link, and unauthenticated route guards", async ({ page, request }) => {
    const diag = attachDiagnostics(page)

    // 1. Landing page at / when unauthenticated
    await page.goto("/")
    await expect(page.getByRole("heading", { name: /Effortless Expense Sharing with/i })).toBeVisible()

    // Verify footer creator LinkedIn link
    const linkedinLink = page.getByRole("link", { name: /Arnab Roy/i })
    await expect(linkedinLink).toHaveAttribute("href", "https://www.linkedin.com/in/arnab-roy-1907/")

    // Theme toggle dark -> light -> dark
    const html = page.locator("html")
    await expect(html).toHaveAttribute("data-theme", "dark")
    await page.getByRole("button", { name: /Switch to light mode/i }).click()
    await expect(html).toHaveAttribute("data-theme", "light")
    await page.getByRole("button", { name: /Switch to dark mode/i }).click()
    await expect(html).toHaveAttribute("data-theme", "dark")

    // 2. Unauthenticated route guards
    await page.goto("/dashboard")
    await expect(page).toHaveURL(/\/$/)

    await page.goto("/groups")
    await expect(page).toHaveURL(/\/login$/)

    await page.goto("/friends")
    await expect(page).toHaveURL(/\/login$/)

    await page.goto("/activity")
    await expect(page).toHaveURL(/\/login$/)

    await page.goto("/profile")
    await expect(page).toHaveURL(/\/login$/)

    // Unauthenticated API session & refresh checks
    const sessionRes = await request.get("/api/auth/session")
    expect(sessionRes.ok()).toBe(true)
    expect((await sessionRes.json()).authenticated).toBe(false)

    const refreshRes = await request.post("/api/auth/refresh")
    expect(refreshRes.status()).toBe(401)

    diag.assertClean()
  })

  test("Login failure cases, show/hide password, and Registration policy validation", async ({ page }) => {
    const diag = attachDiagnostics(page)

    // 1. Invalid login credentials stay on /login with alert banner
    await page.goto("/login")
    const passwordBox = page.getByRole("textbox", { name: "Password" })
    await page.getByLabel("Email address").fill(TEST_USERS.john.email)
    await passwordBox.fill("WrongPassword99$")

    // Eye toggle changes type password <-> text
    await expect(passwordBox).toHaveAttribute("type", "password")
    await page.getByRole("button", { name: "Show password" }).click()
    await expect(passwordBox).toHaveAttribute("type", "text")
    await page.getByRole("button", { name: "Hide password" }).click()
    await expect(passwordBox).toHaveAttribute("type", "password")

    await page.getByRole("button", { name: "Sign In" }).click()
    await expect(page.getByRole("alert")).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)

    // 2. Register page password policy & mismatch checks
    await page.getByRole("link", { name: "Sign up" }).click()
    await page.waitForURL("**/register")

    await page.getByLabel("Full Name").fill("Test User")
    await page.getByLabel("Email address").fill(TEST_USERS.john.email)

    const regPwd = page.getByRole("textbox", { name: "Password", exact: true })
    const regConfirm = page.getByRole("textbox", {
      name: "Confirm Password",
      exact: true,
    })
    const submitBtn = page.getByRole("button", { name: "Create Account" })

    // Weak password disables submit & shows Weak strength
    await regPwd.fill("abc")
    await expect(page.getByText("Weak")).toBeVisible()
    await expect(submitBtn).toBeDisabled()

    // Missing special char shows Good & disabled
    await regPwd.fill("Abcdef12")
    await expect(page.getByText("Good")).toBeVisible()
    await expect(submitBtn).toBeDisabled()

    // Strong password + mismatch shows mismatch error
    await regPwd.fill(TEST_PASSWORD)
    await expect(page.getByText("Strong")).toBeVisible()
    await regConfirm.fill("Mismatch1$")
    await expect(page.getByText("Passwords do not match")).toBeVisible()
    await expect(submitBtn).toBeDisabled()

    // Matching password enables submit, duplicate email returns clean error alert
    await regConfirm.fill(TEST_PASSWORD)
    await expect(page.getByText("Passwords match")).toBeVisible()
    await expect(submitBtn).toBeEnabled()
    await submitBtn.click()
    await expect(page.getByRole("alert")).toBeVisible()

    diag.assertClean()
  })

  test("Successful login, 3-token cookies, authenticated redirects, refresh & logout", async ({ page, context }) => {
    const diag = attachDiagnostics(page)

    await loginAs(page, TEST_USERS.john)
    await expect(page.getByText(`@${TEST_USERS.john.username}`)).toBeVisible()

    // Verify all 3 HttpOnly cookies exist
    const cookies = await context.cookies()
    const accessCookie = cookies.find(c => c.name === "splitr_access_token")
    const refreshCookie = cookies.find(c => c.name === "splitr_refresh_token")
    const idCookie = cookies.find(c => c.name === "splitr_id_token")

    expect(accessCookie?.httpOnly).toBe(true)
    expect(refreshCookie?.httpOnly).toBe(true)
    expect(idCookie?.httpOnly).toBe(true)

    // Authenticated user visiting /login, /register, or /dashboard redirects cleanly to /
    for (const route of ["/login", "/register", "/dashboard"]) {
      await page.goto(route)
      await expect(page).toHaveURL(/\/$/)
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Hello, John!")
    }

    // Session & Refresh endpoints succeed
    const sessionRes = await page.request.get("/api/auth/session")
    expect(sessionRes.ok()).toBe(true)
    const sessionJson = await sessionRes.json()
    expect(sessionJson.authenticated).toBe(true)
    expect(sessionJson.user.username).toBe(TEST_USERS.john.username)

    const refreshRes = await page.request.post("/api/auth/refresh")
    expect(refreshRes.ok()).toBe(true)
    expect((await refreshRes.json()).authenticated).toBe(true)

    // Reload preserves Dashboard at / without duplicate /api/auth/session request storms
    let reloadSessionCalls = 0
    const countSessionCall = (req: { url: () => string }) => {
      if (req.url().includes("/api/auth/session")) {
        reloadSessionCalls += 1
      }
    }
    page.on("request", countSessionCall)
    await page.reload()
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Hello, John!")
    await page.waitForTimeout(400)
    page.off("request", countSessionCall)
    expect(reloadSessionCalls).toBeLessThanOrEqual(1)

    // Logout clears all splitr_* cookies and shows Landing Page
    await logout(page)
    const afterLogoutCookies = await context.cookies()
    expect(afterLogoutCookies.some(c => c.name.startsWith("splitr_"))).toBe(false)

    diag.assertClean()
  })
})
