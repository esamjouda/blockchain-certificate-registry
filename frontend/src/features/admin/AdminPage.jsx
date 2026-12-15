import { useState } from "react";
import WalletBar from "../../components/WalletBar";
import ContractFooter from "../../components/ContractFooter";
import Field from "../../components/Field";
import InfoTip from "../../components/InfoTip";
import TxTracker from "../../components/TxTracker";
import TxResultDialog from "../../components/TxResultDialog";
import ActivityPanel from "../../components/ActivityPanel";
import StatsPanel from "./StatsPanel";
import ActionCard from "./ActionCard";
import { useContractStats } from "./useContractStats";
import { useWallet } from "../../hooks/useWallet";
import { useSharedRoles } from "../../app/rolesContext";
import { useTxAction } from "../../hooks/useTxAction";
import { addressError, hashError } from "../../lib/validate";
import { shortAddr, shortHash, REASON_LABELS } from "../../lib/activity";
import "./admin.css";

const REASON_OPTIONS = [1, 2, 3, 4];

const EMPTY_FORM = {
  registrarAddr: "",
  custodyAddr: "",
  issuerAddr: "",
  issuerName: "",
  revokeIssuerAddr: "",
  certHash: "",
  reason: 1,
};

export default function AdminPage() {
  const { wallet, chainId, networkOk, connect, walletError } = useWallet();
  // Role resolution, re-run whenever the connected account changes.
  const roles = useSharedRoles();
  const { isCustodian, isRegistrar, isPendingCustodian } = roles;
  const { stats, reloadStats } = useContractStats();
  // Bumped after any successful write so the activity panel reloads.
  const [activityKey, setActivityKey] = useState(0);

  const { run, statuses, busyKey, dialog, dismissDialog, notice } = useTxAction({
    // A write can change who holds a role (setRegistrar, acceptCustody) and
    // always adds a log entry — re-read both rather than assume.
    onAfterWrite: async () => {
      await reloadStats();
      await roles.refreshRoles();
      setActivityKey((k) => k + 1);
    },
  });

  const [form, setForm] = useState(EMPTY_FORM);
  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));
  const clear = (...names) =>
    setForm((f) => {
      const next = { ...f };
      names.forEach((n) => (next[n] = EMPTY_FORM[n]));
      return next;
    });

  // A3a, extended: validate every hex input before it reaches ethers. A
  // malformed address would otherwise fail as "network does not support ENS" —
  // masking the NotRegistrar / NotCustodian revert the demo needs to show.
  // addressError includes the EIP-55 checksum test.
  const errors = {
    registrarAddr: addressError(form.registrarAddr),
    custodyAddr: addressError(form.custodyAddr),
    issuerAddr: addressError(form.issuerAddr),
    revokeIssuerAddr: addressError(form.revokeIssuerAddr),
    certHash: hashError(form.certHash),
  };

  // Gate on the NETWORK only (a wrong-chain write mines as a silent
  // no-op — nothing on-chain can catch it). Never gate on role: the reverts
  // are the access control, demonstrably enforced by the contract itself.
  const canSubmit = Boolean(wallet) && networkOk && !busyKey;

  const submit = (spec) => (e) => {
    e.preventDefault();
    run(spec);
  };

  const addressField = (label, name) => (
    <Field label={label} error={errors[name]}>
      {(a11y) => (
        <input
          {...a11y}
          placeholder="0x…"
          value={form[name]}
          onChange={set(name)}
          autoComplete="off"
          spellCheck="false"
          required
        />
      )}
    </Field>
  );

  return (
    <div className="page admin-page">
      <div className="page-head">
        <h2>Administration</h2>
        <p className="page-sub">
          The <strong>custodian</strong> governs; the <strong>registrar</strong>{" "}
          administers. Connect the wallet for the role you want to act as.
        </p>
      </div>

      <WalletBar
        wallet={wallet}
        chainId={chainId}
        networkOk={networkOk}
        onConnect={connect}
        walletError={walletError}
        note="The stats below load without any wallet — reads of a public chain are free. Connecting is only needed to sign actions."
        advisory={
          roles.loaded && !isCustodian && !isRegistrar ? (
            <div className="banner banner-warn">
              <span>
                This wallet holds neither administrative role — actions will be
                rejected by the contract.
              </span>
              <InfoTip label="Why are actions still enabled?">
                <p>
                  On purpose: the contract answers with{" "}
                  <strong>NotRegistrar</strong> or <strong>NotCustodian</strong>,
                  which is the access control being enforced on-chain — exactly
                  the behaviour worth demonstrating. Only a wrong network
                  disables submission, because no on-chain rule can catch that.
                </p>
              </InfoTip>
            </div>
          ) : null
        }
      />

      {notice && <div className="banner banner-info">{notice}</div>}

      <StatsPanel stats={stats} roles={roles} wallet={wallet} />

      {/* The missing half of the two-step handover. Appears only for the
          nominated wallet — which is what makes the mechanism demonstrable. */}
      {isPendingCustodian && (
        <section className="card accept-card">
          <div className="action-head">
            <h4>Accept custody</h4>
            <InfoTip label="Why transfer needs acceptance">
              <p>
                Nothing has changed yet: custody moves only when the nominated
                wallet accepts, which <strong>proves the account is live</strong>{" "}
                before authority does. A single-step transfer to a mistyped
                address would be unrecoverable.
              </p>
            </InfoTip>
            <span className="pill pill-gov action-role">incoming custodian</span>
          </div>
          <p className="action-hint">
            This wallet has been nominated as the next custodian.
          </p>
          <form
            onSubmit={submit({
              key: "acceptCustody",
              label: "Accept custody",
              detail: "this wallet becomes the custodian",
              build: (c) => c.acceptCustody(),
            })}
          >
            <button type="submit" className="btn btn-primary action-submit" disabled={!canSubmit}>
              Accept custody
            </button>
          </form>
          <TxTracker status={statuses.acceptCustody} />
        </section>
      )}

      {/* Structure stays legible when disconnected, but visibly inert — four
          live-looking forms with dead buttons is worse than an honest
          "connect first". */}
      <div className={wallet ? "action-groups" : "action-groups disconnected"}>
        {!wallet && (
          <p className="disconnected-note">Connect a wallet to use the actions below.</p>
        )}

        <h3 className="section-label">Governance — custodian</h3>
        <div className="action-grid">
          <ActionCard
            title="Appoint registrar"
            role="custodian"
            hint="Single-step replacement of the registrar office."
            tip={
              <p>
                Single-step because it is <strong>recoverable</strong>: a mistake
                is fixed by appointing again. Custody transfer, which is not
                recoverable, is two-step by contrast.
              </p>
            }
            onSubmit={submit({
              key: "setRegistrar",
              label: "Appoint registrar",
              detail: shortAddr(form.registrarAddr),
              build: (c) => c.setRegistrar(form.registrarAddr),
              onIncluded: () => clear("registrarAddr"),
            })}
            submitLabel="Appoint registrar"
            canSubmit={canSubmit && !errors.registrarAddr}
            status={statuses.setRegistrar}
          >
            {addressField("New registrar address", "registrarAddr")}
          </ActionCard>

          <ActionCard
            title="Transfer custody"
            role="custodian"
            hint="Two-step: propose here, then the new custodian accepts."
            tip={
              <p>
                The transfer completes only when the incoming wallet calls
                acceptCustody() — proof the account is live{" "}
                <strong>before authority moves</strong>. Governance only; the
                registrar is not disturbed.
              </p>
            }
            onSubmit={submit({
              key: "transferCustody",
              label: "Propose custody transfer",
              detail: shortAddr(form.custodyAddr),
              build: (c) => c.transferCustody(form.custodyAddr),
              onIncluded: () => clear("custodyAddr"),
            })}
            submitLabel="Propose transfer"
            canSubmit={canSubmit && !errors.custodyAddr}
            status={statuses.transferCustody}
          >
            {addressField("New custodian address", "custodyAddr")}
          </ActionCard>
        </div>

        <h3 className="section-label">Academic administration — registrar</h3>
        <div className="action-grid">
          <ActionCard
            title="Add issuer"
            role="registrar"
            hint="Authorises a faculty wallet to issue certificates."
            onSubmit={submit({
              key: "addIssuer",
              label: "Add issuer",
              detail: `${form.issuerName || "issuer"} · ${shortAddr(form.issuerAddr)}`,
              build: (c) => c.addIssuer(form.issuerAddr, form.issuerName),
              onIncluded: () => clear("issuerAddr", "issuerName"),
            })}
            submitLabel="Add issuer"
            canSubmit={canSubmit && !errors.issuerAddr}
            status={statuses.addIssuer}
          >
            {addressField("Issuer address", "issuerAddr")}
            <Field label="Issuer name">
              {(a11y) => (
                <input
                  {...a11y}
                  placeholder="Faculty of Engineering"
                  value={form.issuerName}
                  onChange={set("issuerName")}
                  required
                />
              )}
            </Field>
          </ActionCard>

          <ActionCard
            title="Revoke issuer"
            role="registrar"
            hint="Withdraws issuing rights. Certificates already issued stand."
            onSubmit={submit({
              key: "revokeIssuer",
              label: "Revoke issuer",
              detail: shortAddr(form.revokeIssuerAddr),
              build: (c) => c.revokeIssuer(form.revokeIssuerAddr),
              onIncluded: () => clear("revokeIssuerAddr"),
            })}
            submitLabel="Revoke issuer"
            canSubmit={canSubmit && !errors.revokeIssuerAddr}
            status={statuses.revokeIssuer}
          >
            {addressField("Issuer address", "revokeIssuerAddr")}
          </ActionCard>

          <ActionCard
            title="Revoke certificate"
            role="registrar"
            hint="Marks an anchored certificate revoked, with a public reason."
            onSubmit={submit({
              key: "revokeCert",
              label: "Revoke certificate",
              detail: `${shortHash(form.certHash.trim())} · ${REASON_LABELS[form.reason] || form.reason}`,
              // Trimmed to match what the validator checked — a padded paste is
              // valid input, but ethers would reject the raw string as bytes32.
              build: (c) => c.revokeCertificate(form.certHash.trim(), form.reason),
              onIncluded: () => clear("certHash", "reason"),
            })}
            submitLabel="Revoke certificate"
            canSubmit={canSubmit && !errors.certHash}
            status={statuses.revokeCert}
          >
            <Field label="Certificate hash" error={errors.certHash}>
              {(a11y) => (
                <input
                  {...a11y}
                  placeholder="0x + 64 hex characters"
                  value={form.certHash}
                  onChange={set("certHash")}
                  autoComplete="off"
                  spellCheck="false"
                  required
                />
              )}
            </Field>
            <Field label="Reason">
              {(a11y) => (
                <select
                  {...a11y}
                  value={form.reason}
                  onChange={(e) => setForm((f) => ({ ...f, reason: Number(e.target.value) }))}
                >
                  {REASON_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r} — {REASON_LABELS[r]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </ActionCard>
        </div>
      </div>

      {/* One panel covering every role this wallet holds: a wallet that is
          both custodian and registrar gets a single merged history rather than
          two panels to reconcile. */}
      {(isCustodian || isRegistrar) && (
        <ActivityPanel
          wallet={wallet}
          scopes={[isCustodian && "custodian", isRegistrar && "registrar"].filter(Boolean)}
          refreshKey={activityKey}
        />
      )}

      <ContractFooter />

      {dialog?.open && <TxResultDialog dialog={dialog} onClose={dismissDialog} />}
    </div>
  );
}
