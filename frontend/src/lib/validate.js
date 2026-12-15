import { ethers } from "ethers";

/**
 * Client-side input validation for the Admin forms.
 *
 * WHY THIS MATTERS BEYOND TIDINESS: ethers treats any string that is not a valid
 * address as a possible ENS name and tries to resolve it. A local chain has no ENS
 * registry, so a mistyped address fails with "network does not support ENS" —
 * before the contract is ever called. That masks the real `NotRegistrar` /
 * `NotAuthorisedIssuer` revert, which is precisely the thing the demo needs to
 * show. Catching malformed input here keeps the on-chain rejection visible.
 *
 * Both return null when the value is acceptable, or a message to display.
 * Empty is treated as "not yet filled" rather than an error — `required` on the
 * input handles that, and complaining before the user has typed is noise.
 */

export function addressError(value) {
  const v = (value ?? "").trim();
  if (v === "") return null;
  if (!v.startsWith("0x")) return "Must start with 0x.";
  if (!/^0x[0-9a-fA-F]*$/.test(v)) return "Contains characters that are not hex.";
  if (v.length !== 42) return `An address is 42 characters — this is ${v.length}.`;
  // Catches a mistyped character inside an otherwise well-formed checksummed
  // address, which the length and hex checks above would both pass.
  if (!ethers.isAddress(v)) return "Not a valid address (checksum does not match).";
  return null;
}

export function hashError(value) {
  const v = (value ?? "").trim();
  if (v === "") return null;
  if (!v.startsWith("0x")) return "Must start with 0x.";
  if (!/^0x[0-9a-fA-F]*$/.test(v)) return "Contains characters that are not hex.";
  if (v.length !== 66) return `A certificate hash is 66 characters — this is ${v.length}.`;
  return null;
}
