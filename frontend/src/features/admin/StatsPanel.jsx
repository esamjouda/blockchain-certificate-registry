import CopyChip from "../../components/CopyChip";

/**
 * Registry state at a glance: the two counters, then who holds each office.
 * All of it comes from free view calls, so this section is live even before a
 * wallet is connected.
 */
export default function StatsPanel({ stats, roles, wallet }) {
  const { custodian, registrar, pendingCustodian } = roles;
  const isYou = (addr) =>
    wallet && addr && wallet.toLowerCase() === addr.toLowerCase();

  const officeRow = (title, addr, extra) => (
    <div className="office-row">
      <span className="office-title">{title}</span>
      <span className="office-holder">
        {addr ? <CopyChip value={addr} label={`${title} address`} /> : <span className="office-empty">—</span>}
        {isYou(addr) && <span className="pill pill-ok">you</span>}
        {extra}
      </span>
    </div>
  );

  return (
    <section className="card stats-panel" aria-label="Registry state">
      <div className="stat-tiles">
        <div className="stat-tile">
          <span className="stat-value">{stats.totalIssued.toString()}</span>
          <span className="stat-label">Certificates issued</span>
        </div>
        <div className="stat-tile">
          <span className="stat-value">{stats.totalRevoked.toString()}</span>
          <span className="stat-label">Certificates revoked</span>
        </div>
      </div>

      <div className="office-list">
        {officeRow("Custodian", custodian)}
        {officeRow("Registrar", registrar)}
        {pendingCustodian &&
          officeRow(
            "Pending custodian",
            pendingCustodian,
            <span className="pill pill-gov">awaiting acceptance</span>
          )}
      </div>
    </section>
  );
}
