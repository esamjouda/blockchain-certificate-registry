/**
 * Transaction progress tracking.
 *
 * TWO CHANGES FROM THE ORIGINAL, both deliberate:
 *
 * 1. It resolves at INCLUSION, not at finality. Previously the returned promise
 *    only resolved once a confirmation threshold was reached, and every caller
 *    was written as `await trackTransaction(...); setSuccess(); loadStats();`.
 *    On a local node — where blocks are mined only when a transaction arrives —
 *    confirmations never advanced, so all post-await code was dead. Control flow
 *    now continues as soon as the transaction is in a block; depth and finality
 *    keep updating afterwards as pure display.
 *
 * 2. Finality is read from the chain, not guessed from block depth. Ethereum
 *    finality attaches to epoch checkpoints, not to distance from your
 *    transaction, so no fixed number of confirmations describes it (the true
 *    wait is ~33-64 slots depending where in the epoch the tx landed). The
 *    `finalized` block tag returns the beacon chain's finalized checkpoint
 *    directly, so we compare against that instead of hardcoding a constant.
 *
 * onUpdate receives: { state, txHash, blockNumber?, confirmations, finalized }
 * state: "pending" | "included" | "confirming" | "finalised"
 *
 * Returns { receipt, stop } — callers MUST call stop() on unmount, otherwise the
 * poll keeps running after the component is gone.
 */

const POLL_MS = 12_000;

// One epoch. Shown as a depth milestone, NOT as a finality claim.
export const CONFIRMATION_MILESTONE = 32;

export async function trackTransaction(txPromise, contract, onUpdate) {
  const tx = await txPromise;
  onUpdate({ state: "pending", txHash: tx.hash, confirmations: 0, finalized: false });

  // A transaction can pass gas estimation and still revert once mined — e.g. two
  // issuers racing on the same certificate hash. Without this the badge would sit
  // on "Pending" forever while the caller's catch showed the real error.
  let receipt;
  try {
    receipt = await tx.wait(1);
  } catch (err) {
    onUpdate({ state: "failed", txHash: tx.hash, confirmations: 0, finalized: false });
    throw err;
  }

  onUpdate({
    state: "included",
    txHash: tx.hash,
    blockNumber: receipt.blockNumber,
    confirmations: 1,
    finalized: false,
  });

  const provider = contract.runner?.provider;
  let timer = null;

  const stop = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  if (provider) {
    const poll = async () => {
      try {
        const current = await provider.getBlockNumber();
        const confirmations = current - receipt.blockNumber + 1;

        let finalized = false;
        try {
          const fin = await provider.getBlock("finalized");
          finalized = !!fin && receipt.blockNumber <= fin.number;
        } catch {
          // Node predates the merge tags or doesn't support them — depth only.
        }

        onUpdate({
          state: finalized ? "finalised" : "confirming",
          txHash: tx.hash,
          blockNumber: receipt.blockNumber,
          confirmations,
          finalized,
        });

        if (finalized) stop();
      } catch {
        // Transient RPC failure — skip this tick, try again next interval.
      }
    };

    timer = setInterval(poll, POLL_MS);
    poll(); // don't wait a full interval for the first reading
  }

  return { receipt, stop };
}
