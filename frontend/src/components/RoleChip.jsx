import { roleLabels } from "../hooks/useRoles";
import "./RoleChip.css";

/**
 * The primary identity signal.
 *
 * Under single-profile staging the user switches accounts inside one window, so
 * this chip is often the ONLY thing on screen that says who they now are. It must
 * update the instant `accountsChanged` fires, which it does because it renders
 * from the `roles` object keyed to the connected address.
 */
export default function RoleChip({ roles, wallet }) {
  if (!wallet) return null;

  const labels = roleLabels(roles);

  if (labels.length === 0) {
    return (
      <div className="role-chips">
        <span className="role-chip role-none">
          No role
          <span className="role-hint">this wallet holds no permission on this contract</span>
        </span>
      </div>
    );
  }

  return (
    <div className="role-chips">
      {labels.map((l) => (
        <span key={l.key} className={`role-chip role-${l.key}`}>
          {l.text}
          <span className="role-hint">{l.hint}</span>
        </span>
      ))}
    </div>
  );
}
