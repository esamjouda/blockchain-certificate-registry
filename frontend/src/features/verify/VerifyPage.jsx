import { useState } from "react";
import CertificateFields from "../../components/CertificateFields";
import { EMPTY_FIELDS } from "../../components/certificateFieldMeta";
import ContractFooter from "../../components/ContractFooter";
import QrScanner from "./QrScanner";
import VerifyResult from "./VerifyResult";
import { useVerification } from "./useVerification";
import { dateToTimestamp } from "../../lib/dates";
import "./verify.css";

/**
 * The public page. No wallet anywhere on this path — verification is a free
 * read-only query, and saying so up front is part of the pitch to the
 * employer holding a QR code and a healthy suspicion.
 */
export default function VerifyPage() {
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const { verify, result, loading, error } = useVerification();
  const [scanError, setScanError] = useState(null);

  function updateField(e) {
    setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  // The date picker shows a date; the hash needs the timestamp. Convert here so
  // Issue and Verify agree byte for byte (see lib/dates.js).
  function updateDate(e) {
    setFields((prev) => ({ ...prev, graduationDate: dateToTimestamp(e.target.value) }));
  }

  // Scan → answer, no second click. The fields stay editable afterwards;
  // the scanner just removes the step nobody expects to need.
  function handleScan(scanned) {
    setScanError(null);
    setFields(scanned);
    verify(scanned);
  }

  const allFilled = Object.values(fields).every((v) => v.trim() !== "");

  return (
    <div className="page verify-page">
      <div className="page-head">
        <h2>Verify a certificate</h2>
        <p className="page-sub">
          Checked directly against the blockchain — free, public, no wallet needed.
        </p>
      </div>

      <div className="card verify-card">
        <QrScanner onDecode={handleScan} onError={setScanError} />
        <div className="verify-divider" role="presentation">
          <span>or enter the details</span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            verify(fields);
          }}
        >
          <CertificateFields fields={fields} onField={updateField} onDate={updateDate} />
          <button
            type="submit"
            className="btn btn-primary verify-submit"
            disabled={loading || !allFilled}
          >
            {loading ? "Verifying…" : "Verify certificate"}
          </button>
        </form>
      </div>

      {/* aria-live: the verdict arrives asynchronously; announce it. */}
      <div aria-live="polite">
        {(error || scanError) && (
          <div className="banner banner-error verify-error">{error || scanError}</div>
        )}
        <VerifyResult result={result} />
      </div>

      <ContractFooter />
    </div>
  );
}
