import { ethers } from "ethers";
import ABI from "../abi/CertificateRegistry.json";
import { EXPECTED_CHAIN_ID } from "./chain";

export const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS;
const RPC_URL = import.meta.env.VITE_SEPOLIA_RPC;

function assertConfigured() {
  if (!CONTRACT_ADDRESS) {
    throw new Error(
      "VITE_CONTRACT_ADDRESS is not set. Create frontend/.env (see README) and restart the dev server."
    );
  }
}

// READ-ONLY — verification. No wallet, no MetaMask, no gas.
export function getReadOnlyContract() {
  assertConfigured();
  if (!RPC_URL) {
    throw new Error(
      "VITE_SEPOLIA_RPC is not set. Create frontend/.env (see README) and restart the dev server."
    );
  }
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  return new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);
}

// SIGNER — admin and issuer actions only.
export async function getSignerContract() {
  assertConfigured();
  if (!window.ethereum) throw new Error("MetaMask not detected");

  const provider = new ethers.BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);

  // Defence in depth: the UI gates submission on the network check, but a user
  // can switch chains between clicking and signing. A write sent to a chain
  // where this address holds no contract does NOT revert — it mines as a
  // successful no-op, which the UI would report as a successful issuance.
  const network = await provider.getNetwork();
  if (network.chainId.toString() !== EXPECTED_CHAIN_ID) {
    throw new Error(
      `Wrong network: wallet is on chain ${network.chainId}, this app expects ${EXPECTED_CHAIN_ID}.`
    );
  }

  const signer = await provider.getSigner();
  return new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
}
