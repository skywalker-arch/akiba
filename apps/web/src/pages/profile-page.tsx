import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "../context/auth-context";
import { usersApi, groupsApi } from "../lib/api";
import { Avatar } from "../components/avatar";
import type { GroupSummary, UserProfile } from "../types/api";
import "../styles/brand.css";

function describeTenure(from: string) {
  const start = new Date(from);
  const months = Math.max(
    0,
    (new Date().getFullYear() - start.getFullYear()) * 12 + (new Date().getMonth() - start.getMonth()),
  );

  if (months < 1) return "Less than a month";
  if (months < 12) return `${months} month${months === 1 ? "" : "s"}`;
  const years = Math.floor(months / 12);
  return `${years} year${years === 1 ? "" : "s"}`;
}

export function ProfilePage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [memberships, setMemberships] = useState<GroupSummary[]>([]);
  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "" });
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function handleSessionExpiry(message: string) {
    if (message.toLowerCase().includes("unauthorized") || message.toLowerCase().includes("forbidden")) {
      logout();
      navigate("/login", { replace: true });
    }
  }

  useEffect(() => {
    if (!token) {
      return;
    }

    setIsLoading(true);
    void groupsApi
      .getMyGroups(token)
      .then((items) => setMemberships(items.filter((item) => item.status === "ACTIVE")))
      .catch(() => setMemberships([]));
    void usersApi
      .getMe(token)
      .then((result) => {
        setProfile(result);
        setForm({
          firstName: result.firstName,
          lastName: result.lastName,
          phone: result.phone ?? "",
        });
      })
      .catch((loadError) => {
        const message =
          loadError instanceof Error ? loadError.message : "Failed to load profile";
        handleSessionExpiry(message);
        setError(message);
      })
      .finally(() => setIsLoading(false));
  }, [logout, navigate, token]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) {
      return;
    }

    const nextFirstName = form.firstName.trim();
    const nextLastName = form.lastName.trim();
    const nextPhone = form.phone.trim();

    if (nextFirstName.length < 2 || nextLastName.length < 2) {
      setError("First and last names must each be at least 2 characters.");
      setSuccess(null);
      return;
    }

    if (nextPhone && !/^\+?[0-9()\-\s]{7,20}$/.test(nextPhone)) {
      setError("Enter a valid phone number or leave it blank.");
      setSuccess(null);
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await usersApi.updateMe(token, {
        firstName: nextFirstName,
        lastName: nextLastName,
        phone: nextPhone || undefined,
      });
      setProfile(result);
      setSuccess("Your profile was updated successfully.");
    } catch (submitError) {
      const message =
        submitError instanceof Error ? submitError.message : "Failed to update profile";
      handleSessionExpiry(message);
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="profile-page stack">
      <div className="panel profile-header">
        <div>
          <p className="eyebrow">Profile</p>
          <h1>{profile ? `${profile.firstName} ${profile.lastName}` : "Your account"}</h1>
        </div>
        <div className="profile-header__meta">
          <p className="muted-text">
            {profile?.email ?? "Keeping your account information accurate and secure."}
          </p>
          <Link to="/statement" className="text-link">Open statement</Link>
        </div>
      </div>

      <div className="profile-grid">
        <div className="panel profile-summary">
          <h2>Account overview</h2>
          <div className="profile-summary__card">
            <Avatar name={profile ? `${profile.firstName} ${profile.lastName}` : "Akiba member"} size="lg" />
            <div>
              <strong>{profile ? `${profile.firstName} ${profile.lastName}` : "Akiba member"}</strong>
              <span>{profile?.email ?? "Profile in progress"}</span>
            </div>
          </div>
          <div className="profile-meta-list">
            <div>
              <span className="profile-meta-label">Member for</span>
              <strong>{profile ? describeTenure(profile.createdAt) : "—"}</strong>
            </div>
            <div>
              <span className="profile-meta-label">Groups</span>
              <strong>{memberships.length}</strong>
            </div>
            <div>
              <span className="profile-meta-label">Groups you lead</span>
              <strong>{memberships.filter((item) => item.role !== "MEMBER").length}</strong>
            </div>
            <div>
              <span className="profile-meta-label">Phone</span>
              <strong>{profile?.phone ?? "Not provided"}</strong>
            </div>
            <div>
              <span className="profile-meta-label">Session</span>
              <strong>Signed in with a protected token. Sign out on shared devices.</strong>
            </div>
          </div>
        </div>

        <div className="panel profile-panel">
          {isLoading ? <p className="muted-text">Loading profile...</p> : null}
          {error ? <p className="error-text">{error}</p> : null}
          {success ? <p className="success-text">{success}</p> : null}

          {profile ? (
            <form className="form-grid" onSubmit={onSubmit}>
              <div className="profile-section">
                <h2>Personal details</h2>
              </div>

              <label>
                Email
                <input value={profile.email} disabled />
              </label>

              <div className="field-pair">
                <label>
                  First name
                  <input
                    value={form.firstName}
                    minLength={2}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, firstName: event.target.value }))
                    }
                    required
                  />
                </label>

                <label>
                  Last name
                  <input
                    value={form.lastName}
                    minLength={2}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, lastName: event.target.value }))
                    }
                    required
                  />
                </label>
              </div>

              <label>
                Phone
                <input
                  value={form.phone}
                  minLength={7}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, phone: event.target.value }))
                  }
                />
              </label>

              <button className="button" type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : "Save changes"}
              </button>
            </form>
          ) : null}
        </div>
      </div>
    </section>
  );
}
