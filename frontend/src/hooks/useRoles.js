import { useState, useEffect, useCallback } from "react";
import { getReadOnlyContract } from "../lib/contract";

const EMPTY = {
  custodian: "",
  registrar: "",
  pendingCustodian: "",
  issuerName: "",
  isCustodian: false,
  isRegistrar: false,
  isIssuer: false,
  isPendingCustodian: false,
  loaded: false,
};

const ZERO = "0x0000000000000000000000000000000000000000";

const same = (a, b) => Boolean(a && b && a.toLowerCase() === b.toLowerCase());

/**
 * Resolve what the connected wallet is allowed to do.
 *
 * Under the single-profile staging, identity is a RUNTIME INPUT: the user switches
 * MetaMask accounts mid-session and the page must follow. So this re-runs whenever
 * `wallet` changes — the pages pass the address their `accountsChanged` listener
 * maintains, which makes that listener load-bearing flow infrastructure rather than
 * defensive tidying.
 *
 * All four reads are free `view` calls through the read-only provider: no wallet
 * prompt, no gas, and it works before the user connects anything.
 */
export function useRoles(wallet) {
  const [roles, setRoles] = useState(EMPTY);

  const read = useCallback(async () => {
    const c = getReadOnlyContract();
    const [custodian, registrar, pendingCustodian, issuerRecord] = await Promise.all([
      c.custodian(),
      c.registrar(),
      c.pendingCustodian(),
      wallet ? c.issuers(wallet) : Promise.resolve(null),
    ]);

    return {
      custodian,
      registrar,
      pendingCustodian: pendingCustodian === ZERO ? "" : pendingCustodian,
      issuerName: issuerRecord?.authorised ? issuerRecord.name : "",
      isCustodian: same(wallet, custodian),
      isRegistrar: same(wallet, registrar),
      isIssuer: Boolean(issuerRecord?.authorised),
      isPendingCustodian: pendingCustodian !== ZERO && same(wallet, pendingCustodian),
      loaded: true,
    };
  }, [wallet]);

  // Async IIFE with a cancellation flag rather than an async call in the effect
  // body — avoids react/set-state-in-effect and stale writes on fast switching.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const next = await read();
        if (!cancelled) setRoles(next);
      } catch {
        if (!cancelled) setRoles({ ...EMPTY, loaded: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [read]);

  const refreshRoles = useCallback(async () => {
    try {
      setRoles(await read());
    } catch {
      /* RPC unreachable — keep what we have */
    }
  }, [read]);

  return { ...roles, refreshRoles };
}

/** Human label for the connected wallet, used by the role chip. */
export function roleLabels(roles) {
  const out = [];
  if (roles.isCustodian) out.push({ key: "custodian", text: "Custodian", hint: "governance" });
  if (roles.isRegistrar) out.push({ key: "registrar", text: "Registrar", hint: "academic administration" });
  if (roles.isIssuer) {
    out.push({ key: "issuer", text: "Issuer", hint: roles.issuerName || "may issue certificates" });
  }
  return out;
}
