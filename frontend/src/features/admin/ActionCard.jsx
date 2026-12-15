import InfoTip from "../../components/InfoTip";
import TxTracker from "../../components/TxTracker";

/**
 * One administrative action: title, required role, a one-line hint (anything
 * longer goes in the ⓘ), the form, and that action's own transaction tracker.
 * The uniform frame is what lets six different actions read as one panel.
 */
export default function ActionCard({
  title,
  role, // "custodian" | "registrar"
  hint,
  tip,
  tipLabel,
  onSubmit,
  submitLabel,
  canSubmit,
  status,
  children,
}) {
  return (
    <section className="card action-card">
      <div className="action-head">
        <h4>{title}</h4>
        {tip && <InfoTip label={tipLabel || `About ${title.toLowerCase()}`}>{tip}</InfoTip>}
        <span className={`pill ${role === "custodian" ? "pill-gov" : "pill-info"} action-role`}>
          {role}
        </span>
      </div>
      {hint && <p className="action-hint">{hint}</p>}
      <form onSubmit={onSubmit}>
        {children}
        <button type="submit" className="btn btn-primary action-submit" disabled={!canSubmit}>
          {submitLabel}
        </button>
      </form>
      <TxTracker status={status} />
    </section>
  );
}
