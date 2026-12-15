import InfoTip from "../../components/InfoTip";
import { FIELD_LABELS } from "../../components/certificateFieldMeta";

/**
 * Canonicalisation is disclosed BEFORE the irreversible write, not
 * discovered afterwards in the PDF.
 *
 * A preview rather than auto-correcting the input in place: rewriting the
 * field as the user types would fight the cursor — collapsing whitespace would
 * eat a space the moment they typed it mid-name.
 */
export default function CanonicalNotice({ diffs }) {
  if (diffs.length === 0) return null;

  return (
    <div className="banner banner-warn canonical-notice">
      <div>
        <span className="canonical-label">
          Will be anchored (and printed) as:
          <InfoTip label="Why values are normalised">
            <p>
              Repeated spaces, invisible characters and accent encodings are
              <strong> normalised before hashing</strong>, so a verifier typing
              the same name gets the same hash. The PDF prints this exact form —
              paper, QR and chain stay byte-identical.
            </p>
          </InfoTip>
        </span>
        <ul className="canonical-list">
          {diffs.map((d) => (
            <li key={d.key}>
              {FIELD_LABELS[d.key]}: <strong>{d.value}</strong>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
