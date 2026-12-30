import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../context/auth-context";
import { usersApi } from "../lib/api";
import type { PersonalStatement } from "../types/api";
import { formatMoney } from "../lib/format";
import { EmptyState } from "../components/empty-state";
import {
  formatDateTime,
  signedTransactionAmount,
  statusPillClass,
  transactionStatusLabels,
  transactionTypeLabels,
} from "../lib/transactions";
import "../styles/brand.css";

export function StatementPage() {
  const { token, logout } = useAuth();
  const today = new Date();

  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());
  const [statement, setStatement] = useState<PersonalStatement | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadStatement(nextMonth: number, nextYear: number) {
    if (!token) {
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const result = await usersApi.getMyStatement(token, {
        month: nextMonth,
        year: nextYear,
      });
      setStatement(result);
    } catch (loadError) {
      const message =
        loadError instanceof Error ? loadError.message : "Failed to load statement";
      setError(message);
      if (message.toLowerCase().includes("unauthorized")) {
        logout();
      }
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadStatement(month, year);
  }, [month, year, token]);

  const months = useMemo(
    () =>
      Array.from({ length: 12 }, (_, index) => ({
        value: index + 1,
        label: new Date(2026, index, 1).toLocaleDateString("en-KE", {
          month: "long",
        }),
      })),
    [],
  );

  const currentYear = today.getFullYear();
  const years = [currentYear - 1, currentYear, currentYear + 1];
  const [shareMessage, setShareMessage] = useState<string | null>(null);

  const periodLabel = `${months[month - 1]?.label ?? ""} ${year}`;

  const summaryText = statement
    ? [
        `Akiba statement - ${periodLabel}`,
        `Posted contributions: ${formatMoney(statement.contributions.postedTotal)}`,
        `Loans paid out: ${formatMoney(statement.loans.disbursedTotal)}`,
        `Loan repaid: ${formatMoney(statement.loans.repaidTotal)}`,
        `Outstanding loan balance: ${formatMoney(statement.loans.outstandingTotal)}`,
      ].join("\n")
    : "";

  async function handleShare() {
    if (!summaryText) {
      return;
    }

    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: `Akiba statement - ${periodLabel}`, text: summaryText });
        return;
      }

      await navigator.clipboard.writeText(summaryText);
      setShareMessage("Summary copied. Paste it into WhatsApp or email.");
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === "AbortError") {
        return;
      }
      setShareMessage("Sharing is not available in this browser. Use Print / save as PDF instead.");
    }
  }

  const chartBars = statement
    ? [
        { label: "Posted", value: statement.contributions.postedTotal },
        { label: "Paid out", value: statement.loans.disbursedTotal },
        { label: "Repaid", value: statement.loans.repaidTotal },
        { label: "Owed", value: statement.loans.outstandingTotal },
      ]
    : [];
  const chartMax = Math.max(...chartBars.map((bar) => Number(bar.value) || 0), 0);

  return (
    <section className="stack">
      <div className="panel hero-panel hero-panel--compact">
        <div className="hero-content">
          <p className="eyebrow eyebrow--light">Personal financial statement</p>
          <h1>Member statement</h1>
          <p className="muted-text muted-text--light">
            Review your contributions, loans, repayments, and transaction ledger by period.
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="transaction-toolbar">
          <label>
            Month
            <select
              value={month}
              onChange={(event) => setMonth(Number(event.target.value))}
            >
              {months.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            Year
            <select
              value={year}
              onChange={(event) => setYear(Number(event.target.value))}
            >
              {years.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="inline-actions no-print">
          <button type="button" className="button" onClick={() => window.print()} disabled={!statement}>
            Print / save as PDF
          </button>
          <button type="button" className="button button-secondary" onClick={() => void handleShare()} disabled={!statement}>
            Share summary
          </button>
        </div>
        {shareMessage ? <p className="muted-text" role="status">{shareMessage}</p> : null}

        {isLoading ? <p className="muted-text">Loading statement...</p> : null}
        {error ? <p className="error-text">{error}</p> : null}

        {statement ? (
          <>
            <div className="kpi-grid">
              <div className="kpi-card">
                <span className="kpi-card__label">Submitted contributions</span>
                <p className="kpi-card__value">{formatMoney(statement.contributions.submittedTotal)}</p>
              </div>
              <div className="kpi-card">
                <span className="kpi-card__label">Posted contributions</span>
                <p className="kpi-card__value">{formatMoney(statement.contributions.postedTotal)}</p>
              </div>
              <div className="kpi-card">
                <span className="kpi-card__label">Pending contributions</span>
                <p className="kpi-card__value">{statement.contributions.pendingCount}</p>
              </div>
            </div>

            <div className="kpi-grid" style={{ marginTop: "0.8rem" }}>
              <div className="kpi-card">
                <span className="kpi-card__label">Loan disbursed total</span>
                <p className="kpi-card__value">{formatMoney(statement.loans.disbursedTotal)}</p>
              </div>
              <div className="kpi-card">
                <span className="kpi-card__label">Loan repaid this period</span>
                <p className="kpi-card__value">{formatMoney(statement.loans.repaidTotal)}</p>
              </div>
              <div className="kpi-card">
                <span className="kpi-card__label">Outstanding loan balance</span>
                <p className="kpi-card__value">{formatMoney(statement.loans.outstandingTotal)}</p>
              </div>
            </div>

            <div className="panel" style={{ marginTop: "0.8rem" }} aria-label="Summary chart">
              <div className="section-header">
                <h2>{periodLabel} at a glance</h2>
              </div>
              <div className="month-bars">
                {chartBars.map((bar) => (
                  <div key={bar.label} className="month-bars__item" title={`${bar.label}: ${formatMoney(bar.value)}`}>
                    <span
                      className="month-bars__bar"
                      style={{ height: `${chartMax > 0 ? Math.max((Number(bar.value) / chartMax) * 100, 3) : 3}%` }}
                    />
                    <span className="month-bars__label">{bar.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel" style={{ marginTop: "0.8rem" }}>
              <div className="section-header">
                <h2>My group memberships</h2>
                <span className="section-count">{statement.memberships.length}</span>
              </div>
              {statement.memberships.length === 0 ? (
                <p className="muted-text">No active memberships available for this period.</p>
              ) : (
                <ul className="list">
                  {statement.memberships.map((membership) => (
                    <li key={membership.id}>
                      <div>
                        <strong>{membership.group.name}</strong>
                        <p className="muted-text">Code: {membership.group.code}</p>
                      </div>
                      <Link to={`/groups/${membership.group.id}`} className="text-link">
                        Open group
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="panel" style={{ marginTop: "0.8rem" }}>
              <div className="section-header">
                <h2>Statement transactions</h2>
                <span className="section-count">{statement.transactions.length}</span>
              </div>

              {statement.transactions.length === 0 ? (
                <EmptyState
                  art="ledger"
                  compact
                  title="No transactions in this period"
                  description="Try another month or year to review your activity."
                />
              ) : (
                <ul className="transaction-list">
                  {statement.transactions.map((item) => {
                    const signed = signedTransactionAmount(item.type, item.amount);
                    const status = item.status;

                    return (
                      <li key={item.id} className="transaction-item">
                        <div className="transaction-meta">
                          <span className="transaction-type">{transactionTypeLabels[item.type] ?? item.type}</span>
                          <span className="muted-text">{item.group?.name ?? "Group wallet"}</span>
                          <span className="muted-text">{formatDateTime(item.occurredAt)}</span>
                          <span className="muted-text">{item.description ?? "No description"}</span>
                        </div>

                        <div className="transaction-summary">
                          <span className={`transaction-amount ${signed >= 0 ? "positive" : "negative"}`}>
                            {signed >= 0 ? "+" : "-"}
                            {formatMoney(Math.abs(signed), item.currency)}
                          </span>
                          <span className={`status-pill ${statusPillClass(status)}`}>
                            {transactionStatusLabels[status] ?? status}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
