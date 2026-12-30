import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { EmptyState } from "../components/empty-state";
import { GroupAvatar } from "../components/avatar";
import { useAuth } from "../context/auth-context";
import { groupsApi } from "../lib/api";
import { formatMoney } from "../lib/format";
import type { GroupSavingsGoal, GroupSummary } from "../types/api";
import "../styles/brand.css";

type GroupExtras = {
  memberCount?: number;
  pendingInvitations?: number;
  goal?: GroupSavingsGoal;
};

const FREQUENCY_TIPS = [
  { label: "Weekly", hint: "Common for youth chamas and merry-go-rounds" },
  { label: "Monthly", hint: "Common for salaried members and welfare groups" },
];

function suggestCode(name: string) {
  const letters = name
    .toUpperCase()
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Z0-9]/g, ""))
    .filter(Boolean)
    .map((word) => word.slice(0, 3))
    .join("")
    .slice(0, 6)
    .padEnd(4, "X");
  const digits = String(new Date().getFullYear()).slice(-2);

  return `${letters}${digits}`.slice(0, 12);
}

export function GroupsPage() {
  const { token } = useAuth();
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [extras, setExtras] = useState<Record<string, GroupExtras>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    code: "",
    goalName: "",
    goalAmount: "",
    goalDate: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function refresh() {
    if (!token) {
      return;
    }

    const items = await groupsApi.getMyGroups(token);
    setGroups(items);

    const active = items.filter((item) => item.status === "ACTIVE").slice(0, 24);
    const entries = await Promise.all(
      active.map(async (item) => {
        const [details, goals] = await Promise.all([
          groupsApi.getGroupById(token, item.group.id).catch(() => null),
          groupsApi.getGroupGoals(token, item.group.id).catch(() => [] as GroupSavingsGoal[]),
        ]);
        const goal = goals.find((entry) => !entry.isArchived && entry.status !== "ACHIEVED") ?? goals[0];

        return [
          item.group.id,
          {
            memberCount: details?.memberCount,
            pendingInvitations: details?.pendingInvitationCount,
            goal,
          } satisfies GroupExtras,
        ] as const;
      }),
    );

    setExtras(Object.fromEntries(entries));
  }

  useEffect(() => {
    if (!token) {
      return;
    }

    void refresh()
      .catch((loadError) => {
        setError(loadError instanceof Error ? loadError.message : "Failed to load groups");
      })
      .finally(() => setIsLoading(false));
  }, [token]);

  async function onCreateGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) {
      return;
    }

    if (!form.name.trim()) {
      setError("Group name is required.");
      return;
    }

    const wantsGoal = Boolean(form.goalName.trim() || form.goalAmount || form.goalDate);
    const goalAmount = Number(form.goalAmount);

    if (
      wantsGoal &&
      (!form.goalName.trim() || !(goalAmount > 0) || !form.goalDate)
    ) {
      setError("To add a first goal, fill in its name, target amount and target date.");
      return;
    }

    setError(null);
    setNotice(null);
    setIsSubmitting(true);

    try {
      const created = await groupsApi.createGroup(token, {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        code: form.code.trim() || undefined,
      });

      if (wantsGoal) {
        try {
          await groupsApi.createGoal(token, created.id, {
            name: form.goalName.trim(),
            targetAmount: goalAmount,
            targetDate: new Date(`${form.goalDate}T00:00:00`).toISOString(),
          });
        } catch {
          setNotice("Your group was created, but the first goal could not be saved. You can add it from the group's goals page.");
        }
      }

      setForm({ name: "", description: "", code: "", goalName: "", goalAmount: "", goalDate: "" });
      await refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Failed to create group",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const stats = useMemo(() => ({
    owners: groups.filter((group) => group.role === "OWNER").length,
    admins: groups.filter((group) => group.role === "ADMIN").length,
    members: groups.filter((group) => group.role === "MEMBER").length,
  }), [groups]);

  return (
    <section className="stack">
      <div className="page-hero">
        <h1>My groups</h1>
        <p>Every chama you belong to, with clear roles and shared accountability.</p>
      </div>

      {groups.length > 0 ? (
        <div className="kpi-grid compact-grid">
          <div className="kpi-card">
            <span className="kpi-card__label">Owner</span>
            <p className="kpi-card__value">{stats.owners}</p>
          </div>
          <div className="kpi-card">
            <span className="kpi-card__label">Admin</span>
            <p className="kpi-card__value">{stats.admins}</p>
          </div>
          <div className="kpi-card">
            <span className="kpi-card__label">Member</span>
            <p className="kpi-card__value">{stats.members}</p>
          </div>
        </div>
      ) : null}

      {isLoading ? <section className="panel">Loading groups...</section> : null}
      {error ? <p className="error-text">{error}</p> : null}
      {notice ? <p className="notice-card" role="status">{notice}</p> : null}

      {!isLoading && groups.length === 0 ? (
        <div className="panel">
          <EmptyState
            art="circle"
            title="Start your first chama"
            description="Create a group below, then invite the people you save with. If a friend already invited you, open the invitation link they sent."
          />
        </div>
      ) : null}

      {!isLoading && groups.length > 0 ? (
        <div className="group-card-grid">
          {groups.map((item) => {
            const extra = extras[item.group.id];
            const goal = extra?.goal;
            const progress = goal ? Math.min(Math.max(goal.progressPercent, 0), 100) : 0;

            return (
              <article key={item.membershipId} className="group-card">
                <div className="group-card__head">
                  <GroupAvatar name={item.group.name} />
                  <div>
                    <h3>{item.group.name}</h3>
                    <p>Code {item.group.code}</p>
                  </div>
                </div>

                <div className="group-card__badges">
                  <span className="status-pill status-pill--neutral">{item.role}</span>
                  {item.status !== "ACTIVE" ? (
                    <span className="status-pill status-pill--warning">{item.status}</span>
                  ) : null}
                  {extra?.pendingInvitations ? (
                    <span className="status-pill status-pill--warning">
                      {extra.pendingInvitations} invitation{extra.pendingInvitations === 1 ? "" : "s"} pending
                    </span>
                  ) : null}
                </div>

                <div className="group-card__facts">
                  <div>
                    <span>Members</span>
                    <strong>{extra?.memberCount ?? "—"}</strong>
                  </div>
                  <div>
                    <span>Joined</span>
                    <strong>
                      {item.joinedAt
                        ? new Date(item.joinedAt).toLocaleDateString("en-KE", { month: "short", year: "numeric" })
                        : "—"}
                    </strong>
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

                <Link className="button" to={`/groups/${item.group.id}`}>
                  Open group
                </Link>
              </article>
            );
          })}
        </div>
      ) : null}

      <div className="panel">
        <div className="section-header">
          <h2>Start a new group</h2>
        </div>
        <form className="form-grid" onSubmit={onCreateGroup} noValidate>
          <label>
            Group name
            <input
              value={form.name}
              minLength={2}
              required
              placeholder="e.g. Umoja Women Group"
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
            />
          </label>

          <label>
            Description (optional)
            <input
              value={form.description}
              onChange={(event) =>
                setForm((current) => ({ ...current, description: event.target.value }))
              }
            />
          </label>

          <label>
            Code (optional, 6–12 uppercase letters or numbers)
            <input
              value={form.code}
              onChange={(event) =>
                setForm((current) => ({ ...current, code: event.target.value.toUpperCase() }))
              }
            />
          </label>
          {form.name.trim().length >= 2 && !form.code ? (
            <p className="field-hint">
              Suggested code: <strong>{suggestCode(form.name)}</strong>{" "}
              <button
                type="button"
                className="text-link"
                onClick={() => setForm((current) => ({ ...current, code: suggestCode(current.name) }))}
              >
                Use it
              </button>
            </p>
          ) : null}

          <details>
            <summary>Add a first savings goal (optional)</summary>
            <div className="form-grid" style={{ marginTop: "0.75rem" }}>
              <label>
                Goal name
                <input
                  value={form.goalName}
                  placeholder="e.g. Table banking pot"
                  onChange={(event) => setForm((current) => ({ ...current, goalName: event.target.value }))}
                />
              </label>
              <div className="field-pair">
                <label>
                  Target amount (KES)
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={form.goalAmount}
                    onChange={(event) => setForm((current) => ({ ...current, goalAmount: event.target.value }))}
                  />
                </label>
                <label>
                  Target date
                  <input
                    type="date"
                    value={form.goalDate}
                    onChange={(event) => setForm((current) => ({ ...current, goalDate: event.target.value }))}
                  />
                </label>
              </div>
            </div>
          </details>

          <p className="field-hint">
            Tip: {FREQUENCY_TIPS.map((tip) => `${tip.label} - ${tip.hint}`).join(". ")}. You set the
            schedule after the group is created.
          </p>

          <button className="button" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Creating..." : "Create group"}
          </button>
        </form>
      </div>
    </section>
  );
}
