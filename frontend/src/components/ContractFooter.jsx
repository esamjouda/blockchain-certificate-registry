import { CONTRACT_ADDRESS } from "../lib/contract";
import { chainName, explorerAddressUrl } from "../lib/chain";
import CopyChip from "./CopyChip";

/**
 * Every page states which contract it is talking to — a verifier who cannot
 * see the contract address has no way to check they are being shown the real
 * registry. The explorer link renders only where the chain has an explorer
 * (a hardcoded Etherscan link is a dead link on a local chain).
 */
export default function ContractFooter() {
  const url = explorerAddressUrl(CONTRACT_ADDRESS);
  return (
    <footer className="contract-footer">
      <span>Registry contract on {chainName()}:</span>
      <CopyChip value={CONTRACT_ADDRESS} label="contract address" />
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer">
          view on explorer
        </a>
      )}
    </footer>
  );
}
