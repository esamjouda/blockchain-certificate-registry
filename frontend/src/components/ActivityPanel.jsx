import { useState, useEffect } from "react";
import { getReadOnlyContract } from "../lib/contract";
import { explorerTxUrl } from "../lib/chain";
import { fetchActivity, shortAddr } from "../lib/activity";
import InfoTip from "./InfoTip";
import "./ActivityPanel.css";

/**
 * "My on-chain activity", scoped to the connected address acting in the
 * given role(s). Refreshes on three triggers:
 *   1. the page bumps `refreshKey` after a successful action,
 *   2. the Refresh button (internal nonce),
 *   3. an account switch — `wallet` is part of the request key, so a new
 *      identity re-runs the query instead of rendering the previous key's
 *      history under the new identity (a stale-identity bug fixed earlier).
 *
 * State shape: `result` is stamped with the request key it answered. A result
 * whose key differs from the current request key is stale, which IS the loading
 * state — no synchronous setState inside the effect, no cascading renders.
 */
const DEPLOY_BLOCK = Number(import.meta.env.VITE_DEPLOY_BLOCK || 0);

export default function ActivityPanel({ wallet, scopes, refreshKey }) {
  const scopesKey = (scopes || []).join("+");
  const requestKey = `${wallet}|${scopesKey}|${refreshKey}`;
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState(null); // { key, rows } | { key, error }

  useEffect(() => {
    if (!wallet || !scopesKey) return;
    let cancelled = false;
    (async () => {
      try {
        const contract = getReadOnlyContract();
        const rows = await fetchActivity(contract, wallet, scopesKey.split("+"), DEPLOY_BLOCK);
        if (!cancelled) setResult({ key: `${requestKey}|${nonce}`, rows });
      } catch (e) {
        if (!cancelled) setResult({ key: `${requestKey}|${nonce}`, error: e?.message || String(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [wallet, scopesKey, refreshKey, requestKey, nonce]);

  if (!wallet || !scopesKey) return null;

  const current = result && result.key === `${requestKey}|${nonce}` ? result : null;
  const loading = !current;
  const rows = current?.rows || [];

  return (
    <section className="card activity-panel">
      <div className="activity-head">
        <h3>My on-chain activity</h3>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setNonce((n) => n + 1)}
          disabled={loading}
        >
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>
      <p className="activity-scope">
        Signed by <span className="mono">{shortAddr(wallet)}</span> as{" "}
        {scopesKey.split("+").join(" and ")}
        <InfoTip label="Where this list comes from">
          <p>
            Reconstructed live from the contract&apos;s <strong>event log</strong> by
            a free read-only query, filtered to events this address signed. Nothing
            is stored off-chain — the chain itself is the audit trail.
          </p>
        </InfoTip>
      </p>

      {current?.error && (
        <p className="activity-error">Could not load activity: {current.error}</p>
      )}
      {current && !current.error && rows.length === 0 && (
        <p className="activity-empty">No on-chain actions by this address yet.</p>
      )}

      {rows.length > 0 && (
        <ul className="activity-list">
          {rows.map((r) => {
            const txUrl = explorerTxUrl(r.txHash);
            const when = r.timestamp
              ? new Date(r.timestamp * 1000).toLocaleString()
              : "";
            return (
              <li key={r.id} className="activity-row">
                <span className={`activity-badge kind-${r.kind}`}>{r.badge}</span>
                <span className="activity-title">{r.title}</span>
                <span className="activity-meta">
                  {when}
                  {" · "}
                  {txUrl ? (
                    <a href={txUrl} target="_blank" rel="noopener noreferrer">
                      tx
                    </a>
                  ) : (
                    <span className="mono">{r.txHash.slice(0, 10)}…</span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
