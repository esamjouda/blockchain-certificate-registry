# Blockchain Certificate Registry

**Esam Jouda** · BER4233 Blockchain course project · UCSI University · 2026

Issues, verifies and revokes academic certificates on Ethereum. A certificate's six fields are hashed in the browser and anchored on-chain by an authorised issuer. Anyone can then verify a certificate by scanning its QR code or typing its details, with no wallet and no fees.

> Course prototype, not an official UCSI University system. All students shown are fictional.

**Solidity · Hardhat · React · Vite · ethers.js**

**Live on Sepolia:** [`0x81B27Fdd…6BDf7`](https://sepolia.etherscan.io/address/0x81B27FddEa8c5942282baDf6594408721046BDf7), with source verified on Etherscan (Exact Match).

| Valid certificate | Altered (CGPA 3.75 → 3.76) | Revoked certificate |
| --- | --- | --- |
| ![Valid certificate verification](docs/images/verify-valid.png) | ![Altered certificate returns no record](docs/images/verify-tampered.png) | ![Revoked certificate verification](docs/images/verify-revoked.png) |

## Results

- **60/60 Hardhat tests pass**, with 100% statement, branch, function and line coverage of `contracts/CertificateRegistry.sol`.
- Hash-parity tests import the real frontend hashing code and check it against the Solidity implementation, so the browser and the contract cannot drift apart.

## How it works

1. The browser normalises the six fields, ABI-encodes them and computes a Keccak-256 hash.
2. An authorised issuer stores the hash on-chain. Student details stay off-chain, in the PDF and its QR code.
3. Verification recomputes the hash and reads the contract through a read-only RPC, so it is free and needs no wallet.
4. Roles are separated: a custodian appoints the registrar, the registrar manages issuers and revocations, and issuers issue.

## Quick start

```bash
npm ci && npm --prefix frontend ci
npm test                         # 60 contract tests
npm run node                     # terminal 1: local blockchain
npm run deploy:local             # terminal 2: deploy, then put the address in frontend/.env
npm --prefix frontend run dev
```

The full local walkthrough (frontend configuration, sample certificates, MetaMask), Sepolia deployment and the repository layout are in **[docs/DETAILS.md](docs/DETAILS.md)**.

## License

MIT, see [LICENSE](LICENSE).
