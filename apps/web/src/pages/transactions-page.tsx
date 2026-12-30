import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { EmptyState } from "../components/empty-state";
import { useAuth } from "../context/auth-context";
import { financeApi, groupsApi } from "../lib/api";
import type { GroupSummary, Transaction } from "../types/api";
import { formatMoney } from "../lib/format";
import {
  displayTransactionStatus,
  formatDateTime,
  signedTransactionAmount,
  statusPillClass,
  transactionStatusLabels,
  transactionTypeLabels,
} from "../lib/transactions";
import "../styles/brand.css";

const TRANSACTION_LIMIT = 1000;

const FILTER_TYPES = ["CONTRIBUTION", "LOAN_DISBURSEMENT", "LOAN_REPAYMENT", "FEE"] as const;

const filterTypeLabels: Record<string, string> = {
  CONTRIBUTION: "Contributions",
  LOAN_DISBURSEMENT: "Loans paid out",
  LOAN_REPAYMENT: "Repayments",
  FEE: "Fees",
};

export function TransactionsPage() {
  const { token, logout } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState("all");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!token) {
      return;
    }

    const activeToken = token;

    async function loadData() {
      try {
        const [groupList, transactionList] = await Promise.all([
          groupsApi.getMyGroups(activeToken),
          financeApi.getUserTransactions(activeToken, { limit: TRANSACTION_LIMIT }),
        ]);

        setGroups(groupList);
        setTransactions(transactionList);
      } catch (loadError) {
        const message =
          loadError instanceof Error ? loadError.message : "Failed to load transactions";
        setError(message);
        if (message.toLowerCase().includes("unauthorized")) {
          logout();
        }
      } finally {
        setIsLoading(false);
      }
    }

    void loadData();
  }, [logout, token]);

  const filteredTransactions = useMemo(() => {
    const from = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const to = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;

    return transactions.filter((transaction) => {
      const occurred = new Date(transaction.occurredAt).getTime();
      const status = displayTransactionStatus(transaction);

      return (
        (selectedGroupId === "all" || transaction.wallet.groupId === selectedGroupId) &&
        (selectedType === "all" || transaction.type === selectedType) &&
        (selectedStatus === "all" || status === selectedStatus) &&
        (from === null || occurred >= from) &&
        (to === null || occurred <= to)
      );
    });
  }, [fromDate, selectedGroupId, selectedStatus, selectedType, toDate, transactions]);

  const totals = useMemo(() => {
    return filteredTransactions
      .filter((transaction) => transaction.status === "POSTED")
      .reduce(
        (acc, transaction) => {
          const value = signedTransactionAmount(transaction.type, transaction.amount);
          if (value >= 0) {
            acc.inflow += value;
          } else {
            acc.outflow += Math.abs(value);
          }
          return acc;
        },
        { inflow: 0, outflow: 0 },
      );
  }, [filteredTransactions]);

  const hasFilters =
    selectedGroupId !== "all" ||
    selectedType !== "all" ||
    selectedStatus !== "all" ||
    Boolean(fromDate) ||
    Boolean(toDate);

  function clearFilters() {
    setSelectedGroupId("all");
    setSelectedType("all");
    setSelectedStatus("all");
    setFromDate("");
    setToDate("");
  }

  if (isLoading) {
    return <section className="panel panel-loading">Loading transaction history...</section>;
  }

  return (
    <section className="stack">
      <div className="page-hero">
        <h1>Transactions</h1>
        <p>Every shilling in and out of your group wallets, in plain view.</p>
      </div>

      <div className="panel">
        <div className="filter-bar">
          <label>
            Group
            <select value={selectedGroupId} onChange={(event) => setSelectedGroupId(event.target.value)}>
              <option value="all">All groups</option>
              {groups.map((group) => (
                <option key={group.group.id} value={group.group.id}>
                  {group.group.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Type
            <select value={selectedType} onChange={(event) => setSelectedType(event.target.value)}>
              <option value="all">All types</option>
              {FILTER_TYPES.map((value) => (
                <option key={value} value={value}>
                  {filterTypeLabels[value]}
                </option>
              ))}
            </select>
          </label>

          <label>
            Status
            <select value={selectedStatus} onChange={(event) => setSelectedStatus(event.target.value)}>
              <option value="all">Any status</option>
              <option value="POSTED">Posted</option>
              <option value="PENDING">Pending</option>
              <option value="REJECTED">Rejected</option>
              <option value="FAILED">Failed</option>
              <option value="REVERSED">Reversed</option>
            </select>
          </label>

          <label>
            From
            <input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setFromDate(event.target.value)} />
          </label>

          <label>
            To
            <input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setToDate(event.target.value)} />
          </label>
        </div>

        {hasFilters ? (
          <p>
            <button type="button" className="button button-secondary" onClick={clearFilters}>
              Clear filters
            </button>
          </p>
        ) : null}

        <div className="stat-chip-row" aria-label="Totals for the filtered posted transactions">
          <div className="stat-chip">
            <span>Money in (posted)</span>
            <strong>{formatMoney(totals.inflow)}</strong>
          </div>
          <div className="stat-chip">
            <span>Money out (posted)</span>
            <strong>{formatMoney(totals.outflow)}</strong>
          </div>
          <div className="stat-chip">
            <span>Showing</span>
            <strong>{filteredTransactions.length}</strong>
          </div>
        </div>

        {transactions.length >= TRANSACTION_LIMIT ? (
          <p className="muted-text">Showing your {TRANSACTION_LIMIT.toLocaleString("en-KE")} most recent transactions.</p>
        ) : null}

        {error ? <p className="error-text">{error}</p> : null}

        {!error && transactions.length === 0 ? (
          <EmptyState
            art="ledger"
            title="No transactions yet"
            description="Once you or your group record a contribution, it will appear here."
            actionLabel="Go to my groups"
            actionTo="/groups"
          />
        ) : null}

        {!error && transactions.length > 0 && filteredTransactions.length === 0 ? (
          <EmptyState
            art="ledger"
            compact
            title="Nothing matches these filters"
            description="Try a wider date range or clear the filters."
            actionLabel="Clear filters"
            onAction={clearFilters}
          />
        ) : null}

        {filteredTransactions.length > 0 ? (
          <ul className="transaction-list">
            {filteredTransactions.map((transaction) => {
              const signedAmount = signedTransactionAmount(transaction.type, transaction.amount);
              const isPositive = signedAmount >= 0;
              const groupName = transaction.wallet.group?.name ?? "Group wallet";
              const status = displayTransactionStatus(transaction);

              return (
                <li key={transaction.id} className="transaction-item">
                  <div className="transaction-meta">
                    <span className="transaction-type">
                      {isPositive ? "↓ " : "↑ "}
                      {transactionTypeLabels[transaction.type] ?? transaction.type}
                    </span>
                    <span className="muted-text">
                      {groupName} • {formatDateTime(transaction.occurredAt)}
                    </span>
                    <span className="muted-text">{transaction.description ?? "No description provided"}</span>
                  </div>

                  <div className="transaction-summary">
                    <span className={`transaction-amount ${isPositive ? "positive" : "negative"}`}>
                      {isPositive ? "+" : "-"}
                      {formatMoney(Math.abs(signedAmount), transaction.currency)}
                    </span>
                    <span className={`status-pill ${statusPillClass(status)}`}>
                      {transactionStatusLabels[status] ?? status}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <div className="panel">
        <Link className="text-link" to="/statement">Open monthly statement</Link>
      </div>
    </section>
  );
}
