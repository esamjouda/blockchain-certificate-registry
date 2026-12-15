import { useWallet } from "../hooks/useWallet";
import { useRoles } from "../hooks/useRoles";
import { RolesContext } from "./rolesContext";

/**
 * Owns THE useRoles instance (see rolesContext.js for why there is exactly
 * one). Wallet identity itself needs no provider: every useWallet() instance
 * listens to the same MetaMask events, so they cannot disagree — roles could,
 * because refreshRoles() only refreshed the instance that called it.
 */
export default function RolesProvider({ children }) {
  const { wallet } = useWallet();
  const roles = useRoles(wallet);
  return <RolesContext.Provider value={roles}>{children}</RolesContext.Provider>;
}
