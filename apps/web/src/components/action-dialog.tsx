import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { isValidMoneyInput } from "../lib/format";
import "../styles/action-dialog.css";

export type DialogField = {
  name: string;
  label: string;
  kind?: "text" | "textarea" | "money";
  required?: boolean;
  placeholder?: string;
  helper?: string;
  maxLength?: number;
  minLength?: number;
  defaultValue?: string;
};

type ActionDialogProps = {
  open: boolean;
  title: string;
  description?: string;
  fields?: DialogField[];
  confirmLabel: string;
  tone?: "default" | "danger";
  onClose: () => void;
  /** Throw (or reject) with an Error to keep the dialog open and show the message. */
  onSubmit: (values: Record<string, string>) => Promise<void> | void;
};

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function validate(field: DialogField, raw: string): string | null {
  const value = raw.trim();

  if (field.required && !value) {
    return `${field.label} is required.`;
  }

  if (!value) {
    return null;
  }

  if (field.kind === "money" && !isValidMoneyInput(value)) {
    return "Enter an amount greater than zero with at most 2 decimal places.";
  }

  if (field.minLength && value.length < field.minLength) {
    return `${field.label} must be at least ${field.minLength} characters.`;
  }

  return null;
}

export function ActionDialog({
  open,
  title,
  description,
  fields = [],
  confirmLabel,
  tone = "default",
  onClose,
  onSubmit,
}: ActionDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setValues(
      Object.fromEntries(fields.map((field) => [field.name, field.defaultValue ?? ""])),
    );
    setErrors({});
    setSubmitError(null);
    setIsSubmitting(false);

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const frame = requestAnimationFrame(() => {
      const first = dialogRef.current?.querySelector<HTMLElement>("input, textarea");
      (first ?? dialogRef.current?.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    });

    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
    // Reset only when the dialog opens/closes; field definitions are static per use.
  }, [open]);

  if (!open) {
    return null;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && !isSubmitting) {
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.key !== "Tab") {
      return;
    }

    const focusable = Array.from(
      dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [],
    );

    if (focusable.length === 0) {
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    const nextErrors: Record<string, string> = {};
    for (const field of fields) {
      const message = validate(field, values[field.name] ?? "");
      if (message) {
        nextErrors[field.name] = message;
      }
    }

    setErrors(nextErrors);
    setSubmitError(null);

    if (Object.keys(nextErrors).length > 0) {
      dialogRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
      return;
    }

    setIsSubmitting(true);

    try {
      await onSubmit(
        Object.fromEntries(
          fields.map((field) => [field.name, (values[field.name] ?? "").trim()]),
        ),
      );
      onClose();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Something went wrong. Try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        onKeyDown={handleKeyDown}
      >
        <form onSubmit={handleSubmit} noValidate>
          <header className="dialog__header">
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </header>

          {fields.length > 0 ? (
            <div className="dialog__body">
              {fields.map((field) => {
                const inputId = `${titleId}-${field.name}`;
                const errorId = `${inputId}-error`;
                const helperId = `${inputId}-helper`;
                const error = errors[field.name];
                const common = {
                  id: inputId,
                  name: field.name,
                  value: values[field.name] ?? "",
                  placeholder: field.placeholder,
                  maxLength: field.maxLength,
                  disabled: isSubmitting,
                  "aria-invalid": error ? true : undefined,
                  "aria-describedby":
                    [error ? errorId : null, field.helper ? helperId : null]
                      .filter(Boolean)
                      .join(" ") || undefined,
                  onChange: (
                    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
                  ) => setValues((current) => ({ ...current, [field.name]: event.target.value })),
                };

                return (
                  <div className="dialog__field" key={field.name}>
                    <label htmlFor={inputId}>
                      {field.label}
                      {field.required ? <span aria-hidden="true"> *</span> : null}
                    </label>
                    {field.kind === "textarea" ? (
                      <textarea rows={3} {...common} />
                    ) : (
                      <input
                        type="text"
                        inputMode={field.kind === "money" ? "decimal" : undefined}
                        autoComplete="off"
                        {...common}
                      />
                    )}
                    {field.helper ? (
                      <p id={helperId} className="dialog__helper">
                        {field.helper}
                      </p>
                    ) : null}
                    {error ? (
                      <p id={errorId} className="dialog__error" role="alert">
                        {error}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}

          {submitError ? (
            <p className="dialog__error dialog__error--banner" role="alert">
              {submitError}
            </p>
          ) : null}

          <footer className="dialog__footer">
            <button type="button" className="button button-secondary" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </button>
            <button
              type="submit"
              className={tone === "danger" ? "button dialog__confirm--danger" : "button"}
              disabled={isSubmitting}
            >
              {isSubmitting ? "Working…" : confirmLabel}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
