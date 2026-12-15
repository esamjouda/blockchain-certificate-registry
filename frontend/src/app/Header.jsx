import { NavLink } from "react-router-dom";
import { useWallet, requestAccountPermissions } from "../hooks/useWallet";
import { useSharedRoles } from "./rolesContext";
import RoleChip from "../components/RoleChip";
import CopyChip from "../components/CopyChip";
import Icon from "../components/Icon";
import "./Header.css";

/**
 * The shell header: brand, navigation, identity.
 *
 * Tabs are ANNOTATED by role, never hidden. Hiding a tab would protect
 * nothing: every role is publicly readable via custodian() / registrar() /
 * issuers(), and anyone can call the contract directly regardless of what this
 * nav shows. Worse, it would remove the NotAuthorisedIssuer / NotRegistrar
 * reverts from view — and those reverts are the evidence that access control
 * lives in the contract rather than here. Verify is never de-emphasised: it is
 * the public function.
 *
 * Identity lives here because under single-profile staging the user switches
 * MetaMask accounts mid-session — this row is the one place on every page that
 * always answers "who am I right now?".
 */
export default function Header() {
  const { wallet } = useWallet();
  const roles = useSharedRoles();

  const canIssue = !wallet || roles.isIssuer;
  const canAdmin = !wallet || roles.isCustodian || roles.isRegistrar;

  const navClass = (allowed) => ({ isActive }) =>
    ["nav-tab", isActive ? "active" : "", allowed ? "" : "nav-muted"]
      .join(" ")
      .trim();

  return (
    <header className="shell-header">
      <div className="shell-header-inner">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="shield" size={22} />
          </span>
          <span className="brand-text">
            <span className="brand-org">UCSI University</span>
            <span className="brand-app">Certificate Registry</span>
          </span>
        </div>

        <nav aria-label="Sections">
          <NavLink to="/" className={navClass(true)} end>
            Verify
          </NavLink>
          <NavLink
            to="/issue"
            className={navClass(canIssue)}
            title={canIssue ? undefined : "Requires an authorised issuer wallet"}
          >
            Issue
          </NavLink>
          <NavLink
            to="/admin"
            className={navClass(canAdmin)}
            title={canAdmin ? undefined : "Requires the custodian or registrar wallet"}
          >
            Admin
          </NavLink>
        </nav>

        {wallet && (
          <div className="header-identity">
            <RoleChip roles={roles} wallet={wallet} />
            <CopyChip value={wallet} label="connected address" />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={requestAccountPermissions}
              title="Choose which accounts this site can see. Accounts left unticked cannot be switched to."
            >
              Manage accounts
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
