import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { AppIcon } from "../components/app-icon";
import { useAuth } from "../context/auth-context";
import { useToast } from "../context/toast-context";
import { Avatar, GroupAvatar } from "../components/avatar";
import { EmptyState } from "../components/empty-state";
import { financeApi, groupsApi, notificationsApi, schedulesApi, usersApi } from "../lib/api";
import type {
  ContributionObligation,
  GroupSavingsGoal,
  GroupSummary,
  Transaction,
  UserProfile,
} from "../types/api";
import { describeDue, formatMoney } from "../lib/format";
import { statusPillClass, transactionStatusLabels } from "../lib/transactions";
import "../styles/brand.css";

type DashboardPayload = {
  me: UserProfile;
  myGroups: GroupSummary[];
  activity: Transaction[];
  activityFailed: boolean;
  managedGoals: Array<GroupSavingsGoal & { groupName: string; groupId: string }>;
  obligations: ContributionObligation[];
  goalsByGroup: Record<string, GroupSavingsGoal[]>;
  memberCounts: Record<string, number>;
};

// Totals are computed from the most recent transactions; the API caps this at 1000.
const TRANSACTION_LIMIT = 1000;

type PendingActionIcon = "review" | "clock" | "groups";
type CenterActionIcon = "plus" | "activity" | "profile" | "review";

function summarizeEvent(transaction: Transaction) {
  const contributionStatus = transaction.contribution?.status?.toUpperCase();

  if (transaction.type === "CONTRIBUTION") {
    if (transaction.status === "PENDING") {
      return "Contribution submitted";
    }

    if (contributionStatus === "REJECTED") {
      return "Contribution rejected";
    }

    if (contributionStatus === "APPROVED") {
      return "Contribution approved";
    }

    return "Contribution posted";
  }

  if (transaction.type === "LOAN_DISBURSEMENT") {
    return "Loan disbursement";
  }

  if (transaction.type === "LOAN_REPAYMENT") {
    return "Loan repayment";
  }

  return transaction.type.replaceAll("_", " ");
}

function deriveSignedAmount(transaction: Transaction) {
  if (
    transaction.type === "WITHDRAWAL" ||
    transaction.type === "TRANSFER_OUT" ||
    transaction.type === "FEE" ||
    transaction.type === "LOAN_DISBURSEMENT"
  ) {
    return -Math.abs(Number(transaction.amount || 0));
  }

  return Number(transaction.amount || 0);
}

