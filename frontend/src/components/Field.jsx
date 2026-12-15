import { useId } from "react";

/**
 * One form row: label, control, and at most one line underneath — an error if
 * there is one, otherwise an optional hint. Every input in the product goes
 * through this, which is what makes the three pages' forms look related.
 *
 * The control comes in as a render-prop receiving generated ids, so the label
 * and error are wired to the input (htmlFor / aria-describedby) without any
 * caller inventing id strings.
 */
export default function Field({ label, error, hint, children }) {
  const id = useId();
  const msgId = `${id}-msg`;
  const describedBy = error || hint ? msgId : undefined;

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {children({
        id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
      })}
      {error ? (
        <span className="field-error" id={msgId}>
          {error}
        </span>
      ) : hint ? (
        <span className="field-hint" id={msgId}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}
