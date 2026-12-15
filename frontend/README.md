# UCSI Certificate Registry — frontend

React 19 + Vite single-page app over the `CertificateRegistry` contract:
public verification, issuer anchoring, and two-role administration.

```
npm ci
npm run dev        # local dev server
npm run lint       # oxlint — must stay silent
npm run build      # production build (dist/)
```

Environment (`.env`):

```
VITE_CONTRACT_ADDRESS=0x…    deployed registry address
VITE_SEPOLIA_RPC=…           read-only RPC endpoint
VITE_CHAIN_ID=31337          chain the app expects (11155111 for Sepolia)
VITE_DEPLOY_BLOCK=…          first block for event-log queries
```

## Structure

```
src/
  app/          shell: routing, header, shared-roles provider
  features/
    verify/     public page — QR scan, six fields, five verdicts
    issue/      issuer page — canonical snapshot, PDF+QR, activity
    admin/      custodian/registrar page — stats, actions, activity
  components/   shared presentational components (Field, pills, dialog…)
  hooks/        shared React hooks (useWallet, useTxAction)
  lib/          domain logic — framework-free, no React imports
  styles/       tokens.css (all design values) + base.css (primitives)
```

Rules the layout encodes:

- **`lib/` is imported by Node**, not just Vite: `test/hashParity.test.js` and
  `scripts/seed.js` import `lib/certHash.js`; `test/errorDecoding.test.js`
  imports `lib/errors.js` (note its `with { type: "json" }` ABI import);
  `lib/activity.js` is deliberately env-free. Nothing in `lib/` may import
  React or read `import.meta.env` beyond what already does.
- **`lib/certHash.js` is the single source of truth for the certificate
  hash.** Never copy the function anywhere.
- **All colours/spacing/type come from `styles/tokens.css`** — no literal hex
  outside that file.
- **Roles warn, never gate** (the contract's reverts are the access-control
  evidence); only a network mismatch disables submission. Transaction flow
  resolves at inclusion; finality comes from the chain's `finalized` tag.

`public/_redirects` is the Netlify SPA fallback — it must survive deploys.
