import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileUp,
  LineChart,
  PackageSearch,
  ShieldCheck,
  Sparkles,
  Store,
  Upload,
  Users,
} from "lucide-react";
import Link from "next/link";

import styles from "./page.module.css";

const problemCards = [
  {
    number: "01",
    title: "System stock is not always shelf stock",
    text: "A positive on-hand balance can hide a shelf gap, a backroom delay, or a recording mismatch.",
  },
  {
    number: "02",
    title: "Manual checks do not scale",
    text: "Store teams need a reason to look, not another exhaustive list of every SKU in the building.",
  },
  {
    number: "03",
    title: "Prioritised checks recover attention",
    text: "Focused, explainable tasks help staff put limited time where the signals are strongest.",
  },
];

const workflowSteps = [
  {
    icon: Upload,
    title: "Upload inventory and sales data",
    text: "Use the bundled demo or validate your own CSV files locally in the browser.",
  },
  {
    icon: LineChart,
    title: "Detect unusual stock-and-sales patterns",
    text: "Compare demand history, sales gaps, reported stock, and ledger movements.",
  },
  {
    icon: ClipboardCheck,
    title: "Recommend a human store action",
    text: "Turn each explainable exception into a focused count, backroom, or receipt check.",
  },
  {
    icon: CheckCircle2,
    title: "Confirm outcome and update task status",
    text: "Keep the final observation and inventory decision with store staff.",
  },
];

const benefits = [
  {
    icon: BarChart3,
    tone: "green",
    title: "Explainable risk scoring",
    text: "Every score is supported by readable signals such as sales gaps, demand history, and stock reconciliation.",
    label: "Clear evidence, not a black box",
  },
  {
    icon: PackageSearch,
    tone: "blue",
    title: "Basket intelligence with FP-Growth",
    text: "Surface products commonly purchased together to add useful context to the same shelf review.",
    label: "Association, never causation",
  },
  {
    icon: Users,
    tone: "amber",
    title: "Human-in-the-loop verification",
    text: "Recommendations remain proposed actions until a staff member checks the physical situation.",
    label: "People make the final call",
  },
  {
    icon: ShieldCheck,
    tone: "purple",
    title: "Zero-cost static deployment",
    text: "Run as a static application with bundled demo data and no paid API, backend, or database.",
    label: "Simple to inspect and deploy",
  },
];

