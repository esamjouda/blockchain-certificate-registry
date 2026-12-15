import Icon from "../../components/Icon";
import CopyChip from "../../components/CopyChip";

/**
 * The five verdicts. This is deliberately the loudest element on the page —
 * the whole product exists to produce this answer.
 *
 * Each verdict pairs an icon AND a word with its colour (never colour alone:
 * colour-only encoding fails for colour-blind readers and in print). The five
 * states are distinct on purpose — "revoked" (the university withdrew it) and
 * "not-found" (it was never real, or a character differs) are different facts
 * an employer needs to distinguish.
 *
 * Longer human-readable forms than the activity feed uses, so these stay local
 * (the feed's short forms live in lib/activity.js REASON_LABELS).
 */
const REASON_DETAIL = {
  1: "Administrative error",
  2: "Academic misconduct",
  3: "Superseded / reissued",
  4: "Other (detail held in university records)",
};

const VERDICTS = {
  valid: {
    icon: "check",
    word: "Valid certificate",
    text: "Authentic and active on the blockchain record.",
  },
  revoked: {
    icon: "cross",
    word: "Revoked",
    text: "This certificate was issued, but the university has since withdrawn it.",
  },
  expired: {
    icon: "clock",
    word: "Expired",
    text: "This certificate was issued but is marked expired — no longer active.",
  },
  unknown: {
    icon: "question",
    word: "Not active",
    text: "This certificate exists on-chain but its status is not one this app recognises.",
  },
  "not-found": {
    icon: "slash",
    word: "No record found",
    text: "No certificate with this exact data exists on the blockchain.",
  },
};

export default function VerifyResult({ result }) {
  if (!result) return null;
  const v = VERDICTS[result.state];

  return (
    <section className={`verdict verdict-${result.state}`}>
      <div className="verdict-banner">
        <span className="verdict-icon" aria-hidden="true">
          <Icon name={v.icon} size={26} />
        </span>
        <div>
          <h3 className="verdict-word">{v.word}</h3>
          <p className="verdict-text">
            {result.state === "unknown" ? `${v.text} (status code ${result.statusNum})` : v.text}
          </p>
        </div>
      </div>

      <dl className="kv verdict-details">
        {result.issuer && (
          <>
            <dt>Issued by</dt>
            <dd>{result.issuerName || result.issuer}</dd>
            <dt>Issuer address</dt>
            <dd><CopyChip value={result.issuer} label="issuer address" /></dd>
            <dt>Issued on</dt>
            <dd>{result.issuedAt.toLocaleDateString()}</dd>
          </>
        )}
        {result.state === "revoked" && (
          <>
            <dt>Revoked on</dt>
            <dd>{result.revokedAt.toLocaleDateString()}</dd>
            <dt>Revoked by</dt>
            <dd><CopyChip value={result.revokedBy} label="revoking address" /></dd>
            <dt>Reason</dt>
            <dd>{REASON_DETAIL[result.reason] || `Code ${result.reason}`}</dd>
          </>
        )}
        <dt>{result.state === "not-found" ? "Computed hash" : "Certificate hash"}</dt>
        <dd><CopyChip value={result.hash} label="certificate hash" /></dd>
      </dl>

      {result.state === "not-found" && (
        <p className="verdict-hint">
          Either it was never issued, or one field differs from the original —
          even by a single character. The hash matches only on exact data.
        </p>
      )}
    </section>
  );
}
