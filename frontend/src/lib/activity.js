/**
 * Per-role activity log, query side.
 *
 * Everything here reads the EVENT LOG through the read-only provider: activity is
 * reconstructed from indexed event params, never from extra contract storage. This
 * is the "events are the audit trail" design doing real work — and it is
 * only possible because every state-changing event records its ACTOR as an indexed
 * param. Reads are free: no wallet prompt, no gas.
 *
 * Deliberately framework-free and env-free (no imports, no import.meta.env) so the
 * Hardhat test suite can exercise the real module the way it exercises certHash.js.
 * The component supplies the contract, address and fromBlock.
 */

export const REASON_LABELS = {
  1: "administrative error",
  2: "academic misconduct",
  3: "superseded / reissued",
  4: "other",
};

export function shortAddr(a) {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
}

export function shortHash(h) {
  return h ? `${h.slice(0, 10)}…${h.slice(-6)}` : "";
}

const ZERO = "0x0000000000000000000000000000000000000000";

/**
 * queryFilter with a chunked fallback. Local nodes and most RPCs answer a single
 * deploy→latest query; some hosted Sepolia RPCs cap eth_getLogs ranges, in which
 * case we walk the range in windows rather than failing.
 *
 * The primary path passes the "latest" TAG and lets the node resolve it
 * server-side. Resolving it client-side via getBlockNumber() looks equivalent
 * but is not: ethers caches getBlockNumber for ~250ms, so a fetch fired
 * immediately after a transaction's inclusion could use a stale head and
 * silently exclude the very block that fetch exists to show. Caught live by
 * the stage-2 probe: a custody handover at block 8 was invisible to a panel
 * refreshed in the same tick. Only the chunked fallback needs a numeric head.
 */
async function queryRange(contract, filter, fromBlock) {
  const start = Number(fromBlock) || 0;
  try {
    return await contract.queryFilter(filter, start, "latest");
  } catch {
    const provider = contract.runner?.provider ?? contract.runner;
    const latest = await provider.getBlockNumber();
    const CHUNK = 9000;
    const out = [];
    for (let from = start; from <= latest; from += CHUNK + 1) {
      const to = Math.min(from + CHUNK, latest);
      out.push(...(await contract.queryFilter(filter, from, to)));
    }
    return out;
  }
}

/**
 * @param contract  ethers Contract on a read-only provider
 * @param address   the connected wallet — the ACTOR the log is scoped to
 * @param scopes    array drawn from "issuer" | "registrar" | "custodian"
 * @param fromBlock deployment block (VITE_DEPLOY_BLOCK) — never scan from genesis
 * @returns rows sorted newest-first: { id, kind, badge, title, timestamp, txHash, blockNumber }
 */
export async function fetchActivity(contract, address, scopes, fromBlock) {
  const f = contract.filters;
  const jobs = [];
  const add = (filter, map) =>
    jobs.push(queryRange(contract, filter, fromBlock).then((evs) => evs.map(map)));

  if (scopes.includes("issuer")) {
    add(f.CertificateIssued(null, address), (ev) => ({
      kind: "issued",
      badge: "Issued",
      title: `Certificate ${shortHash(ev.args.certHash)}`,
      ev,
    }));
  }

  if (scopes.includes("registrar")) {
    add(f.IssuerAdded(null, address), (ev) => ({
      kind: "issuer-added",
      badge: "Authorised",
      title: `Issuer "${ev.args.name}" (${shortAddr(ev.args.issuer)})`,
      ev,
    }));
    add(f.IssuerRevoked(null, address), (ev) => ({
      kind: "issuer-revoked",
      badge: "De-authorised",
      title: `Issuer ${shortAddr(ev.args.issuer)}`,
      ev,
    }));
    add(f.CertificateRevoked(null, address), (ev) => ({
      kind: "cert-revoked",
      badge: "Revoked",
      title: `Certificate ${shortHash(ev.args.certHash)} — ${
        REASON_LABELS[Number(ev.args.reason)] || `reason ${ev.args.reason}`
      }`,
      ev,
    }));
  }

  if (scopes.includes("custodian")) {
    add(f.RegistrarChanged(null, null, address), (ev) => ({
      kind: "registrar-changed",
      badge: "Appointed",
      title:
        ev.args.previousRegistrar === ZERO
          ? `Registrar initialised at deployment (${shortAddr(ev.args.newRegistrar)})`
          : `Registrar ${shortAddr(ev.args.newRegistrar)} (was ${shortAddr(ev.args.previousRegistrar)})`,
      ev,
    }));
    add(f.CustodyTransferProposed(address, null), (ev) => ({
      kind: "custody-proposed",
      badge: "Proposed",
      title: `Custody transfer to ${shortAddr(ev.args.proposedCustodian)}`,
      ev,
    }));
    // Custody handovers involving this key, from either side.
    add(f.CustodyTransferred(address, null), (ev) => ({
      kind: "custody-out",
      badge: "Handed over",
      title: `Custody to ${shortAddr(ev.args.newCustodian)}`,
      ev,
    }));
    add(f.CustodyTransferred(null, address), (ev) => ({
      kind: "custody-in",
      badge: "Accepted",
      title:
        ev.args.previousCustodian === ZERO
          ? "Custody at deployment"
          : `Custody from ${shortAddr(ev.args.previousCustodian)}`,
      ev,
    }));
  }

  const rows = (await Promise.all(jobs)).flat();

  // Dedupe (the two custody queries can overlap on a self-transfer), then map to
  // plain rows using event args only — every event carries a uint64 timestamp
  // precisely so this needs no per-row getBlock call.
  const seen = new Set();
  const out = [];
  for (const { kind, badge, title, ev } of rows) {
    const id = `${ev.transactionHash}:${ev.index}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      kind,
      badge,
      title,
      timestamp: Number(ev.args.timestamp),
      txHash: ev.transactionHash,
      blockNumber: ev.blockNumber,
      logIndex: ev.index,
    });
  }

  out.sort((a, b) => b.blockNumber - a.blockNumber || b.logIndex - a.logIndex);
  return out;
}
