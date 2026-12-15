import { createContext, useContext } from "react";

/**
 * One roles instance for the whole app, provided by RolesProvider.
 *
 * WHY A CONTEXT: the header chip and the pages used to each call useRoles()
 * themselves. Account switches kept them in step (both listen to the same
 * wallet), but a role-CHANGING write did not: after Accept Custody, the page
 * re-read its copy and showed "Custodian" while the header's copy still said
 * "No role" — two sources of truth disagreeing on screen. Live-chain testing
 * caught it; sharing the instance makes it impossible.
 *
 * (Split from RolesProvider.jsx so that file exports only a component — the
 * fast-refresh lint rule — and this one only plain functions.)
 */
export const RolesContext = createContext(null);

export function useSharedRoles() {
  return useContext(RolesContext);
}
