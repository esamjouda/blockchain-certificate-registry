import { explorerTxUrl } from "../lib/chain";
import { CONFIRMATION_MILESTONE } from "../lib/txStatus";
import InfoTip from "./InfoTip";
import "./TxTracker.css";

/**
 * The per-action transaction tracker: a status pill, the depth counter, and a
 * link to the transaction. It renders wherever a write happens — inline under
 * each action and inside the result dialog — so both always tell the same
 * story from the same status object.
 *
 * The status itself is a few words. The theory it demonstrates (why depth
 * is probabilistic, why finality is a checkpoint rather than a block count) is
 * worth explaining, so it stays reachable — behind the ⓘ, where it reads as an
 * explanation instead of a warning label.
 */

const THEORY = (
  <>
    <p>
      <strong>Depth is probabilistic security</strong> — the Bitcoin model. Each
      further block makes reversing this transaction costlier, but never
      impossible. {CONFIRMATION_MILESTONE} blocks ≈ one epoch.
    </p>
    <p>
      <strong>Finality is not a block count.</strong> It appears here only when
      the beacon chain reports this checkpoint finalised — reversing it would
      require destroying at least one third of all staked ETH.
    </p>
  </>
);

function pillFor(status) {
  switch (status.state) {
    case "pending":
      return { cls: "pill-warn", text: "Pending", live: true };
    case "included":
      return { cls: "pill-info", text: `Included · block ${status.blockNumber}` };
    case "confirming": {
      const depth = `${status.confirmations} block${status.confirmations === 1 ? "" : "s"} deep`;
      const epoch = status.confirmations >= CONFIRMATION_MILESTONE ? " · 1+ epoch" : "";
      return { cls: "pill-info", text: `Confirmed · ${depth}${epoch}` };
    }
    case "finalised":
      return { cls: "pill-ok", text: "Finalised" };
    case "failed":
      return { cls: "pill-danger", text: "Failed — reverted on-chain" };
    default:
      return { cls: "pill-neutral", text: status.state };
  }
}

export default function TxTracker({ status }) {
  if (!status) return null;
  const pill = pillFor(status);
  const txUrl = explorerTxUrl(status.txHash);

  return (
    <div className="tx-tracker" aria-live="polite">
      <span className={`pill ${pill.cls}`}>
        {pill.live && <span className="tx-pulse" aria-hidden="true" />}
        {pill.text}
      </span>
      <InfoTip label="What do these states mean?">{THEORY}</InfoTip>
      {txUrl ? (
        <a className="tx-link" href={txUrl} target="_blank" rel="noopener noreferrer">
          view transaction
        </a>
      ) : (
        <span className="tx-hash mono" title={status.txHash}>
          {status.txHash.slice(0, 12)}…
        </span>
      )}
    </div>
  );
}
