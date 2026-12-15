/**
 * Chain identity and block-explorer links.
 *
 * Previously each page hardcoded https://sepolia.etherscan.io, which produces
 * dead links on a local chain. Explorer base is now derived from
 * the chain id, and returns null where no explorer exists (a local dev chain) so
 * callers can render plain text instead of a link that goes nowhere.
 */

export const EXPECTED_CHAIN_ID = import.meta.env.VITE_CHAIN_ID || "31337";

const EXPLORERS = {
  "1": "https://etherscan.io",
  "11155111": "https://sepolia.etherscan.io",
  "17000": "https://holesky.etherscan.io",
};

const CHAIN_NAMES = {
  "1": "Ethereum Mainnet",
  "11155111": "Sepolia",
  "17000": "Holesky",
  "31337": "Hardhat Local",
};

export function chainName(chainId = EXPECTED_CHAIN_ID) {
  return CHAIN_NAMES[String(chainId)] || `Chain ${chainId}`;
}

/** Explorer base URL, or null when this chain has no explorer. */
export function explorerBase(chainId = EXPECTED_CHAIN_ID) {
  return EXPLORERS[String(chainId)] || null;
}

export function explorerTxUrl(txHash, chainId = EXPECTED_CHAIN_ID) {
  const base = explorerBase(chainId);
  return base ? `${base}/tx/${txHash}` : null;
}

export function explorerAddressUrl(address, chainId = EXPECTED_CHAIN_ID) {
  const base = explorerBase(chainId);
  return base ? `${base}/address/${address}` : null;
}
