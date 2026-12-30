import { Link } from "react-router";
import { AkibaLogo } from "../components/akiba-logo";
import { AppIcon } from "../components/app-icon";
import "../styles/landing.css";

const features = [
  {
    icon: "wallet" as const,
    title: "Verified contributions",
    body: "Members submit payments with an M-Pesa reference. Owners and admins review each one before it counts toward the group balance.",
  },
  {
    icon: "loan" as const,
    title: "A clear loan lifecycle",
    body: "Request, approve or reject with a reason, disburse, and record repayments. Every step is stored against the loan.",
  },
  {
    icon: "activity" as const,
    title: "Savings goals and schedules",
    body: "Set group targets, follow progress from confirmed contributions, and keep expected contribution schedules in one place.",
  },
  {
    icon: "shield" as const,
    title: "Role-based access",
    body: "Owners, admins and members each see and do only what their role allows. Members who leave lose access to group records.",
  },
  {
    icon: "transactions" as const,
    title: "Ledger and statements",
    body: "Review wallet movement across contributions, disbursements and repayments, and see your own statement at any time.",
  },
  {
    icon: "bell" as const,
    title: "Reminders and alerts",
    body: "Contribution reminders and group updates arrive as in-app notifications so nothing gets missed.",
  },
];

const steps = [
  { title: "Create or join a group", body: "Start a savings circle or join one with an invitation link." },
  { title: "Contribute and verify", body: "Submit payments; admins confirm them against the M-Pesa reference." },
  { title: "Lend and repay with a record", body: "Handle loan requests transparently, with every decision documented." },
];

export function LandingPage() {
  return (
    <div className="landing">
      <header className="landing-nav">
        <AkibaLogo variant="auth" />
        <nav className="landing-nav__actions" aria-label="Account">
          <Link to="/login" className="landing-link">Sign in</Link>
          <Link to="/register" className="button">Create account</Link>
        </nav>
      </header>

      <main>
        <section className="landing-hero" aria-labelledby="landing-title">
          <p className="eyebrow">Community savings, clearly tracked</p>
          <h1 id="landing-title">Run your savings group with trust and a transparent record.</h1>
          <p className="landing-hero__lead">
            Akiba is built for chamas and community savings circles that need accurate contribution
            records, member accountability, and a loan process everyone can follow.
          </p>
          <div className="landing-hero__actions">
            <Link to="/register" className="button">Get started</Link>
            <Link to="/login" className="button button-secondary">Sign in</Link>
          </div>
          <ul className="landing-hero__points" aria-label="Highlights">
            <li>Contributions verified before they count</li>
            <li>Loan decisions recorded with reasons</li>
            <li>Roles that protect group data</li>
          </ul>
        </section>

        <section className="landing-section" aria-labelledby="features-title">
          <h2 id="features-title">Everything a savings group needs to stay accountable</h2>
          <div className="landing-grid">
            {features.map((feature) => (
              <article key={feature.title} className="landing-card">
                <span className="landing-card__icon" aria-hidden="true">
                  <AppIcon name={feature.icon} size={20} />
                </span>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section landing-section--steps" aria-labelledby="steps-title">
          <h2 id="steps-title">How it works</h2>
          <ol className="landing-steps">
            {steps.map((step, index) => (
              <li key={step.title}>
                <span className="landing-steps__number" aria-hidden="true">{index + 1}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="landing-cta" aria-labelledby="cta-title">
          <h2 id="cta-title">Bring clarity to your group's money.</h2>
          <p>
            Akiba records and organises your group's activity. Payments are made outside the app,
            for example through M-Pesa, and confirmed by your group admins.
          </p>
          <Link to="/register" className="button">Create your account</Link>
        </section>
      </main>

      <footer className="landing-footer">
        <span>Akiba</span>
        <span>Group savings and lending records</span>
      </footer>
    </div>
  );
}
