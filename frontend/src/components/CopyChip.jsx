import { useState, useCallback, useEffect, useRef } from "react";
import "./CopyChip.css";

/**
 * Click-to-copy for hashes and addresses.
 *
 * These values are 42 or 66 characters of hex. Selecting one by dragging is the
 * single most error-prone thing in the demo, and the Admin revoke flow needs a
 * certificate hash pasted exactly. One click removes the whole class of problem.
 *
 * `truncate` shows head/tail with an ellipsis but always copies the full value.
 */
export default function CopyChip({ value, truncate = true, label }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const copy = useCallback(async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Clipboard API needs a secure context; fall back to a selection copy.
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        /* nothing more we can do */
      }
      document.body.removeChild(ta);
    }
    setCopied(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1400);
  }, [value]);

  if (!value) return null;

  const shown =
    truncate && value.length > 20 ? `${value.slice(0, 10)}…${value.slice(-8)}` : value;

  return (
    <button
      type="button"
      className={`copy-chip${copied ? " copied" : ""}`}
      onClick={copy}
      title={`Click to copy${label ? ` ${label}` : ""}: ${value}`}
      aria-label={`Copy ${label || "value"} ${value}`}
    >
      <span className="copy-chip-value mono">{shown}</span>
      <span className="copy-chip-state">{copied ? "copied" : "copy"}</span>
    </button>
  );
}
