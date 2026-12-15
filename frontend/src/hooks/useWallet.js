import { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import { EXPECTED_CHAIN_ID } from "../lib/chain";

/**
 * The single source of truth for wallet identity and network, shared by the app
 * shell and both wallet pages.
 *
 * WHY THIS EXISTS: the header and the pages previously tracked the connected
 * account separately. The header read `eth_accounts` on mount, so it knew about an
 * existing connection; the pages only learned of one when the user clicked
 * Connect. On a page load with MetaMask already connected, the header showed
 * "Issuer" while the page below still showed "Connect MetaMask".
 *
 * `eth_accounts` reports an existing connection WITHOUT prompting — unlike
 * `eth_requestAccounts`, which `connect()` uses for the deliberate action.
 */
export function useWallet() {
  const [wallet, setWallet] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [walletError, setWalletError] = useState(null);

  const normalise = (accounts) =>
    accounts && accounts.length ? ethers.getAddress(accounts[0]) : null;

  useEffect(() => {
    if (!window.ethereum) return undefined;
    let cancelled = false;

    (async () => {
      try {
        const [accounts, hexChain] = await Promise.all([
          window.ethereum.request({ method: "eth_accounts" }),
          window.ethereum.request({ method: "eth_chainId" }),
        ]);
        if (cancelled) return;
        setWallet(normalise(accounts));
        setChainId(BigInt(hexChain).toString());
      } catch {
        /* wallet locked or unavailable — stay disconnected */
      }
    })();

    const onAccountsChanged = (accounts) => {
      setWallet(normalise(accounts));
      setWalletError(null);
    };
    const onChainChanged = (hexChain) => setChainId(BigInt(hexChain).toString());

    window.ethereum.on("accountsChanged", onAccountsChanged);
    window.ethereum.on("chainChanged", onChainChanged);

    return () => {
      cancelled = true;
      window.ethereum.removeListener?.("accountsChanged", onAccountsChanged);
      window.ethereum.removeListener?.("chainChanged", onChainChanged);
    };
  }, []);

  const connect = useCallback(async () => {
    setWalletError(null);
    if (!window.ethereum) {
      setWalletError("MetaMask not detected.");
      return;
    }
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
      setWallet(normalise(accounts));
      const hexChain = await window.ethereum.request({ method: "eth_chainId" });
      setChainId(BigInt(hexChain).toString());
    } catch (err) {
      setWalletError(err?.message || "Wallet connection failed.");
    }
  }, []);

  // Only meaningful once connected — warning about the network before the user
  // has connected anything is noise.
  const networkOk = !wallet || chainId === null || chainId === EXPECTED_CHAIN_ID;

  return { wallet, chainId, networkOk, connect, walletError };
}

/**
 * Re-open MetaMask's account picker for this site.
 *
 * `eth_requestAccounts` returns silently once a site has any permission, so a
 * second "Connect" click cannot add accounts that were left unticked the first
 * time — and MetaMask only emits `accountsChanged` for accounts it has shared.
 * Under single-profile staging, one unticked account means switching to it looks
 * like a disconnect. `wallet_requestPermissions` forces the picker back open.
 */
export async function requestAccountPermissions() {
  if (!window.ethereum) return false;
  try {
    await window.ethereum.request({
      method: "wallet_requestPermissions",
      params: [{ eth_accounts: {} }],
    });
    return true;
  } catch {
    // User dismissed the picker, or the wallet does not support the method.
    return false;
  }
}
