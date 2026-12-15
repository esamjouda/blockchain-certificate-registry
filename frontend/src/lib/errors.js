import { ethers } from "ethers";
// The `with { type: "json" }` attribute is required by Node and accepted by Vite.
// Without it this module builds fine but cannot be imported outside the bundler,
// which would put the error decoding beyond the reach of the test suite.
import ABI from "../abi/CertificateRegistry.json" with { type: "json" };

/**
 * Contract error decoding.
 *
 * WHY THIS EXISTS: the pages used to detect failures by string-matching the
 * error name against err.reason / err.message — e.g. msg.includes("NotOwner").
 * ethers never puts the name in either field. For a custom error it reports
 * `execution reverted (unknown custom error)` with reason === null and leaves
 * the 4-byte selector in err.data. So every friendly message was dead code and
 * users saw a raw ethers dump instead.
 *
 * The selector decodes cleanly against the ABI, which is what this module does.
 */

const iface = new ethers.Interface(ABI);

/** Human text for each custom error the contract can raise. */
const MESSAGES = {
  NotCustodian: "Only the custodian can perform this action (governance only).",
  NotRegistrar:
    "Only the registrar can perform this action. Ask the custodian to appoint you.",
  NotPendingCustodian: "Only the proposed new custodian can accept custody.",
  NotAuthorisedIssuer:
    "Your wallet is not an authorised issuer. Ask the registrar to add you.",
  ZeroAddress: "That address is empty (0x000…). Enter a real address.",
  ZeroHash: "The certificate hash is empty. Fill in all six fields.",
  EmptyBatch: "The batch is empty — nothing to issue.",
  AlreadyIssued: "A certificate with this exact data has already been issued.",
  NotIssued: "No certificate with that hash exists on-chain.",
  AlreadyRevoked: "That certificate has already been revoked.",
  IssuerAlreadyAuthorised: "That address is already an authorised issuer.",
  IssuerNotAuthorised: "That address is not currently an authorised issuer.",
  InvalidReason: "Revocation reason must be 1–4.",
};

/**
 * Pull revert data out of whatever shape the provider produced.
 * ethers (JsonRpcProvider) puts it on err.data; MetaMask nests it under the
 * EIP-1193 error object, hence the fallbacks.
 */
function extractRevertData(err) {
  const candidates = [
    err?.data,
    err?.info?.error?.data,
    err?.error?.data,
    err?.error?.error?.data,
    err?.cause?.data,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.startsWith("0x") && c.length >= 10) return c;
    // some providers wrap it one level deeper as { data: "0x…" }
    if (c && typeof c === "object" && typeof c.data === "string" && c.data.startsWith("0x")) {
      return c.data;
    }
  }
  return null;
}

/**
 * @returns {{ name: string|null, message: string }}
 */
export function decodeContractError(err) {
  const data = extractRevertData(err);
  if (data) {
    try {
      const parsed = iface.parseError(data);
      if (parsed) {
        return {
          name: parsed.name,
          message: MESSAGES[parsed.name] || `Contract rejected the call: ${parsed.name}`,
        };
      }
    } catch {
      // not one of ours — fall through
    }
  }

  // Hardhat's in-process provider enriches the text instead of sending data,
  // and users can also reject the MetaMask prompt. Handle both.
  const raw = err?.reason || err?.shortMessage || err?.message || String(err);

  for (const name of Object.keys(MESSAGES)) {
    if (raw.includes(name)) return { name, message: MESSAGES[name] };
  }
  if (err?.code === "ACTION_REJECTED" || /user (rejected|denied)/i.test(raw)) {
    return { name: "UserRejected", message: "You rejected the transaction in your wallet." };
  }

  // Safety net. ethers treats any non-address string as a possible ENS name and
  // tries to resolve it; a chain without an ENS registry then reports "network
  // does not support ENS", which says nothing about the actual mistake. This
  // fires before the contract is called, so it also masks whatever revert the
  // user was expecting. Inputs are validated up front (lib/validate.js) — this
  // catches anything that slips past.
  if (/does not support ENS|unconfigured name|UNCONFIGURED_NAME/i.test(raw)) {
    return {
      name: "InvalidAddress",
      message:
        "That does not look like a valid address. Check for a missing character " +
        "or a truncated paste — an address is 42 characters starting with 0x.",
    };
  }

  return { name: null, message: raw };
}
