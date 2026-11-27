import type { Metadata, Viewport } from "next"
import { Manrope } from "next/font/google"
import { AuthSessionProvider } from "@/components/auth/auth-session-provider"
import { ServiceWorkerRegistrar } from "@/components/pwa/service-worker-registrar"
import "./globals.css"

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
})

export const metadata: Metadata = {
  title: {
    default: "Splitr — Effortless Expense Sharing",
    template: "%s | Splitr",
  },
  description: "Split expenses, track payments, and stay on top of your shared finances with friends and groups.",
  applicationName: "Splitr",
  icons: {
    icon: [
      { url: "/logo.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Splitr",
  },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0e0e10",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={manrope.variable} data-theme="dark" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <ServiceWorkerRegistrar />
        <AuthSessionProvider>{children}</AuthSessionProvider>
      </body>
    </html>
  )
}
