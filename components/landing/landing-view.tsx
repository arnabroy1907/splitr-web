import Link from "next/link"
import Image from "next/image"
import {
  Split,
  DollarSign,
  PieChart,
  UserPlus,
  ArrowRight,
  UtensilsCrossed,
  CheckCircle2,
  Sparkles,
} from "lucide-react"
import { Button } from "@/components/ui/button/button"
import { Card, CardTitle, CardContent } from "@/components/ui/card/card"
import { Avatar } from "@/components/ui/avatar/avatar"
import { LandingNavbar } from "@/components/navigation/landing-navbar"
import styles from "./landing-view.module.css"

export function LandingView() {
  return (
    <div className={styles.pageWrapper}>
      {/* Fixed Frosted Navbar */}
      <LandingNavbar />

      {/* Atmospheric Aurora Gradient Mesh & Grid Pattern */}
      <div className={styles.gridPattern} aria-hidden="true" />
      <div className={styles.ambientGlowPrimary} aria-hidden="true" />
      <div className={styles.ambientGlowSecondary} aria-hidden="true" />

      {/* Full-Bleed Merged Hero Section */}
      <section className={styles.heroSection}>
        <div className={styles.heroInner}>
          {/* Left Column: Headline, Description & CTAs */}
          <div className={styles.heroBody}>
            <div className={styles.badgeRow}>
              <span className={styles.badge}>
                <Sparkles size={14} className={styles.badgeIcon} />
                <span>Next-Gen Expense Splitting</span>
              </span>
            </div>

            <h1 className={styles.heroTitle}>
              Effortless Expense Sharing with <span className={styles.brandGradient}>Splitr</span>
            </h1>

            <p className={styles.heroSubtitle}>
              Split bills, track balances, and settle debts among friends, roommates, and groups. No complex
              spreadsheets, no awkward reminders.
            </p>

            <div className={styles.heroCtas}>
              <Link href="/register">
                <Button variant="primary" size="lg">
                  <span>Get Started Free</span>
                  <ArrowRight size={18} />
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="outline" size="lg">
                  <span>Sign In</span>
                </Button>
              </Link>
            </div>
          </div>

          {/* Right Column: Floating Glassmorphic Splitr Product Preview */}
          <div className={styles.heroVisualWrapper}>
            <div className={styles.visualBackdropGlow} />

            <div className={styles.glassCard}>
              {/* Card Header: Expense Info */}
              <div className={styles.cardHeader}>
                <div className={styles.expenseInfo}>
                  <div className={styles.categoryIconWrap}>
                    <UtensilsCrossed size={18} className={styles.categoryIcon} />
                  </div>
                  <div className={styles.expenseMeta}>
                    <span className={styles.expenseTitle}>Dinner at Nobu</span>
                    <span className={styles.expenseDate}>Tokyo Trip Group • 4 people</span>
                  </div>
                </div>
                <div className={styles.expenseAmountCol}>
                  <span className={styles.amountLabel}>Total Bill</span>
                  <span className={styles.amountValue}>$180.00</span>
                </div>
              </div>

              {/* Participant Split Rows */}
              <div className={styles.splitsContainer}>
                <div className={styles.splitRow}>
                  <div className={styles.participantInfo}>
                    <Avatar fallbackText="You" size="sm" />
                    <div>
                      <span className={styles.participantName}>You (Megan)</span>
                      <span className={styles.participantTag}>Paid the bill</span>
                    </div>
                  </div>
                  <div className={styles.participantBalance}>
                    <span className={styles.balancePositive}>+ $135.00</span>
                  </div>
                </div>

                <div className={styles.splitRow}>
                  <div className={styles.participantInfo}>
                    <Avatar fallbackText="Sarah Chen" size="sm" />
                    <div>
                      <span className={styles.participantName}>Sarah Chen</span>
                      <span className={styles.participantSubtext}>Equal split (25%)</span>
                    </div>
                  </div>
                  <div className={styles.participantBalance}>
                    <span className={styles.balanceNegative}>- $45.00</span>
                  </div>
                </div>

                <div className={styles.splitRow}>
                  <div className={styles.participantInfo}>
                    <Avatar fallbackText="Alex Miller" size="sm" />
                    <div>
                      <span className={styles.participantName}>Alex Miller</span>
                      <span className={styles.participantSubtext}>Equal split (25%)</span>
                    </div>
                  </div>
                  <div className={styles.participantBalance}>
                    <span className={styles.balanceNegative}>- $45.00</span>
                  </div>
                </div>
              </div>

              {/* Card Footer: Debt Minimization Status */}
              <div className={styles.cardFooter}>
                <div className={styles.algorithmBadge}>
                  <CheckCircle2 size={14} className={styles.checkIcon} />
                  <span>Greedy debt simplified</span>
                </div>
                <span className={styles.settlePill}>Settle Up</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Page Features Content */}
      <main className={styles.main}>
        {/* Features Grid */}
        <section className={styles.featuresSection}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Built for frictionless sharing</h2>
            <p className={styles.sectionSubtitle}>Everything you need to track shared costs without the headache.</p>
          </div>

          <div className={styles.featuresGrid}>
            <Card className={styles.featureCard}>
              <CardContent>
                <div className={styles.featureIconWrap}>
                  <Split size={24} className={styles.featureIcon} />
                </div>
                <CardTitle className={styles.featureTitle}>Split Expenses</CardTitle>
                <p className={styles.featureDescription}>
                  Split bills equally, by exact dollar amounts, or by custom percentages with automatic cent remainder
                  rounding.
                </p>
              </CardContent>
            </Card>

            <Card className={styles.featureCard}>
              <CardContent>
                <div className={styles.featureIconWrap}>
                  <DollarSign size={24} className={styles.featureIcon} />
                </div>
                <CardTitle className={styles.featureTitle}>Track Payments</CardTitle>
                <p className={styles.featureDescription}>
                  See who paid, who owes what, and maintain a clear, unalterable ledger of every shared transaction.
                </p>
              </CardContent>
            </Card>

            <Card className={styles.featureCard}>
              <CardContent>
                <div className={styles.featureIconWrap}>
                  <PieChart size={24} className={styles.featureIcon} />
                </div>
                <CardTitle className={styles.featureTitle}>Simplified Debts</CardTitle>
                <p className={styles.featureDescription}>
                  Our greedy min-cash-flow algorithm eliminates circular debts, minimizing the total number of payments
                  to settle up.
                </p>
              </CardContent>
            </Card>

            <Card className={styles.featureCard}>
              <CardContent>
                <div className={styles.featureIconWrap}>
                  <UserPlus size={24} className={styles.featureIcon} />
                </div>
                <CardTitle className={styles.featureTitle}>Invite Members</CardTitle>
                <p className={styles.featureDescription}>
                  Easily add friends, family, or housemates to groups via email or unique username handles in seconds.
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Bottom CTA Banner */}
        <section className={styles.ctaBanner}>
          <h2 className={styles.ctaTitle}>Ready to start splitting?</h2>
          <p className={styles.ctaSubtitle}>
            Create your account in seconds and say goodbye to awkward bill calculations.
          </p>
          <Link href="/register">
            <Button variant="primary" size="lg">
              <span>Create Free Account</span>
              <ArrowRight size={18} />
            </Button>
          </Link>
        </section>
      </main>

      {/* Footer */}
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <Link href="/" className={styles.footerLogo}>
            <Image src="/logo.svg" alt="Splitr" width={22} height={22} />
            <span>Splitr</span>
          </Link>

          <div className={styles.footerDisclaimer}>
            <p>
              This is a personal pet project created to explore and experiment with various tech stacks, inspired by
              apps that address similar use cases.
            </p>
          </div>

          <div className={styles.footerRight}>
            <a
              href="https://www.linkedin.com/in/arnab-roy-1907/"
              target="_blank"
              rel="noopener noreferrer"
              className={styles.creatorLink}
              title="Connect with Arnab Roy on LinkedIn"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 490.732 490.732"
                width={15}
                height={15}
                fill="currentColor"
                className={styles.linkedinIcon}
                aria-hidden="true"
              >
                <path d="M472.366,0.003H18.36C8.219,0.003,0,8.222,0,18.363v454.005c0,10.143,8.219,18.361,18.36,18.361h454.012c10.142,0,18.36-8.219,18.36-18.361V18.363C490.727,8.222,482.507,0.003,472.366,0.003z M130.375,403.808c0,6.762-5.478,12.238-12.24,12.238H69.132c-6.756,0-12.24-5.477-12.24-12.238V189.625c0-6.763,5.484-12.24,12.24-12.24h49.003c6.762,0,12.24,5.477,12.24,12.24V403.808z M130.375,127.482c0,6.763-5.478,12.24-12.24,12.24H69.132c-6.756,0-12.24-5.478-12.24-12.24V83.969c0-6.763,5.484-12.24,12.24-12.24h49.003c6.762,0,12.24,5.477,12.24,12.24V127.482z M433.835,403.808c0,6.762-5.483,12.238-12.24,12.238h-49.003c-6.763,0-12.24-5.477-12.24-12.238v-90.436c0-29.988-1.566-49.383-4.712-58.189c-3.14-8.807-8.237-15.649-15.3-20.526c-7.062-4.884-15.558-7.32-25.496-7.32c-12.729,0-24.149,3.488-34.26,10.459c-10.11,6.977-17.038,16.211-20.79,27.717c-3.745,11.506-5.618,32.779-5.618,63.807v74.488c0,6.762-5.483,12.238-12.24,12.238h-49.003c-6.756,0-12.24-5.477-12.24-12.238V189.625c0-6.763,5.483-12.24,12.24-12.24h43.771c6.763,0,12.24,5.477,12.24,12.24v16.316c0,6.763,3.312,7.852,7.858,2.852c22.864-25.123,50.753-37.687,83.673-37.687c16.212,0,31.028,2.919,44.455,8.758c13.422,5.838,23.58,13.292,30.466,22.356c6.885,9.063,11.683,19.351,14.382,30.857c2.699,11.505,4.058,27.98,4.058,49.426V403.808L433.835,403.808z" />
              </svg>
              <span>Arnab Roy</span>
            </a>
            <p className={styles.copyrightText}>© 2026 Splitr. All rights reserved</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
