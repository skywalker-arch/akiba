import { FormEvent, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { AkibaLogo } from "../components/akiba-logo";
import { useAuth } from "../context/auth-context";
import { authApi } from "../lib/api";
import { safeNextPath } from "../lib/navigation";

type FormState = {
  email: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
  phone: string;
};

export function RegisterPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawNext = searchParams.get("next");
  const nextPath = safeNextPath(rawNext);
  const nextQuery = rawNext ? `?next=${encodeURIComponent(nextPath)}` : "";
  const [form, setForm] = useState<FormState>({
    email: "",
    password: "",
    confirmPassword: "",
    firstName: "",
    lastName: "",
    phone: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={nextPath} replace />;
  }

  function validate() {
    const nextErrors: Record<string, string> = {};
    const email = form.email.trim().toLowerCase();
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const phone = form.phone.trim();

    if (!firstName || firstName.length < 2) {
      nextErrors.firstName = "First name must be at least 2 characters.";
    }

    if (!lastName || lastName.length < 2) {
      nextErrors.lastName = "Last name must be at least 2 characters.";
    }

    if (!email) {
      nextErrors.email = "Email is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = "Enter a valid email address.";
    }

    if (!form.password || form.password.length < 8) {
      nextErrors.password = "Password must be at least 8 characters.";
    }

    if (!form.confirmPassword) {
      nextErrors.confirmPassword = "Confirm your password.";
    } else if (form.confirmPassword !== form.password) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    if (phone && phone.length < 7) {
      nextErrors.phone = "Phone must be at least 7 characters when provided.";
    }

    setFieldErrors(nextErrors);
    return { isValid: Object.keys(nextErrors).length === 0, email, firstName, lastName, phone };
  }

  function updateField(name: keyof FormState, value: string) {
    setForm((current) => ({ ...current, [name]: value }));

    if (fieldErrors[name]) {
      setFieldErrors((current) => {
        const next = { ...current };
        delete next[name];
        return next;
      });
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const validation = validate();
    if (!validation.isValid) {
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await authApi.register({
        email: validation.email,
        password: form.password,
        firstName: validation.firstName,
        lastName: validation.lastName,
        phone: validation.phone || undefined,
      });
      login(result.accessToken);
      navigate(nextPath, { replace: true });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Registration failed");
    } finally {
      setIsSubmitting(false);
    }
  }

  function fieldError(name: string) {
    return fieldErrors[name] ? (
      <p id={`register-${name}-error`} className="field-error" role="alert">
        {fieldErrors[name]}
      </p>
    ) : null;
  }

  function describedBy(name: string) {
    return fieldErrors[name] ? `register-${name}-error` : undefined;
  }

  return (
    <section className="auth-page">
      <div className="auth-card auth-card--wide" aria-label="Create account card">
        <div className="auth-card-brand">
          <AkibaLogo variant="auth" />
        </div>

        <div className="auth-card-header">
          <p className="eyebrow">Create account</p>
          <h1>Set up your profile</h1>
          <p className="auth-subtitle">
            Join or start a savings group and keep every contribution and loan on record.
          </p>
        </div>

        <form onSubmit={onSubmit} className="auth-form" noValidate>
          <div className="field-pair">
            <div className="field-group">
              <label htmlFor="register-firstName">First name</label>
              <input
                id="register-firstName"
                type="text"
                value={form.firstName}
                onChange={(event) => updateField("firstName", event.target.value)}
                autoComplete="given-name"
                aria-invalid={Boolean(fieldErrors.firstName)}
                aria-describedby={describedBy("firstName")}
                required
              />
              {fieldError("firstName")}
            </div>

            <div className="field-group">
              <label htmlFor="register-lastName">Last name</label>
              <input
                id="register-lastName"
                type="text"
                value={form.lastName}
                onChange={(event) => updateField("lastName", event.target.value)}
                autoComplete="family-name"
                aria-invalid={Boolean(fieldErrors.lastName)}
                aria-describedby={describedBy("lastName")}
                required
              />
              {fieldError("lastName")}
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="register-email">Email address</label>
            <input
              id="register-email"
              type="email"
              value={form.email}
              onChange={(event) => updateField("email", event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={describedBy("email")}
              required
            />
            {fieldError("email")}
          </div>

          <div className="field-group">
            <label htmlFor="register-password">Password</label>
            <div className="password-field">
              <input
                id="register-password"
                type={showPassword ? "text" : "password"}
                value={form.password}
                onChange={(event) => updateField("password", event.target.value)}
                autoComplete="new-password"
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={describedBy("password") ?? "register-password-hint"}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <p id="register-password-hint" className="field-hint">
              At least 8 characters.
            </p>
            {fieldError("password")}
          </div>

          <div className="field-group">
            <label htmlFor="register-confirmPassword">Confirm password</label>
            <input
              id="register-confirmPassword"
              type={showPassword ? "text" : "password"}
              value={form.confirmPassword}
              onChange={(event) => updateField("confirmPassword", event.target.value)}
              autoComplete="new-password"
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={describedBy("confirmPassword")}
              required
            />
            {fieldError("confirmPassword")}
          </div>

          <div className="field-group">
            <label htmlFor="register-phone">Phone (optional)</label>
            <input
              id="register-phone"
              type="tel"
              value={form.phone}
              onChange={(event) => updateField("phone", event.target.value)}
              autoComplete="tel"
              aria-invalid={Boolean(fieldErrors.phone)}
              aria-describedby={describedBy("phone")}
            />
            {fieldError("phone")}
          </div>

          {error ? (
            <p className="error-text auth-form-error" role="alert">
              {error}
            </p>
          ) : null}

          <button className="button auth-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="auth-switcher">
          Already registered? <Link to={`/login${nextQuery}`}>Sign in</Link>
        </p>
        <p className="auth-switcher auth-switcher--home">
          <Link to="/">Back to home</Link>
        </p>
      </div>
    </section>
  );
}