export function DashboardPage() {
  const { token } = useAuth();
  const { show: showToast } = useToast();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [activityFailed, setActivityFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [managedGoals, setManagedGoals] = useState<Array<GroupSavingsGoal & { groupName: string; groupId: string }>>([]);
  const [obligations, setObligations] = useState<ContributionObligation[]>([]);
  const [goalsByGroup, setGoalsByGroup] = useState<Record<string, GroupSavingsGoal[]>>({});
  const [memberCounts, setMemberCounts] = useState<Record<string, number>>({});
  const [isMarkingAllNotifications, setIsMarkingAllNotifications] = useState(false);
  const [milestonePriorityFilter, setMilestonePriorityFilter] = useState<"ALL" | "CRITICAL" | "OVERDUE">("ALL");
  const [milestoneGroupFilter, setMilestoneGroupFilter] = useState<string>("ALL");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadDashboard = useCallback(async (currentToken: string): Promise<DashboardPayload> => {
    const [me, myGroups, activityResult, obligations] = await Promise.all([
      usersApi.getMe(currentToken),
      groupsApi.getMyGroups(currentToken),
      financeApi
        .getUserTransactions(currentToken, { limit: TRANSACTION_LIMIT })
        .then((items) => ({ items, failed: false }))
        .catch(() => ({ items: [] as Transaction[], failed: true })),
      Promise.all([
        schedulesApi.getMyObligations(currentToken, { status: "PENDING", limit: 50 }),
        schedulesApi.getMyObligations(currentToken, { status: "OVERDUE", limit: 50 }),
      ])
        .then(([pending, overdue]) => [...overdue, ...pending])
        .catch(() => [] as ContributionObligation[]),
    ]);
    const activity = activityResult.items;
    const activityFailed = activityResult.failed;

    const managedMemberships = myGroups.filter(
      (item) => item.status === "ACTIVE" && (item.role === "OWNER" || item.role === "ADMIN"),
    );

    const activeMemberships = myGroups.filter((item) => item.status === "ACTIVE");
    const snapshotMemberships = activeMemberships.slice(0, 12);

    const perGroup = await Promise.all(
      snapshotMemberships.map(async (membership) => {
        const [goals, details] = await Promise.all([
          groupsApi
            .getGroupGoals(currentToken, membership.group.id)
            .catch(() => [] as GroupSavingsGoal[]),
          groupsApi.getGroupById(currentToken, membership.group.id).catch(() => null),
        ]);

        return { membership, goals, memberCount: details?.memberCount };
      }),
    );

    const goalsByGroup: Record<string, GroupSavingsGoal[]> = {};
    const memberCounts: Record<string, number> = {};
    perGroup.forEach(({ membership, goals, memberCount }) => {
      goalsByGroup[membership.group.id] = goals;
      if (memberCount !== undefined) {
        memberCounts[membership.group.id] = memberCount;
      }
    });

    const managedIds = new Set(managedMemberships.map((item) => item.group.id));
    const managedGoals = perGroup
      .filter(({ membership }) => managedIds.has(membership.group.id))
      .flatMap(({ membership, goals }) =>
        goals.map((goal) => ({
          ...goal,
          groupName: membership.group.name,
          groupId: membership.group.id,
        })),
      );

    return { me, myGroups, activity, activityFailed, managedGoals, obligations, goalsByGroup, memberCounts };
  }, []);

  useEffect(() => {
    if (!token) {
      return;
    }

    const activeToken = token;

    let isMounted = true;

    async function hydrateDashboard() {
      setError(null);
      setIsLoading(true);

      try {
        const {
          me,
          myGroups,
          activity,
          activityFailed: didActivityFail,
          managedGoals: fetchedGoals,
          obligations: fetchedObligations,
          goalsByGroup: fetchedGoalsByGroup,
          memberCounts: fetchedMemberCounts,
        } = await loadDashboard(activeToken);

        if (!isMounted) {
          return;
        }

        setProfile(me);
        setGroups(myGroups);
        setTransactions(activity);
        setActivityFailed(didActivityFail);
        setManagedGoals(fetchedGoals);
        setObligations(fetchedObligations);
        setGoalsByGroup(fetchedGoalsByGroup);
        setMemberCounts(fetchedMemberCounts);
      } catch (loadError) {
        if (!isMounted) {
          return;
        }

        setError(loadError instanceof Error ? loadError.message : "Failed to load dashboard");
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void hydrateDashboard();

    return () => {
      isMounted = false;
    };
  }, [loadDashboard, token, reloadKey]);

  function handleRetry() {
    setReloadKey((current) => current + 1);
  }

  const summary = useMemo(() => {
    const activeMemberships = groups.filter((item) => item.status === "ACTIVE").length;
    const activeGroups = groups.filter((item) => item.status === "ACTIVE" && item.group.isActive).length;
    const leadershipCount = groups.filter(
      (item) => item.status === "ACTIVE" && item.role !== "MEMBER",
    ).length;

    const postedContributionTransactions = transactions.filter(
      (transaction) => transaction.type === "CONTRIBUTION" && transaction.status === "POSTED",
    );

    const postedContributionValue = postedContributionTransactions.reduce(
      (total, transaction) => total + Number(transaction.amount || 0),
      0,
    );

    const pendingContributionCount = transactions.filter(
      (transaction) => transaction.type === "CONTRIBUTION" && transaction.status === "PENDING",
    ).length;

    const disbursedLoanValue = transactions
      .filter((transaction) => transaction.type === "LOAN_DISBURSEMENT" && transaction.status === "POSTED")
      .reduce((total, transaction) => total + Math.abs(Number(transaction.amount || 0)), 0);

    const repaidLoanValue = transactions
      .filter((transaction) => transaction.type === "LOAN_REPAYMENT" && transaction.status === "POSTED")
      .reduce((total, transaction) => total + Math.abs(Number(transaction.amount || 0)), 0);

    const pendingFinancialEvents = transactions.filter((transaction) => transaction.status === "PENDING").length;

    const contributionsByGroup = postedContributionTransactions.reduce<Record<string, number>>((acc, item) => {
      const groupId = item.wallet.group?.id;
      if (!groupId) {
        return acc;
      }

      acc[groupId] = (acc[groupId] ?? 0) + Number(item.amount || 0);
      return acc;
    }, {});

    const pendingByGroup = transactions.reduce<Record<string, number>>((acc, item) => {
      const groupId = item.wallet.group?.id;
      if (!groupId || item.status !== "PENDING") {
        return acc;
      }

      acc[groupId] = (acc[groupId] ?? 0) + 1;
      return acc;
    }, {});

    const contributionSeries = Array.from({ length: 6 }, (_, index) => {
      const date = new Date();
      date.setMonth(date.getMonth() - (5 - index));

      const monthKey = `${date.getFullYear()}-${date.getMonth()}`;

      const value = postedContributionTransactions
        .filter((transaction) => {
          const txDate = new Date(transaction.occurredAt);
          return `${txDate.getFullYear()}-${txDate.getMonth()}` === monthKey;
        })
        .reduce((total, transaction) => total + Number(transaction.amount || 0), 0);

      return {
        key: monthKey,
        monthLabel: date.toLocaleDateString("en-KE", { month: "short" }),
        value,
      };
    });

    const now = new Date();
    const thisMonthKey = `${now.getFullYear()}-${now.getMonth()}`;
    const previousMonthDate = new Date(now.getFullYear(), now.getMonth() - 1);
    const previousMonthKey = `${previousMonthDate.getFullYear()}-${previousMonthDate.getMonth()}`;

    const currentMonthValue = contributionSeries.find((point) => point.key === thisMonthKey)?.value ?? 0;
    const previousMonthValue = contributionSeries.find((point) => point.key === previousMonthKey)?.value ?? 0;
    const monthlyDelta = currentMonthValue - previousMonthValue;
    const monthlyDeltaPercent = previousMonthValue > 0 ? (monthlyDelta / previousMonthValue) * 100 : currentMonthValue > 0 ? 100 : 0;

    return {
      activeMemberships,
      activeGroups,
      leadershipCount,
      postedContributionValue,
      pendingContributionCount,
      disbursedLoanValue,
      repaidLoanValue,
      pendingFinancialEvents,
      contributionsByGroup,
      pendingByGroup,
      contributionSeries,
      currentMonthValue,
      previousMonthValue,
      monthlyDelta,
      monthlyDeltaPercent,
    };
  }, [groups, transactions]);

  const groupedMemberships = useMemo(() => {
    return groups
      .map((membership) => ({
        membership,
        savingsValue: summary.contributionsByGroup[membership.group.id] ?? 0,
        pendingItems: summary.pendingByGroup[membership.group.id] ?? 0,
      }))
      .sort((left, right) => right.savingsValue - left.savingsValue);
  }, [groups, summary.contributionsByGroup, summary.pendingByGroup]);

  const maxSeriesValue = Math.max(...summary.contributionSeries.map((item) => item.value), 0);
  const isSavingsZero = summary.postedContributionValue === 0;
  const canManageGroups = summary.leadershipCount > 0;

  const goalHealth = useMemo(() => {
    const goalCount = managedGoals.length;
    const achievedGoals = managedGoals.filter((goal) => goal.status === "ACHIEVED").length;
    const overdueGoals = managedGoals.filter((goal) => goal.status === "OVERDUE").length;

    const allMilestones = managedGoals.flatMap((goal) =>
      goal.milestones.map((milestone) => ({
        ...milestone,
        goalName: goal.name,
        groupName: goal.groupName,
        groupId: goal.groupId,
      })),
    );

    const overdueMilestones = allMilestones.filter(
      (milestone) => !milestone.isCompleted && milestone.status === "OVERDUE",
    );

    const now = new Date();
    const soonThreshold = new Date();
    soonThreshold.setDate(soonThreshold.getDate() + 14);

    const atRiskMilestones = allMilestones
      .filter((milestone) => {
        if (milestone.isCompleted) {
          return false;
        }

        const dueDate = new Date(milestone.dueDate);
        return dueDate >= now && dueDate <= soonThreshold;
      })
      .sort((left, right) => new Date(left.dueDate).getTime() - new Date(right.dueDate).getTime());

    const prioritizedMilestones = [...overdueMilestones, ...atRiskMilestones]
      .map((milestone) => {
        const dueDate = new Date(milestone.dueDate);
        const daysUntilDue = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

        if (milestone.status === "OVERDUE" || daysUntilDue <= 3) {
          return {
            ...milestone,
            daysUntilDue,
            priority: 3,
            priorityLabel: "CRITICAL",
            priorityClass: "status-pill--negative",
          };
        }

        if (daysUntilDue <= 7) {
          return {
            ...milestone,
            daysUntilDue,
            priority: 2,
            priorityLabel: "HIGH",
            priorityClass: "status-pill--warning",
          };
        }

        return {
          ...milestone,
          daysUntilDue,
          priority: 1,
          priorityLabel: "WATCH",
          priorityClass: "status-pill--neutral",
        };
      })
      .sort((left, right) => {
        if (right.priority !== left.priority) {
          return right.priority - left.priority;
        }

        return new Date(left.dueDate).getTime() - new Date(right.dueDate).getTime();
      });

    const goalHealthSeries = Array.from({ length: 6 }, (_, index) => {
      const date = new Date();
      date.setMonth(date.getMonth() - (5 - index));

      const month = date.getMonth();
      const year = date.getFullYear();

      const goalsInMonth = managedGoals.filter((goal) => {
        const targetDate = new Date(goal.targetDate);
        return targetDate.getMonth() === month && targetDate.getFullYear() === year;
      });

      const achievedInMonth = goalsInMonth.filter((goal) => goal.status === "ACHIEVED").length;
      const completionRate = goalsInMonth.length > 0 ? (achievedInMonth / goalsInMonth.length) * 100 : 0;

      return {
        key: `${year}-${month}`,
        monthLabel: date.toLocaleDateString("en-KE", { month: "short" }),
        completionRate,
      };
    });

    return {
      goalCount,
      achievedGoals,
      overdueGoals,
      overdueMilestones,
      atRiskMilestones,
      prioritizedMilestones,
      goalHealthSeries,
    };
  }, [managedGoals]);

  const managerGroupFilterOptions = useMemo(() => {
    const map = new Map<string, string>();

    managedGoals.forEach((goal) => {
      if (!map.has(goal.groupId)) {
        map.set(goal.groupId, goal.groupName);
      }
    });

    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((left, right) => left.name.localeCompare(right.name));
  }, [managedGoals]);

  const filteredMilestones = useMemo(() => {
    const byPriority = goalHealth.prioritizedMilestones.filter((milestone) => {
      if (milestonePriorityFilter === "ALL") {
        return true;
      }

      if (milestonePriorityFilter === "OVERDUE") {
        return milestone.status === "OVERDUE";
      }

      return milestone.priorityLabel === milestonePriorityFilter;
    });

    if (milestoneGroupFilter === "ALL") {
      return byPriority;
    }

    return byPriority.filter((milestone) => milestone.groupId === milestoneGroupFilter);
  }, [goalHealth.prioritizedMilestones, milestoneGroupFilter, milestonePriorityFilter]);

  async function handleMarkAllNotificationsRead() {
    if (!token) {
      return;
    }

    setIsMarkingAllNotifications(true);

    try {
      await notificationsApi.markAllRead(token);
      showToast("All notifications marked as read.", "success");
    } catch (markError) {
      const message = markError instanceof Error ? markError.message : "Failed to mark notifications as read";
      showToast(message, "error");
    } finally {
      setIsMarkingAllNotifications(false);
    }
  }

  const pendingActions = useMemo(() => {
    const actions: Array<{ id: string; label: string; detail: string; to: string; icon: PendingActionIcon }> = [];

    if (canManageGroups && summary.pendingContributionCount > 0) {
      actions.push({
        id: "pending-contributions",
        label: "Review pending contributions",
        detail: `${summary.pendingContributionCount} contribution approvals are waiting for review in your groups.`,
        to: "/groups",
        icon: "review",
      });
    }

    if (summary.activeMemberships === 0) {
      actions.push({
        id: "join-group",
        label: "Create or join a savings group",
        detail: "You are not in an active group yet. Start one to begin tracking shared savings.",
        to: "/groups",
        icon: "groups",
      });
    }

    if (summary.pendingFinancialEvents > 0) {
      actions.push({
        id: "pending-events",
        label: "Track pending financial events",
        detail: `${summary.pendingFinancialEvents} transactions are still pending posting status.`,
        to: "/transactions",
        icon: "clock",
      });
    }

    if (actions.length === 0) {
      actions.push({
        id: "all-clear",
        label: "All clear — no pending approvals",
        detail: "Everything is up to date across your groups, wallets, and recent activity.",
        to: "/transactions",
        icon: "clock",
      });
    }

    return actions;
  }, [canManageGroups, summary.activeMemberships, summary.pendingContributionCount, summary.pendingFinancialEvents]);

  const actionCenter = useMemo(() => {
    const items: Array<{ id: string; title: string; detail: string; to: string; icon: CenterActionIcon }> = [
      {
        id: "open-transactions",
        title: "Open transaction ledger",
        detail: "Inspect wallet events, references, and posting statuses across groups.",
        to: "/transactions",
        icon: "activity",
      },
      {
        id: "maintain-profile",
        title: "Maintain account profile",
        detail: "Keep name, phone number, and contact details ready for group administration.",
        to: "/profile",
        icon: "profile",
      },
    ];

    if (summary.activeMemberships === 0) {
      items.unshift({
        id: "create-group",
        title: "Create a savings group",
        detail: "Start a new circle and invite members to launch contributions.",
        to: "/groups",
        icon: "plus",
      });
    } else {
      items.unshift({
        id: "manage-groups",
        title: "Open group workspaces",
        detail: "Access memberships, contribution records, and loan operations per group.",
        to: "/groups",
        icon: "plus",
      });
    }

    if (canManageGroups) {
      items.push({
        id: "review-queues",
        title: "Review approval queues",
        detail: "As an owner or admin, review pending contributions needing manager action.",
        to: "/groups",
        icon: "review",
      });
    }

    return items;
  }, [canManageGroups, summary.activeMemberships]);

  const recentActivity = transactions.slice(0, 8);

  const nextObligation = useMemo(() => {
    return [...obligations].sort(
      (left, right) => new Date(left.dueDate).getTime() - new Date(right.dueDate).getTime(),
    )[0];
  }, [obligations]);
  const overdueCount = obligations.filter((item) => item.status === "OVERDUE").length;
  const attentionCount = overdueCount + summary.pendingFinancialEvents;
  const activeMembershipList = groups.filter((item) => item.status === "ACTIVE");
  const firstGroupId = nextObligation?.schedule.group.id ?? activeMembershipList[0]?.group.id;
  const firstManagedGroupId = groups.find(
    (item) => item.status === "ACTIVE" && item.role !== "MEMBER",
  )?.group.id;
  const thisMonthKey = `${new Date().getFullYear()}-${new Date().getMonth()}`;
  const thisMonthByGroup = transactions.reduce<Record<string, number>>((acc, item) => {
    const groupId = item.wallet.group?.id;
    const date = new Date(item.occurredAt);
    if (
      groupId &&
      item.type === "CONTRIBUTION" &&
      item.status === "POSTED" &&
      `${date.getFullYear()}-${date.getMonth()}` === thisMonthKey
    ) {
      acc[groupId] = (acc[groupId] ?? 0) + Number(item.amount || 0);
    }
    return acc;
  }, {});
  const hasAnyGoal = Object.values(goalsByGroup).some((list) => list.length > 0);

  if (isLoading) {
    return (
      <section className="dashboard-page dashboard-page--loading" aria-busy="true" aria-live="polite">
        <div className="dashboard-skeleton dashboard-skeleton--hero" />
        <div className="dashboard-skeleton-grid">
          <div className="dashboard-skeleton" />
          <div className="dashboard-skeleton" />
          <div className="dashboard-skeleton" />
          <div className="dashboard-skeleton" />
        </div>
        <div className="dashboard-skeleton-layout">
          <div className="dashboard-skeleton dashboard-skeleton--tall" />
          <div className="dashboard-skeleton dashboard-skeleton--tall" />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="panel dashboard-error-panel" role="alert">
        <h2>Dashboard unavailable</h2>
        <p className="muted-text">{error}</p>
        <button type="button" className="button" onClick={handleRetry}>
          Reload dashboard
        </button>
      </section>
    );
  }

  return (
    <section className="dashboard-page">
      <header className="command-hero">
        <div>
          <p className="eyebrow eyebrow--light">Karibu{profile?.firstName ? `, ${profile.firstName}` : ""}</p>
          <h1>Your savings, together with your chama</h1>
          <p>
            {new Date().toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long" })}
            {summary.activeGroups > 0 ? " · Every contribution moves your group closer to its goal." : " · Start a group to begin saving together."}
          </p>
        </div>

        <div className="command-hero__stats" aria-label="Account summary">
          <div className="command-hero__stat">
            <span>Total posted savings</span>
            <strong>{formatMoney(summary.postedContributionValue)}</strong>
            <small>{summary.currentMonthValue > 0 ? `${formatMoney(summary.currentMonthValue)} this month` : "Across your group wallets"}</small>
          </div>
          <div className="command-hero__stat">
            <span>Active groups</span>
            <strong>{summary.activeGroups}</strong>
            <small>{summary.leadershipCount > 0 ? `You lead ${summary.leadershipCount}` : "Member"}</small>
          </div>
          <div className="command-hero__stat">
            <span>Pending actions</span>
            <strong>
              {attentionCount > 0 ? (
                <span className={`count-badge${overdueCount > 0 ? "" : " count-badge--amber"}`}>{attentionCount}</span>
              ) : (
                <span className="count-badge count-badge--ok">0</span>
              )}
            </strong>
            <small>{overdueCount > 0 ? `${overdueCount} overdue` : attentionCount > 0 ? "Waiting to be posted" : "All clear"}</small>
          </div>
          <div className="command-hero__stat">
            <span>Next contribution</span>
            <strong>{nextObligation ? formatMoney(nextObligation.expectedAmount, nextObligation.currency) : "None due"}</strong>
            <small>
              {nextObligation
                ? `${describeDue(nextObligation.dueDate)} · ${nextObligation.schedule.group.name}`
                : "No scheduled contributions"}
            </small>
          </div>
        </div>
      </header>

      <nav className="quick-actions" aria-label="Quick actions">
        <Link className="quick-action" to={firstGroupId ? `/groups/${firstGroupId}/contributions` : "/groups"}>
          <span className="quick-action__icon"><AppIcon name="wallet" size={18} /></span>
          <strong>Contribute now</strong>
          <span className="quick-action__hint">Record your savings for a group</span>
        </Link>
        <Link className="quick-action quick-action--terracotta" to={firstGroupId ? `/groups/${firstGroupId}` : "/groups"}>
          <span className="quick-action__icon"><AppIcon name="loan" size={18} /></span>
          <strong>Request a loan</strong>
          <span className="quick-action__hint">Apply from your group page</span>
        </Link>
        <Link className="quick-action quick-action--gold" to={firstManagedGroupId ? `/groups/${firstManagedGroupId}/members` : "/groups"}>
          <span className="quick-action__icon"><AppIcon name="members" size={18} /></span>
          <strong>Invite a member</strong>
          <span className="quick-action__hint">{firstManagedGroupId ? "Share a link or WhatsApp invite" : "Available to group admins"}</span>
        </Link>
        <Link className="quick-action quick-action--teal" to="/statement">
          <span className="quick-action__icon"><AppIcon name="transactions" size={18} /></span>
          <strong>View my statement</strong>
          <span className="quick-action__hint">Monthly summary, print or save</span>
        </Link>
      </nav>

      <section className="dashboard-overview" aria-label="Primary financial summary">
        {activityFailed ? (
          <p className="dashboard-notice dashboard-notice--warning" role="alert">
            Transaction history could not be loaded, so savings and loan totals below may show zero.{" "}
            <button type="button" className="text-link" onClick={handleRetry}>
              Try again
            </button>
          </p>
        ) : null}
        {!activityFailed && transactions.length >= TRANSACTION_LIMIT ? (
          <p className="dashboard-notice" role="status">
            Totals are based on your {TRANSACTION_LIMIT.toLocaleString("en-KE")} most recent transactions.
            Older activity is not included.
          </p>
        ) : null}
        <article className={`overview-main ${isSavingsZero ? "overview-main--zero" : ""}`} aria-label="Total savings value">
          <div className="overview-main__top">
            <span className="overview-main__label">Posted savings value</span>
            <AppIcon name="wallet" size={18} />
          </div>
          <p className={`overview-main__value ${isSavingsZero ? "overview-main__value--zero" : ""}`}>
            {formatMoney(summary.postedContributionValue)}
          </p>
          <div className="overview-main__trend" aria-label="Monthly contribution trend">
            {isSavingsZero ? (
              <span className="trend-indicator trend-indicator--neutral">No contributions yet</span>
            ) : (
              <>
                <span className={`trend-indicator ${summary.monthlyDelta >= 0 ? "trend-indicator--up" : "trend-indicator--down"}`}>
                  {summary.monthlyDelta >= 0 ? "↑" : "↓"} {formatMoney(Math.abs(summary.monthlyDelta))} vs last month
                </span>
                <span className="overview-main__trend-line">This month: {formatMoney(summary.currentMonthValue)}</span>
              </>
            )}
          </div>
          <p className="overview-main__meta">
            {isSavingsZero
              ? "Your savings timeline will start filling in as your first group contribution is posted."
              : "Total posted contributions across all your group wallets."}
          </p>

          <div className="mini-series" aria-label="Six-month contribution trend">
            {summary.contributionSeries.map((point) => {
              const height = maxSeriesValue > 0 ? Math.max((point.value / maxSeriesValue) * 100, 10) : 8;
              const isActive = point.value > 0;
              return (
                <div key={point.key} className="mini-series__item" title={`${point.monthLabel}: ${formatMoney(point.value)}`}>
                  <span
                    className={`mini-series__bar ${isActive ? "mini-series__bar--active" : "mini-series__bar--empty"}`}
                    style={{ height: `${height}%` }}
                  />
                  <span className="mini-series__label">{point.monthLabel}</span>
                </div>
              );
            })}
          </div>
        </article>

        <aside className="overview-attention" aria-label="Pending actions">
          <div className="section-header section-header--compact">
            <h2>Pending actions</h2>
          </div>

          <ul className="attention-list">
            {pendingActions.map((action) => (
              <li key={action.id}>
                <Link to={action.to} className="attention-item">
                  <span className="attention-item__icon" aria-hidden="true">
                    <AppIcon name={action.icon} size={16} />
                  </span>
                  <span className="attention-item__body">
                    <strong>{action.label}</strong>
                    <span>{action.detail}</span>
                  </span>
                  <AppIcon name="chevronRight" size={14} className="attention-item__chevron" />
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </section>

      <div className="dashboard-stat-grid" aria-label="Secondary statistics">
        <article className={`stat-card stat-card--primary ${summary.activeMemberships === 0 ? "stat-card--soft" : ""}`}>
          <div className="stat-card__header">
            <span>Memberships</span>
            <AppIcon name="members" size={16} />
          </div>
          <p className="stat-card__value">{summary.activeMemberships}</p>
          <p className="stat-card__meta">Active group memberships currently in your portfolio.</p>
        </article>

        <article className={`stat-card stat-card--primary ${summary.leadershipCount === 0 ? "stat-card--soft" : ""}`}>
          <div className="stat-card__header">
            <span>Leadership roles</span>
            <AppIcon name="shield" size={16} />
          </div>
          <p className="stat-card__value">{summary.leadershipCount}</p>
          <p className="stat-card__meta">Groups where you are owner or admin and can manage activity.</p>
        </article>

        <article className={`stat-card ${summary.disbursedLoanValue === 0 ? "stat-card--soft" : ""}`}>
          <div className="stat-card__header">
            <span>Loan disbursed</span>
            <AppIcon name="loan" size={16} />
          </div>
          <p className="stat-card__value">{formatMoney(summary.disbursedLoanValue)}</p>
          <p className="stat-card__meta">
            {summary.disbursedLoanValue === 0 ? "No disbursements recorded yet." : "Posted loan disbursements in your wallet history."}
          </p>
        </article>

        <article className={`stat-card ${summary.repaidLoanValue === 0 ? "stat-card--soft" : ""}`}>
          <div className="stat-card__header">
            <span>Loan repaid</span>
            <AppIcon name="activity" size={16} />
          </div>
          <p className="stat-card__value">{formatMoney(summary.repaidLoanValue)}</p>
          <p className="stat-card__meta">
            {summary.repaidLoanValue === 0 ? "No repayments have been posted yet." : "Posted repayments captured across your group activity."}
          </p>
        </article>
      </div>

      <div className="dashboard-main-grid">
        <section className="panel dashboard-groups-panel" aria-label="Group overview">
          <div className="section-header">
            <h2>Group workspaces</h2>
            <Link to="/groups" className="text-link">View all groups</Link>
          </div>

          {groupedMemberships.length === 0 ? (
            <EmptyState
              art="circle"
              title="Start your first chama, or accept an invitation"
              description="Create a group, invite the people you save with, and track every contribution openly."
              actionLabel="Create or join a group"
              actionTo="/groups"
            />
          ) : (
            <div className="group-card-grid">
              {groupedMemberships.slice(0, 6).map(({ membership, savingsValue, pendingItems }) => {
                const goals = (goalsByGroup[membership.group.id] ?? []).filter((goal) => !goal.isArchived);
                const goal = goals.find((item) => item.status !== "ACHIEVED") ?? goals[0];
                const due = obligations
                  .filter((item) => item.schedule.group.id === membership.group.id)
                  .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())[0];
                const progress = goal ? Math.min(Math.max(goal.progressPercent, 0), 100) : 0;

                return (
                  <article key={membership.membershipId} className="group-card">
                    <div className="group-card__head">
                      <GroupAvatar name={membership.group.name} />
                      <div>
                        <h3>{membership.group.name}</h3>
                        <p>
                          Code {membership.group.code}
                          {memberCounts[membership.group.id] !== undefined
                            ? ` · ${memberCounts[membership.group.id]} members`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="group-card__badges">
                      <span className="status-pill status-pill--neutral">{membership.role}</span>
                      {pendingItems > 0 ? (
                        <span className="status-pill status-pill--warning">{pendingItems} pending</span>
                      ) : null}
                    </div>

                    <div className="group-card__facts">
                      <div>
                        <span>This month</span>
                        <strong>{formatMoney(thisMonthByGroup[membership.group.id] ?? 0)}</strong>
                      </div>
                      <div>
                        <span>All time</span>
                        <strong>{formatMoney(savingsValue)}</strong>
                      </div>
                      <div>
                        <span>Next due</span>
                        <strong>{due ? describeDue(due.dueDate) : "Nothing due"}</strong>
                      </div>
                      <div>
                        <span>Amount</span>
                        <strong>{due ? formatMoney(due.expectedAmount, due.currency) : "—"}</strong>
                      </div>
                    </div>

                    {goal ? (
                      <div className="progress">
                        <span>
                          {goal.name} · {progress.toFixed(0)}% of {formatMoney(goal.targetAmount, goal.currency)}
                        </span>
                        <span className="progress__track">
                          <span className="progress__fill" style={{ width: `${progress}%` }} />
                        </span>
                      </div>
                    ) : (
                      <p className="muted-text">No savings goal yet.</p>
                    )}

                    <Link
                      to={`/groups/${membership.group.id}`}
                      className="button"
                      aria-label={`Open ${membership.group.name}`}
                    >
                      Open group
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className="panel dashboard-actions-panel" aria-label="Action center">
          <div className="section-header">
            <h2>Action center</h2>
          </div>

          <div className="action-grid">
            {actionCenter.map((action) => (
              <Link key={action.id} className="action-tile" to={action.to}>
                <span className="action-tile__icon" aria-hidden="true">
                  <AppIcon name={action.icon} size={16} />
                </span>
                <span className="action-tile__content">
                  <strong>{action.title}</strong>
                  <span>{action.detail}</span>
                </span>
                <AppIcon name="chevronRight" size={14} className="action-tile__chevron" />
              </Link>
            ))}
          </div>
        </aside>
      </div>

      {canManageGroups ? (
        <section className="panel" aria-label="Goal health for managed groups">
          <div className="section-header">
            <h2>Goal health</h2>
            <div className="inline-actions">
              <Link to="/groups" className="text-link">Manage group goals</Link>
              <Link to="/notifications?unread=true" className="text-link">Open unread alerts</Link>
              <button
                type="button"
                className="button button-secondary"
                onClick={handleMarkAllNotificationsRead}
                disabled={isMarkingAllNotifications}
              >
                {isMarkingAllNotifications ? "Clearing..." : "Mark alerts read"}
              </button>
            </div>
          </div>

          <div className="goal-health-filters" aria-label="Milestone risk filters">
            <div className="goal-health-filters__chips" role="group" aria-label="Priority filter">
              <button
                type="button"
                className={`button button-secondary ${milestonePriorityFilter === "ALL" ? "goal-health-filters__chip-active" : ""}`}
                onClick={() => setMilestonePriorityFilter("ALL")}
              >
                All risk
              </button>
              <button
                type="button"
                className={`button button-secondary ${milestonePriorityFilter === "CRITICAL" ? "goal-health-filters__chip-active" : ""}`}
                onClick={() => setMilestonePriorityFilter("CRITICAL")}
              >
                Critical
              </button>
              <button
                type="button"
                className={`button button-secondary ${milestonePriorityFilter === "OVERDUE" ? "goal-health-filters__chip-active" : ""}`}
                onClick={() => setMilestonePriorityFilter("OVERDUE")}
              >
                Overdue
              </button>
            </div>

            <label className="goal-health-filters__group-select">
              Group
              <select
                value={milestoneGroupFilter}
                onChange={(event) => setMilestoneGroupFilter(event.target.value)}
              >
                <option value="ALL">All managed groups</option>
                {managerGroupFilterOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="dashboard-stat-grid">
            <article className="stat-card">
              <div className="stat-card__header">
                <span>Managed goals</span>
                <AppIcon name="review" size={16} />
              </div>
              <p className="stat-card__value">{goalHealth.goalCount}</p>
              <p className="stat-card__meta">Total goals across groups where you are manager.</p>
            </article>

            <article className="stat-card">
              <div className="stat-card__header">
                <span>Achieved goals</span>
                <AppIcon name="activity" size={16} />
              </div>
              <p className="stat-card__value">{goalHealth.achievedGoals}</p>
              <p className="stat-card__meta">Goals that have reached their target amount.</p>
            </article>

            <article className="stat-card">
              <div className="stat-card__header">
                <span>Overdue goals</span>
                <AppIcon name="clock" size={16} />
              </div>
              <p className="stat-card__value">{goalHealth.overdueGoals}</p>
              <p className="stat-card__meta">Goals that passed target date before completion.</p>
            </article>

            <article className="stat-card">
              <div className="stat-card__header">
                <span>Overdue milestones</span>
                <AppIcon name="loan" size={16} />
              </div>
              <p className="stat-card__value">{goalHealth.overdueMilestones.length}</p>
              <p className="stat-card__meta">Milestones that need immediate manager follow-up.</p>
            </article>
          </div>

          <div className="goal-health-trend" aria-label="Goal achievement trend by target month">
            <div className="goal-health-trend__header">
              <strong>Goal completion trend</strong>
              <span className="muted-text">Share of goals achieved by target month</span>
            </div>
            <div className="goal-health-sparkline">
              {goalHealth.goalHealthSeries.map((point) => {
                const height = Math.max(point.completionRate, 6);

                return (
                  <div
                    key={point.key}
                    className="goal-health-sparkline__item"
                    title={`${point.monthLabel}: ${point.completionRate.toFixed(0)}%`}
                  >
                    <span
                      className="goal-health-sparkline__bar"
                      style={{ height: `${height}%` }}
                    />
                    <span className="goal-health-sparkline__label">{point.monthLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {filteredMilestones.length === 0 ? (
            <div className="empty-state empty-state--compact">
              <strong>No milestones match the current filters</strong>
              <span>Try widening the priority or group filters to review more milestones.</span>
            </div>
          ) : (
            <div className="workspace-list" role="list" aria-label="Milestones due soon">
              {filteredMilestones.slice(0, 12).map((milestone) => (
                <article
                  key={milestone.id}
                  className="workspace-item"
                  role="listitem"
                >
                  <div className="workspace-item__identity">
                    <strong>{milestone.name}</strong>
                    <span>{milestone.groupName}</span>
                  </div>

                  <div className="workspace-item__meta">
                    <span className={`status-pill ${milestone.priorityClass}`}>{milestone.priorityLabel}</span>
                    <span className="status-pill status-pill--neutral">{milestone.goalName}</span>
                  </div>

                  <div className="workspace-item__financial">
                    <span>
                      Progress
                      <strong>{milestone.progressPercent.toFixed(2)}%</strong>
                    </span>
                    <span>
                      {milestone.daysUntilDue < 0 ? "Overdue" : "Due in"}
                      <strong>
                        {milestone.daysUntilDue < 0
                          ? `${Math.abs(milestone.daysUntilDue)}d`
                          : `${milestone.daysUntilDue}d`}
                      </strong>
                    </span>
                  </div>

                  <Link to={`/groups/${milestone.groupId}/goals`} className="workspace-item__open">
                    Open goals
                    <AppIcon name="chevronRight" size={14} />
                  </Link>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {!hasAnyGoal && activeMembershipList.length > 0 ? (
        <section className="panel" aria-label="Savings goals">
          <EmptyState
            art="goal"
            compact
            title="Create your first group goal"
            description="A shared target, like school fees, a table banking pot or a plot deposit, keeps everyone motivated."
            actionLabel="Set a goal"
            actionTo={`/groups/${(firstManagedGroupId ?? activeMembershipList[0].group.id)}/goals`}
          />
        </section>
      ) : null}

      <section className="panel dashboard-activity-panel" aria-label="Recent financial activity">
        <div className="section-header">
          <h2>What is happening</h2>
          <Link to="/transactions" className="text-link">See all activity</Link>
        </div>

        {recentActivity.length === 0 ? (
          <EmptyState
            art="ledger"
            compact
            title="No activity yet"
            description="Contributions, approvals and loan updates will show up here as they happen."
          />
        ) : (
          <ul className="feed">
            {recentActivity.map((transaction) => {
              const signedAmount = deriveSignedAmount(transaction);
              const isPositive = signedAmount >= 0;
              const groupName = transaction.wallet.group?.name ?? "the group";
              const person = transaction.contribution?.membership.user ?? transaction.loan?.borrowerMembership.user;
              const personName = person
                ? person.id === profile?.id
                  ? "You"
                  : person.firstName
                : "Someone";
              const label =
                transaction.type === "CONTRIBUTION"
                  ? `${personName} contributed to ${groupName}`
                  : transaction.type === "LOAN_REPAYMENT"
                    ? `${personName} repaid a loan in ${groupName}`
                    : transaction.type === "LOAN_DISBURSEMENT"
                      ? `Loan paid out in ${groupName}`
                      : `${summarizeEvent(transaction)} in ${groupName}`;

              return (
                <li key={transaction.id} className="feed__item">
                  <Avatar name={person ? `${person.firstName} ${person.lastName}` : groupName} size="sm" />
                  <div className="feed__body">
                    <strong>{label}</strong>
                    <span>
                      {new Date(transaction.occurredAt).toLocaleDateString("en-KE", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                      {" · "}
                      <span className={`status-pill ${statusPillClass(transaction.status)}`}>
                        {transactionStatusLabels[transaction.status] ?? transaction.status}
                      </span>
                    </span>
                  </div>
                  <span className={`feed__amount ${isPositive ? "positive" : "negative"}`}>
                    {isPositive ? "+" : "-"}
                    {formatMoney(Math.abs(signedAmount), transaction.currency)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </section>
  );
}
