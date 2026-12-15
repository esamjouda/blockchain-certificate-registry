import { useState } from "react";
import { getReadOnlyContract } from "../../lib/contract";
import { computeCertHash } from "../../lib/certHash";
import { decodeContractError } from "../../lib/errors";

const STATUS = { NONE: 0, VALID: 1, REVOKED: 2, EXPIRED: 3 };

/**
 * The verification state machine. Everything here runs through the read-only
 * provider: no wallet, no gas, no prompt — being free is the feature, so the
 * data path must never touch a signer.
 *
 * `verify` takes the fields explicitly rather than reading component state, so
 * the QR scanner can verify the values it just decoded without waiting for a
 * re-render.
 */
export function useVerification() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function verify(input) {
    setError(null);
    setResult(null);
    setLoading(true);

    try {
      const contract = getReadOnlyContract();
      const hash = computeCertHash(input);
      const [isValid, status] = await contract.verifyCertificate(hash);
      const statusNum = Number(status);

      // Branch on the contract's own isValid first. Previously this was a
      // statusNum chain with a fallthrough `else` treated as VALID, so an
      // Expired certificate would have rendered as "authentic and active".
      if (isValid) {
        const cert = await contract.getCertificate(hash);
        const issuerInfo = await contract.issuers(cert.issuer);
        setResult({
          state: "valid",
          hash,
          issuer: cert.issuer,
          issuerName: issuerInfo.name,
          issuedAt: new Date(Number(cert.issuedAt) * 1000),
        });
        return;
      }

      if (statusNum === STATUS.NONE) {
        setResult({ state: "not-found", hash });
        return;
      }

      const cert = await contract.getCertificate(hash);
      const issuerInfo = await contract.issuers(cert.issuer);
      const common = {
        hash,
        issuer: cert.issuer,
        issuerName: issuerInfo.name,
        issuedAt: new Date(Number(cert.issuedAt) * 1000),
      };

      if (statusNum === STATUS.REVOKED) {
        setResult({
          ...common,
          state: "revoked",
          revokedAt: new Date(Number(cert.revokedAt) * 1000),
          revokedBy: cert.revokedBy,
          reason: Number(cert.reason),
        });
      } else if (statusNum === STATUS.EXPIRED) {
        setResult({ ...common, state: "expired" });
      } else {
        setResult({ ...common, state: "unknown", statusNum });
      }
    } catch (err) {
      setError("Verification failed: " + decodeContractError(err).message);
    } finally {
      setLoading(false);
    }
  }

  return { verify, result, loading, error };
}
