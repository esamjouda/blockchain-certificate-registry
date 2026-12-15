import Icon from "../../components/Icon";
import CopyChip from "../../components/CopyChip";

/**
 * The record of what was just anchored. Stays on the page after the result
 * dialog is dismissed, because the PDF download must remain reachable — and it
 * shows the SNAPSHOT (the canonical form actually committed), never live form
 * state.
 */
export default function IssuedPanel({ issuedCert, onDownload }) {
  if (!issuedCert) return null;

  return (
    <section className="card issued-panel">
      <div className="issued-head">
        <span className="issued-icon" aria-hidden="true">
          <Icon name="check" size={20} />
        </span>
        <div>
          <h3>Certificate anchored</h3>
          <p className="issued-sub">
            {issuedCert.fields.studentName} · {issuedCert.fields.certificateSerial}
          </p>
        </div>
      </div>
      <div className="issued-hash">
        <CopyChip value={issuedCert.hash} label="certificate hash" />
      </div>
      <button type="button" className="btn btn-primary" onClick={onDownload}>
        Download PDF with QR code
      </button>
      <p className="issued-note">
        Only the hash lives on-chain — this PDF (or the same six fields typed by
        hand) is what a verifier checks against it.
      </p>
    </section>
  );
}
