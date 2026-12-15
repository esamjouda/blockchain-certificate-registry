import { useEffect, useRef } from "react";
import Icon from "./Icon";
import CopyChip from "./CopyChip";
import TxTracker from "./TxTracker";
import "./TxResultDialog.css";

/**
 * The centred outcome dialog. Every write narrates its whole life here:
 * waiting for the signature → submitted → included (the verdict moment) →
 * depth ticking upward → finalised, or the failure path with the decoded
 * custom error centre-screen. Dismissing it never loses anything — the same
 * status object keeps rendering in the per-action inline tracker.
 *
 * Built on the native <dialog> element: showModal() gives the top layer,
 * backdrop, focus containment and Esc handling for free, which is less code
 * and better accessibility than any hand-rolled overlay. React owns
 * visibility; the cancel event is intercepted so state and DOM cannot
 * disagree.
 *
 * The verdict is derived from the tracker status, not stored: "included IS
 * success" is the resolve-at-inclusion invariant, so deriving it here keeps
 * one source of truth.
 */
export default function TxResultDialog({ dialog, onClose, successExtra }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  const { label, detail, status, error } = dialog;

  const failed = Boolean(error) || status?.state === "failed";
  const settled = status && status.state !== "pending";
  const verdict = failed ? "failed" : settled ? "ok" : "wait";

  const title = failed
    ? "Transaction failed"
    : !status
      ? "Waiting for your signature"
      : status.state === "pending"
        ? "Submitted — waiting for a block"
        : "Action complete";

  return (
    <dialog
      ref={ref}
      className="txd"
      aria-labelledby="txd-title"
      onCancel={(e) => {
        e.preventDefault(); // Esc: route through React so state matches the DOM
        onClose();
      }}
      onClick={(e) => {
        // Clicks on the ::backdrop register on the <dialog> element itself;
        // clicks inside land on the content div. That difference is the
        // click-outside-to-dismiss.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="txd-body">
        <div className={`txd-verdict txd-${verdict}`}>
          {verdict === "wait" ? (
            <span className="txd-spinner" aria-hidden="true" />
          ) : (
            <Icon name={verdict === "ok" ? "check" : "cross"} size={26} />
          )}
        </div>

        <h3 id="txd-title" className="txd-title">{title}</h3>
        <p className="txd-action">{label}{detail ? ` — ${detail}` : ""}</p>

        {!status && !error && (
          <p className="txd-note">Confirm or reject the request in MetaMask.</p>
        )}

        {error && (
          <>
            <p className="txd-error">{error.message}</p>
            {!status && (
              <p className="txd-note">
                Rejected during gas estimation, before anything was sent — the
                contract enforced this rule on its own, and no gas was spent.
              </p>
            )}
          </>
        )}

        {status && (
          <div className="txd-strip">
            <TxTracker status={status} />
            <div className="txd-hash">
              <CopyChip value={status.txHash} label="transaction hash" />
            </div>
          </div>
        )}

        <div className="txd-actions">
          {verdict === "ok" && successExtra}
          <button type="button" className="btn btn-secondary" onClick={onClose} autoFocus>
            {verdict === "wait" ? "Hide" : "Done"}
          </button>
        </div>

        {verdict === "ok" && status?.state !== "finalised" && (
          <p className="txd-footnote">
            You can close this — confirmation depth keeps updating next to the
            action.
          </p>
        )}
      </div>
    </dialog>
  );
}