export default function HomePage() {
  return (
    <main className={styles.page}>
      <nav className={styles.nav} aria-label="Primary navigation">
        <div className={styles.navInner}>
          <Link className={styles.brand} href="/" aria-label="ShelfSignal home">
            <span className={styles.logoMark} aria-hidden="true">
              <Store size={19} strokeWidth={2.2} />
              <span className={styles.logoPulse} />
            </span>
            <span>ShelfSignal</span>
          </Link>

          <div className={styles.navLinks}>
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/exceptions">Exceptions</Link>
            <Link href="/methodology">Methodology</Link>
          </div>

          <Link className={styles.navCta} href="/data-upload">
            Open Demo Dashboard
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </nav>

      <section className={styles.hero} aria-labelledby="hero-heading">
        <div className={styles.heroGlowOne} aria-hidden="true" />
        <div className={styles.heroGlowTwo} aria-hidden="true" />
        <div className={styles.heroGrid}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              <span aria-hidden="true">
                <Sparkles size={14} />
              </span>
              Inventory exception intelligence
            </p>
            <h1 id="hero-heading">
              Know which shelves need attention{" "}
              <span>before sales disappear.</span>
            </h1>
            <p className={styles.heroText}>
              ShelfSignal analyses sales and inventory signals to surface likely
              stock discrepancies, recommend focused store checks, and keep
              final inventory decisions with human staff.
            </p>
            <div className={styles.heroActions}>
              <Link className={styles.primaryButton} href="/data-upload">
                Explore Demo
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link className={styles.secondaryButton} href="#how-it-works">
                How It Works
                <span aria-hidden="true">↓</span>
              </Link>
            </div>
            <p className={styles.trustLine}>
              <ShieldCheck size={15} aria-hidden="true" />
              No paid APIs <span>·</span> No live customer data <span>·</span>{" "}
              Human verification required
            </p>
          </div>

          <div
            className={styles.heroVisual}
            aria-label="Preview of a ShelfSignal inventory exception"
          >
            <div className={styles.visualFrame}>
              <div className={styles.visualTopbar}>
                <div className={styles.visualBrand}>
                  <span className={styles.miniLogo}>
                    <Store size={13} />
                  </span>
                  <span>Exception workspace</span>
                </div>
                <div className={styles.liveBadge}>
                  <span />
                  Demo data
                </div>
              </div>

              <div className={styles.visualBody}>
                <article className={`${styles.alertCard} ${styles.floatOne}`}>
                  <div className={styles.cardHeader}>
                    <span
                      className={styles.riskBadge}
                      title="Risk score is a 0–100 explainable score based on sales gaps, demand, reported stock, and reconciliation signals."
                    >
                      <AlertTriangle size={13} aria-hidden="true" />
                      High risk · 82
                    </span>
                    <span className={styles.cardMeta}>SKU 1048</span>
                  </div>
                  <div className={styles.alertTitleRow}>
                    <span className={styles.alertIcon}>
                      <PackageSearch size={20} aria-hidden="true" />
                    </span>
                    <div>
                      <p>Likely Inventory Discrepancy</p>
                      <span>Downtown Store · Beverages</span>
                    </div>
                  </div>
                  <div className={styles.metrics}>
                    <div>
                      <span>System stock</span>
                      <strong>18</strong>
                    </div>
                    <div>
                      <span>No sales for</span>
                      <strong>8 days</strong>
                    </div>
                    <div>
                      <span>Usual velocity</span>
                      <strong>4.2/day</strong>
                    </div>
                  </div>
                </article>

                <div className={styles.visualColumns}>
                  <article className={`${styles.actionCard} ${styles.floatTwo}`}>
                    <div className={styles.smallCardHeading}>
                      <span className={styles.actionIcon}>
                        <ClipboardCheck size={16} aria-hidden="true" />
                      </span>
                      <span>Recommended action</span>
                    </div>
                    <h2>Count shelf and verify physical availability</h2>
                    <div className={styles.taskMeta}>
                      <span>Priority 1</span>
                      <span>Awaiting count</span>
                    </div>
                    <div className={styles.assignee}>
                      <span>JM</span>
                      <p>
                        Assigned to store team
                        <small>Human confirmation required</small>
                      </p>
                      <Check size={15} aria-hidden="true" />
                    </div>
                  </article>

                  <article className={`${styles.trendCard} ${styles.floatThree}`}>
                    <div className={styles.smallCardHeading}>
                      <span>Sales signal</span>
                      <span className={styles.downSignal}>−100%</span>
                    </div>
                    <div
                      className={styles.sparkline}
                      role="img"
                      aria-label="Sales trend declines from typical activity to zero by today."
                    >
                      <svg viewBox="0 0 210 72" aria-hidden="true">
                        <title>
                          Sales trend declining to zero over eight days
                        </title>
                        <defs>
                          <linearGradient
                            id="sparkFill"
                            x1="0"
                            x2="0"
                            y1="0"
                            y2="1"
                          >
                            <stop offset="0%" stopColor="#21866a" stopOpacity=".24" />
                            <stop offset="100%" stopColor="#21866a" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        <path
                          className={styles.sparkArea}
                          d="M3 18 C18 20, 24 9, 39 16 S62 31, 78 23 S100 15, 115 35 S139 42, 154 56 S178 62, 207 63 L207 72 L3 72 Z"
                        />
                        <path
                          className={styles.sparkPath}
                          d="M3 18 C18 20, 24 9, 39 16 S62 31, 78 23 S100 15, 115 35 S139 42, 154 56 S178 62, 207 63"
                        />
                        <circle cx="207" cy="63" r="4" />
                      </svg>
                    </div>
                    <div className={styles.chartLabels}>
                      <span>14 days ago</span>
                      <span>Today</span>
                    </div>
                  </article>
                </div>

                <article className={`${styles.basketCard} ${styles.floatFour}`}>
                  <div className={styles.basketCopy}>
                    <span className={styles.basketIcon}>
                      <Eye size={16} aria-hidden="true" />
                    </span>
                    <div>
                      <p>Basket insight</p>
                      <span>Often purchased alongside this SKU</span>
                    </div>
                  </div>
                  <div className={styles.products}>
                    <span>
                      Biscuits{" "}
                      <small title="Lift compares observed co-purchase frequency with the frequency expected if the items were independent.">
                        1.5× lift
                      </small>
                    </span>
                    <span>
                      Sugar{" "}
                      <small title="Lift compares observed co-purchase frequency with the frequency expected if the items were independent.">
                        1.2× lift
                      </small>
                    </span>
                    <span>+2 related</span>
                  </div>
                </article>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.problemSection} aria-labelledby="problem-heading">
        <div className={styles.sectionIntro}>
          <p className={styles.sectionEyebrow}>The operational gap</p>
          <h2 id="problem-heading">Inventory data needs a sharper signal.</h2>
        </div>
        <div className={styles.problemGrid}>
          {problemCards.map((card) => (
            <article key={card.number} className={styles.problemCard}>
              <span>{card.number}</span>
              <h3>{card.title}</h3>
              <p>{card.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section
        className={styles.workflowSection}
        id="how-it-works"
        aria-labelledby="workflow-heading"
      >
        <div className={styles.sectionIntro}>
          <p className={styles.sectionEyebrow}>A focused workflow</p>
          <h2 id="workflow-heading">How ShelfSignal works</h2>
          <p>
            From validated data to a human-confirmed outcome, every step stays
            visible and reviewable.
          </p>
        </div>
        <div className={styles.workflowGrid}>
          {workflowSteps.map((step, index) => {
            const Icon = step.icon;
            return (
              <article className={styles.workflowCard} key={step.title}>
                <div className={styles.stepTop}>
                  <span className={styles.stepIcon}>
                    <Icon size={22} aria-hidden="true" />
                  </span>
                  <span className={styles.stepNumber}>0{index + 1}</span>
                </div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
                {index < workflowSteps.length - 1 && (
                  <ArrowRight
                    className={styles.stepArrow}
                    size={18}
                    aria-hidden="true"
                  />
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className={styles.benefitsSection} aria-labelledby="benefits-heading">
        <div className={styles.benefitsHeader}>
          <div>
            <p className={styles.sectionEyebrow}>Built for credible decisions</p>
            <h2 id="benefits-heading">Useful intelligence, with honest limits.</h2>
          </div>
          <p>
            ShelfSignal combines practical retail analytics with a deliberately
            human operating model.
          </p>
        </div>
        <div className={styles.benefitsGrid}>
          {benefits.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <article
                className={`${styles.benefitCard} ${styles[benefit.tone]}`}
                key={benefit.title}
              >
                <span className={styles.benefitIcon}>
                  <Icon size={22} aria-hidden="true" />
                </span>
                <h3>{benefit.title}</h3>
                <p>{benefit.text}</p>
                <span className={styles.benefitLabel}>
                  <Check size={14} aria-hidden="true" />
                  {benefit.label}
                </span>
              </article>
            );
          })}
        </div>
      </section>

      <section className={styles.scopeSection} aria-labelledby="scope-heading">
        <div className={styles.scopeIcon}>
          <ShieldCheck size={25} aria-hidden="true" />
        </div>
        <div>
          <p className={styles.sectionEyebrow}>Designed with clear boundaries</p>
          <h2 id="scope-heading">An honest scope</h2>
          <p>
            ShelfSignal is an exception-intelligence prototype. It does not
            replace ERP systems, automatically change stock records, detect
            theft, or monitor shelves through cameras.
          </p>
        </div>
        <Link href="/methodology">
          Read the methodology
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>

      <section className={styles.finalCta} aria-labelledby="cta-heading">
        <div className={styles.ctaGlow} aria-hidden="true" />
        <div className={styles.ctaContent}>
          <span className={styles.ctaIcon}>
            <FileUp size={20} aria-hidden="true" />
          </span>
          <p>Ready to explore the workflow?</p>
          <h2 id="cta-heading">Turn inventory data into focused store action.</h2>
          <Link className={styles.ctaButton} href="/data-upload">
            Launch the Demo
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <footer className={styles.footer}>
        <Link className={styles.brand} href="/" aria-label="ShelfSignal home">
          <span className={styles.logoMark} aria-hidden="true">
            <Store size={17} />
          </span>
          <span>ShelfSignal</span>
        </Link>
        <p>Explainable inventory intelligence. Human decisions.</p>
        <div>
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/methodology">Methodology</Link>
          <Link href="/data-upload">Demo</Link>
        </div>
      </footer>
    </main>
  );
}
