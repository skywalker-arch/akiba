import type { Transaction, TransactionType } from "../types/api";

export const transactionTypeLabels: Record<string, string> = {
  DEPOSIT: "Deposit",
  WITHDRAWAL: "Withdrawal",
  TRANSFER_IN: "Transfer in",
  TRANSFER_OUT: "Transfer out",
  CONTRIBUTION: "Contribution",
  LOAN_DISBURSEMENT: "Loan paid out",
  LOAN_REPAYMENT: "Loan repayment",
  ADJUSTMENT: "Adjustment",
  FEE: "Fee",
  INTEREST: "Interest",
};

export const transactionStatusLabels: Record<string, string> = {
  PENDING: "Pending",
  POSTED: "Posted",
  FAILED: "Failed",
  REVERSED: "Reversed",
  REJECTED: "Rejected",
};

const OUTFLOW_TYPES = new Set<string>([
  "WITHDRAWAL",
  "TRANSFER_OUT",
  "FEE",
  "LOAN_DISBURSEMENT",
] satisfies TransactionType[]);

/**
 * Direction from the group wallet's point of view: money flowing out of the
 * wallet (withdrawals, fees, loan pay-outs) is negative.
 */
export function signedTransactionAmount(type: string, amount: number | string) {
  const value = Math.abs(Number(amount || 0));
  return OUTFLOW_TYPES.has(type) ? -value : value;
}

/**
 * The ledger status is PENDING/POSTED/FAILED/REVERSED. A contribution that a
 * group admin rejected keeps a REJECTED contribution status, which is the more
 * useful thing to show a member.
 */
export function displayTransactionStatus(transaction: Pick<Transaction, "status" | "contribution">) {
  if (transaction.contribution?.status === "REJECTED") {
    return "REJECTED";
  }
  return transaction.status;
}

export function statusPillClass(status: string) {
  switch (status) {
    case "POSTED":
      return "status-pill--positive";
    case "PENDING":
      return "status-pill--warning";
    case "FAILED":
    case "REJECTED":
    case "REVERSED":
      return "status-pill--negative";
    default:
      return "status-pill--neutral";
  }
}

export function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
