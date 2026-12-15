import { useState, useMemo, useRef } from "react";
import { QRCodeCanvas } from "qrcode.react";
import CertificateFields from "../../components/CertificateFields";
import { EMPTY_FIELDS } from "../../components/certificateFieldMeta";
import ContractFooter from "../../components/ContractFooter";
import WalletBar from "../../components/WalletBar";
import InfoTip from "../../components/InfoTip";
import TxTracker from "../../components/TxTracker";
import TxResultDialog from "../../components/TxResultDialog";
import ActivityPanel from "../../components/ActivityPanel";
import CanonicalNotice from "./CanonicalNotice";
import IssuedPanel from "./IssuedPanel";
import { downloadCertificatePdf } from "./certificatePdf";
import { computeCertHash, canonicalizeFields } from "../../lib/certHash";
import { useWallet } from "../../hooks/useWallet";
import { useSharedRoles } from "../../app/rolesContext";
import { useTxAction } from "../../hooks/useTxAction";
import { dateToTimestamp } from "../../lib/dates";
import "./issue.css";

export default function IssuePage() {
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const { wallet, chainId, networkOk, connect, walletError } = useWallet();
  // Role resolution, re-run whenever the connected account changes.
  const roles = useSharedRoles();

  // The certificate actually issued, snapshotted at submit time. The PDF
  // and QR are generated from THIS, never from live form state.
  const [issuedCert, setIssuedCert] = useState(null);
  // Bumped after a successful issuance so the activity panel reloads.
  const [activityKey, setActivityKey] = useState(0);
  const qrRef = useRef(null);

  const { run, statuses, busyKey, dialog, dismissDialog, notice } = useTxAction({
    onAfterWrite: () => setActivityKey((k) => k + 1),
  });
  const txStatus = statuses.issue;

  const allFilled = Object.values(fields).every((v) => v.trim() !== "");

  const liveHash = useMemo(() => {
    if (!allFilled) return null;
    try {
      return computeCertHash(fields);
    } catch {
      return null;
    }
  }, [fields, allFilled]);

  // Compared against the TRIMMED input, not the raw input. Leading/trailing
  // whitespace is stripped by canonicalisation too, but flagging it would make
  // the notice flash on every space typed mid-name ("Alice " → anchored as
  // "Alice"), which is the same cursor-fighting noise the preview exists to
  // avoid — and trimming is invisible in the result. What this discloses is
  // every transformation that changes the value a reader would actually see:
  // collapsed internal whitespace, stripped zero-width characters, Unicode
  // normalisation.
  const canonicalDiffs = useMemo(() => {
    const canon = canonicalizeFields(fields);
    return Object.keys(fields)
      .filter((k) => fields[k] !== "" && canon[k] !== fields[k].trim())
      .map((k) => ({ key: k, value: canon[k] }));
  }, [fields]);

  function updateField(e) {
    setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  function updateDate(e) {
    setFields((prev) => ({ ...prev, graduationDate: dateToTimestamp(e.target.value) }));
  }

  function handleIssue(e) {
    e.preventDefault();
    // Snapshot BEFORE the await — this is the data being committed on-chain.
    // The CANONICAL form, so the PDF and its QR print exactly the bytes
    // the chain committed to.
    const snapshot = canonicalizeFields(fields);
    const snapshotHash = computeCertHash(snapshot);
    setIssuedCert(null);

    run({
      key: "issue",
      label: "Issue certificate",
      detail: `${snapshot.studentName} · ${snapshot.certificateSerial}`,
      build: (contract) => contract.issueCertificate(snapshotHash),
      // Reached as soon as the tx is included, not at finality.
      onIncluded: () => setIssuedCert({ fields: snapshot, hash: snapshotHash }),
    });
  }

  function handleDownload() {
    if (!issuedCert) return;
    downloadCertificatePdf(issuedCert.fields, issuedCert.hash, qrRef.current);
  }

  // After a successful issuance the form keeps its values, so a second
  // click would send a duplicate the contract rejects with AlreadyIssued.
  // Block it while the form still describes the certificate just issued;
  // editing any field changes liveHash and re-enables submission.
  const alreadyIssued = Boolean(issuedCert && liveHash === issuedCert.hash);
  const canSubmit = wallet && allFilled && networkOk && !busyKey && !alreadyIssued;

  // QR encodes the SNAPSHOT, so the PDF's QR always matches what was issued.
  const qrPayload = issuedCert ? JSON.stringify(issuedCert.fields) : null;

  return (
    <div className="page issue-page">
      <div className="page-head">
        <h2>Issue a certificate</h2>
        <p className="page-sub">
          Anchors the certificate&apos;s hash on-chain. Requires an authorised
          issuer wallet.
        </p>
      </div>

      <WalletBar
        wallet={wallet}
        chainId={chainId}
        networkOk={networkOk}
        onConnect={connect}
        walletError={walletError}
        note="You can fill the form and watch the hash compute without a wallet — hashing happens in your browser. Only signing needs MetaMask."
        advisory={
          roles.loaded && !roles.isIssuer ? (
            <div className="banner banner-warn">
              <span>
                This wallet is not an authorised issuer — submitting will be
                rejected by the contract.
              </span>
              <InfoTip label="Why is submitting still enabled?">
                <p>
                  Because the rejection is the point: the contract answers with
                  its <strong>NotAuthorisedIssuer</strong> error, proving access
                  control is enforced on-chain rather than by this page. Only a
                  wrong network disables submission — no on-chain rule can catch
                  that.
                </p>
              </InfoTip>
            </div>
          ) : null
        }
      />

      {notice && <div className="banner banner-info">{notice}</div>}

      <div className="card">
        <form onSubmit={handleIssue}>
          <CertificateFields fields={fields} onField={updateField} onDate={updateDate} />

          {liveHash && (
            <div className="live-hash">
              <span className="live-hash-label">
                keccak-256
                <InfoTip label="What is being anchored?">
                  <p>
                    The hash of the six fields, recomputed live as you type. Only
                    this fingerprint goes on-chain — <strong>no student data
                    leaves the browser</strong>, and any verifier with the same
                    six fields reproduces the same hash.
                  </p>
                </InfoTip>
              </span>
              <span className="mono">{liveHash}</span>
            </div>
          )}

          <CanonicalNotice diffs={canonicalDiffs} />

          <button type="submit" className="btn btn-primary issue-submit" disabled={!canSubmit}>
            {busyKey ? "Sending…" : alreadyIssued ? "Already issued" : "Issue certificate"}
          </button>
          <TxTracker status={txStatus} />
        </form>
      </div>

      <IssuedPanel issuedCert={issuedCert} onDownload={handleDownload} />

      {/* Off-screen QR canvas rendered from the snapshot; jsPDF reads it. */}
      {qrPayload && (
        <div ref={qrRef} className="qr-offscreen" aria-hidden="true">
          <QRCodeCanvas value={qrPayload} size={200} />
        </div>
      )}

      {/* Certificates issued by this wallet, read free from the event log. */}
      {roles.isIssuer && (
        <ActivityPanel wallet={wallet} scopes={["issuer"]} refreshKey={activityKey} />
      )}

      <ContractFooter />

      {dialog?.open && (
        <TxResultDialog
          dialog={dialog}
          onClose={dismissDialog}
          successExtra={
            issuedCert && (
              <button type="button" className="btn btn-primary" onClick={handleDownload}>
                Download PDF with QR code
              </button>
            )
          }
        />
      )}
    </div>
  );
}
