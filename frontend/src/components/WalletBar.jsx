import { chainName } from "../lib/chain";
import { EXPECTED_CHAIN_ID } from "../lib/chain";
import CopyChip from "./CopyChip";
import "./WalletBar.css";

/**
 * Wallet state for the two signing pages, in one place.
 *
 * Distinguishes the two failure modes on purpose:
 *  - wrong NETWORK is a hard gate (banner-error, and callers disable submit):
 *    no on-chain guard protects against it — a write on the wrong chain mines
 *    as a silent no-op, so stopping it client-side is the only stop there is;
 *  - wrong ROLE is an advisory only (`advisory` slot, banner-warn): the
 *    contract's NotRegistrar/NotAuthorisedIssuer revert IS the access control,
 *    and blocking the click would hide the very evidence that it works.
 */
export default function WalletBar({
  wallet,
  chainId,
  networkOk,
  onConnect,
  walletError,
  note,
  advisory,
}) {
  if (!wallet) {
    return (
      <div className="walletbar">
        <div className="walletbar-connect">
          <button type="button" className="btn btn-primary" onClick={onConnect}>
            Connect MetaMask
          </button>
          {note && <p className="walletbar-note">{note}</p>}
        </div>
        {walletError && <div className="banner banner-error">{walletError}</div>}
      </div>
    );
  }

  return (
    <div className="walletbar">
      <div className="walletbar-row">
        <span className={`walletbar-dot ${networkOk ? "ok" : "bad"}`} aria-hidden="true" />
        <CopyChip value={wallet} label="connected address" />
        <span className={`pill ${networkOk ? "pill-neutral" : "pill-danger"}`}>
          {chainName(chainId)}
        </span>
      </div>
      {!networkOk && (
        <div className="banner banner-error" role="alert">
          Wrong network — this registry lives on {chainName(EXPECTED_CHAIN_ID)}.
          Switch in MetaMask; submitting is disabled until then.
        </div>
      )}
      {networkOk && advisory}
      {walletError && <div className="banner banner-error">{walletError}</div>}
    </div>
  );
}
