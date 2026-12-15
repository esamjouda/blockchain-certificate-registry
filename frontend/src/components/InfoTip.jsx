import { useState, useId } from "react";
import "./InfoTip.css";

/**
 * The disclosure affordance that keeps this UI quiet.
 *
 * The project carries copy worth examining — why depth is probabilistic, why
 * roles warn instead of gate — but a status widget is the wrong place for a
 * lecture. That copy now lives behind this ⓘ: one tap away, zero pixels when unasked-for.
 *
 * A click-toggled inline panel rather than a hover tooltip: it works on touch
 * screens, holds multi-sentence content, and the open state is real DOM that a
 * screen reader announces via aria-expanded/aria-controls.
 */
export default function InfoTip({ label = "More about this", children }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <span className="infotip">
      <button
        type="button"
        className={`infotip-btn${open ? " open" : ""}`}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={label}
        title={open ? undefined : label}
        onClick={() => setOpen((o) => !o)}
      >
        i
      </button>
      {open && (
        <span role="note" id={panelId} className="infotip-panel">
          {children}
        </span>
      )}
    </span>
  );
}
