import React, { useState } from "react";
import {
  X,
  LoaderCircle,
  AlertCircle,
  Check,
  FileSearch,
  ChevronDown,
} from "lucide-react";
export function Button({
  children,
  variant = "primary",
  busy = false,
  ...props
}) {
  return (
    <button
      {...props}
      disabled={props.disabled || busy}
      className={`button ${variant} ${props.className || ""}`}
    >
      {busy && <LoaderCircle size={16} className="spin" />}
      {children}
    </button>
  );
}
export function Badge({ children, tone = "neutral" }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
export function Field({ label, children, hint, ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children || <input {...props} />} {hint && <small>{hint}</small>}
    </label>
  );
}
export function Select(props) {
  return (
    <span className="select-wrap">
      <select {...props} />
      <ChevronDown size={15} />
    </span>
  );
}
export function ErrorBox({ error }) {
  return error ? (
    <div className="message error" role="alert">
      <AlertCircle size={17} />
      <span>{error}</span>
    </div>
  ) : null;
}
export function Empty({ title, description, children }) {
  return (
    <div className="empty">
      <FileSearch size={32} />
      <h3>{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function Modal({ title, subtitle, onClose, children, wide = false }) {
  React.useEffect(() => {
    const previous = document.activeElement;
    const handler = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const nodes = [
          ...(document
            .querySelector(".modal")
            ?.querySelectorAll(
              "button:not(:disabled),input:not(:disabled),select,textarea,a[href]",
            ) || []),
        ];
        if (!nodes.length) return;
        const first = nodes[0],
          last = nodes.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    document.querySelector(".modal button")?.focus();
    return () => {
      document.removeEventListener("keydown", handler);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <section
        className={`modal ${wide ? "wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={21} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return {
    busy,
    error,
    clear: () => setError(""),
    run: async (fn) => {
      setBusy(true);
      setError("");
      try {
        return await fn();
      } catch (e) {
        setError(e.message);
      } finally {
        setBusy(false);
      }
    },
  };
}
export function CheckList({ items }) {
  return (
    <ul className="check-list">
      {items.map((i) => (
        <li key={i}>
          <Check size={15} />
          {i}
        </li>
      ))}
    </ul>
  );
}
export function Stat({ label, value, detail, icon: Icon }) {
  return (
    <div className="stat">
      <div className="stat-label">
        {label}
        {Icon && <Icon size={18} />}
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}
export function Status({ value }) {
  const tone = /Accept|Approved|MATCH|verified/.test(value)
    ? "green"
    : /Manual|Review|Pending|Awaiting|Collect|proposed/.test(value)
      ? "amber"
      : /mismatch|MISMATCH|Outside|Replacement|rejected/.test(value)
        ? "red"
        : "neutral";
  return <Badge tone={tone}>{value?.replaceAll("_", " ")}</Badge>;
}
