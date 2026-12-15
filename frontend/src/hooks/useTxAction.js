import { useState, useRef, useEffect, useCallback } from "react";
import { getSignerContract } from "../lib/contract";
import { trackTransaction } from "../lib/txStatus";
import { decodeContractError } from "../lib/errors";

/**
 * The one write path. Issue has a single action and Admin has six, but every
 * write wants identical machinery: build the call, track it, surface the
 * outcome front-and-centre, keep a compact per-action status alive afterwards,
 * and stop stale confirmation polls. Two hand-rolled copies of that machinery
 * is how the pages drifted apart in the first place.
 *
 * Control flow resumes at INCLUSION, not finality (see lib/txStatus.js) — the
 * `onIncluded` callback and the post-write refresh both run the moment the
 * transaction is in a block, while depth and finality keep streaming into the
 * same status object as pure display.
 *
 * Outcome presentation: a centred dialog (`dialog`) narrates the current
 * attempt from signature to finality; `statuses[key]` keeps feeding the
 * per-action inline tracker after the dialog is dismissed. Both read from the
 * same tracker callback, so they cannot disagree.
 *
 * One deliberate asymmetry: a wallet rejection never opens the dialog. The
 * user just closed one popup — answering with another is noise. It lands in
 * `notice` for a quiet inline line instead. A decoded REVERT, by contrast, is
 * exactly what the dialog is for: NotRegistrar centre-screen is the
 * access-control demo.
 */
export function useTxAction({ onAfterWrite } = {}) {
  const [statuses, setStatuses] = useState({}); // action key -> tracker status
  const [dialog, setDialog] = useState(null);   // { runId, key, label, detail, status, error, open }
  const [notice, setNotice] = useState(null);   // quiet inline outcome (wallet rejection)
  const [busyKey, setBusyKey] = useState(null);

  // Stoppers keyed by action, so repeating an action replaces its own poll
  // instead of accumulating a dead timer each time. All stopped on unmount.
  const stoppersRef = useRef({});
  const runIdRef = useRef(0);

  useEffect(() => {
    const stoppers = stoppersRef.current;
    return () => {
      Object.values(stoppers).forEach((stop) => stop());
    };
  }, []);

  const run = useCallback(
    async ({ key, label, detail, build, onIncluded }) => {
      setNotice(null);
      setBusyKey(key);
      const runId = ++runIdRef.current;
      // The dialog opens before the signature prompt: while MetaMask is up, the
      // page underneath says what is being waited for.
      setDialog({ runId, key, label, detail, status: null, error: null, open: true });

      try {
        const contract = await getSignerContract();

        if (stoppersRef.current[key]) stoppersRef.current[key]();

        const update = (status) => {
          setStatuses((m) => ({ ...m, [key]: status }));
          // Guarded by runId: a late poll tick from a previous attempt must not
          // write into a newer attempt's dialog.
          setDialog((d) => (d && d.runId === runId ? { ...d, status } : d));
        };

        const { stop } = await trackTransaction(build(contract), contract, update);
        stoppersRef.current[key] = stop;

        onIncluded?.();
        onAfterWrite?.();
        return true;
      } catch (err) {
        const decoded = decodeContractError(err);
        if (decoded.name === "UserRejected") {
          setDialog((d) => (d && d.runId === runId ? null : d));
          setNotice(decoded.message);
        } else {
          setDialog((d) =>
            d && d.runId === runId ? { ...d, error: decoded, open: true } : d
          );
        }
        return false;
      } finally {
        setBusyKey(null);
      }
    },
    [onAfterWrite]
  );

  const dismissDialog = useCallback(() => {
    setDialog((d) => (d ? { ...d, open: false } : null));
  }, []);

  const dismissNotice = useCallback(() => setNotice(null), []);

  return { run, statuses, busyKey, dialog, dismissDialog, notice, dismissNotice };
}
