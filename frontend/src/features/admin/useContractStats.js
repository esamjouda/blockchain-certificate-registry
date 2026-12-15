import { useState, useEffect, useCallback } from "react";
import { getReadOnlyContract } from "../../lib/contract";

/**
 * The two counters. Free `view` calls through the read-only provider — they
 * load before any wallet is connected, which is deliberate and demonstrable:
 * reading a public chain costs nothing.
 *
 * (The officeholder addresses come from useRoles, which owns identity — one
 * source of truth across the wallet pages.)
 */
export function useContractStats() {
  const [stats, setStats] = useState({ totalIssued: 0n, totalRevoked: 0n });

  const load = useCallback(async () => {
    try {
      const contract = getReadOnlyContract();
      const [issued, revoked] = await Promise.all([
        contract.totalIssued(),
        contract.totalRevoked(),
      ]);
      setStats({ totalIssued: issued, totalRevoked: revoked });
    } catch {
      // RPC unreachable — keep what we have rather than blanking the page.
    }
  }, []);

  // Async call with a cancellation flag rather than setState directly in the
  // effect body (react/set-state-in-effect).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const contract = getReadOnlyContract();
        const [issued, revoked] = await Promise.all([
          contract.totalIssued(),
          contract.totalRevoked(),
        ]);
        if (!cancelled) setStats({ totalIssued: issued, totalRevoked: revoked });
      } catch {
        // RPC unreachable at mount — leave the defaults.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { stats, reloadStats: load };
}
