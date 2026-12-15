# Blockchain Certificate Registry — technical details

This is the full reference. For the overview, see the [README](../README.md).

**Esam Jouda** · BER4233 Blockchain · UCSI University · 2026

A blockchain-based application for issuing, verifying and revoking academic certificates. Built with Solidity, Hardhat, React, Vite and ethers.js, it allows anyone to verify a certificate by scanning a QR code or entering its details, without a wallet or gas fees.

> **Academic disclaimer:** This is a course prototype, not an official UCSI University system. All students shown in the screenshots and sample records are fictional.

**Deployed on the Sepolia testnet** · [Source verified on Etherscan](images/etherscan-verified.png)

**Contract address** · [`0x81B27FddEa8c5942282baDf6594408721046BDf7`](https://sepolia.etherscan.io/address/0x81B27FddEa8c5942282baDf6594408721046BDf7)

## Verification in practice

| Valid certificate | Altered certificate | Revoked certificate |
| --- | --- | --- |
| ![Valid certificate verification](images/verify-valid.png) | ![Verification after changing the CGPA](images/verify-tampered.png) | ![Revoked certificate verification](images/verify-revoked.png) |
| Alice's CGPA matches the issued value of `3.75`. | Changing only the CGPA to `3.76` produces a different hash and no matching record. | Bob's details match a record that the registrar has revoked. |

A **No record found** result can also indicate a typing error or a certificate that was never issued.

## Features

- **Public verification** — Scan a QR code or manually enter the six certificate fields.
- **Certificate issuance** — Register certificate hashes through an authorised wallet, with smart contract support for batch issuance.
- **PDF generation** — Download a certificate containing its details, hash and QR code.
- **Revocation** — Withdraw individual certificates while preserving their original issuance records.
- **Role-based access control** — Separate governance, academic administration and issuance permissions.
- **Activity history** — Retrieve contract events to display issuance and administrative activity.

[View sample certificate PDF](images/certificate-pdf.png) · [View administration dashboard](images/admin-roles.png)

## System architecture

![Certificate registry architecture showing the browser application, wallet, RPC node, Ethereum smart contract and off-chain certificate](images/architecture.svg)

### How it works

1. **Issuance** — The browser normalises six certificate fields, ABI-encodes them and computes a Keccak-256 hash. An authorised issuer submits the hash to the smart contract.
2. **Storage** — The contract stores the hash, issuer address, timestamps and certificate status. Student details remain off-chain in the certificate PDF and its QR code.
3. **Verification** — The browser recomputes the hash from the supplied fields and queries the contract through a read-only JSON-RPC provider.
4. **Revocation** — The registrar updates the certificate status and records a reason code, revocation timestamp and acting address.

The [hashing implementation](../frontend/src/lib/certHash.js) normalises Unicode and whitespace while preserving letter case. Graduation dates use midnight UTC to ensure consistent hashing across time zones.

**Verification limitation:** The registry checks the six certificate fields. When scanning a QR code, the verifier should compare the decoded values with the printed document, since an unchanged QR code can still verify on an edited PDF.

### Access control

| Role | Responsibilities |
| --- | --- |
| Custodian | Appoint the registrar and initiate a two-step custody transfer. |
| Registrar | Authorise or remove issuers and revoke individual certificates. |
| Issuer | Issue certificates individually or in batches. |
| Public | Verify certificates without connecting a wallet. |

Removing an issuer's authorisation leaves previously issued certificates valid. The registrar can revoke individual certificates separately.

## Technology stack

| Component | Technologies |
| --- | --- |
| Smart contract | Solidity 0.8.24 |
| Development and testing | Hardhat, Hardhat Toolbox, solidity-coverage |
| Frontend | React 19, Vite, React Router |
| Blockchain integration | ethers.js v6, MetaMask |
| PDF and QR codes | jsPDF, qrcode.react, html5-qrcode |
| Deployment | Ethereum Sepolia, Etherscan |

## Tests and results

The following checks passed locally.

| Check | Result |
| --- | --- |
| Hardhat tests | **60/60 passed** |
| Statement coverage | **100%** |
| Branch coverage | **100%** |
| Function coverage | **100%** |
| Line coverage | **100%** |
| Frontend production build | **Passed** |

Coverage figures apply to [`contracts/CertificateRegistry.sol`](../contracts/CertificateRegistry.sol).

The test suite includes three groups.

| Test file | Tests | Scope |
| --- | ---: | --- |
| [CertificateRegistry.test.js](../test/CertificateRegistry.test.js) | 42 | Issuance, verification, revocation, permissions and custody transfers |
| [hashParity.test.js](../test/hashParity.test.js) | 11 | JavaScript and Solidity hash consistency, normalisation and tamper detection |
| [errorDecoding.test.js](../test/errorDecoding.test.js) | 7 | Contract errors and wallet error handling |

The hash consistency tests import the actual frontend hashing function and compare its output with the Solidity implementation.

## Getting started

### Prerequisites

- Node.js 22.12+ and npm
- MetaMask for wallet-based issuance and administration

### 1. Install dependencies

From the repository root, install both sets of dependencies.

```bash
npm ci
npm --prefix frontend ci
```

### 2. Start the local blockchain

```bash
npm run node
```

Leave this terminal running. Local development requires no Sepolia credentials.

### 3. Deploy the smart contract

Open a second terminal in the repository root.

```bash
npm run deploy:local
```

Save the contract address and deployment block printed by the script.

### 4. Configure the frontend

Copy [`frontend/.env.example`](../frontend/.env.example) to `frontend/.env` and update the deployment values.

```dotenv
VITE_CONTRACT_ADDRESS=<deployed_contract_address>
VITE_SEPOLIA_RPC=http://127.0.0.1:8545
VITE_CHAIN_ID=31337
VITE_DEPLOY_BLOCK=<deployment_block>
```

### 5. Load sample certificates

Set `CONTRACT_ADDRESS` to the address returned by the deployment script.

**PowerShell**

```powershell
$env:CONTRACT_ADDRESS = "<deployed_contract_address>"
npm run seed:local
```

**Bash**

```bash
export CONTRACT_ADDRESS="<deployed_contract_address>"
npm run seed:local
```

The [seed script](../scripts/seed.js) assigns Hardhat account `#0` as custodian, `#1` as issuer and `#2` as registrar. It creates two certificates and revokes one of them.

### 6. Start the frontend

```bash
npm --prefix frontend run dev
```

Open the URL printed by Vite. To test issuance and administration, connect MetaMask to the local Hardhat network using the appropriate test account.

### Try the sample certificates

Enter the following values on the verification page after running the seed script.

| Field | Valid certificate | Revoked certificate |
| --- | --- | --- |
| Student name | Alice Tan | Bob Lee |
| Student ID | 1001001 | 1001002 |
| Programme | BEng Computer Engineering | BSc Computer Science |
| CGPA | `3.75` | `3.20` |
| Graduation date | 2026-09-26 | 2026-09-26 |
| Certificate serial | `UCSI-2026-000001` | `UCSI-2026-000002` |

Change Alice's CGPA to `3.76` and verify again to reproduce the **No record found** result.

## Running tests and builds

Run these commands from the repository root.

```bash
npm run compile                   # Compile the smart contract
npm test                          # Run the Hardhat test suite
npm run coverage                  # Generate Solidity coverage
npm --prefix frontend run lint    # Lint the frontend
npm --prefix frontend run build   # Build the frontend for production
```

## Sepolia deployment

The contract is deployed and source-verified on the Ethereum Sepolia testnet.

| Property | Value |
| --- | --- |
| Network | Ethereum Sepolia |
| Chain ID | `11155111` |
| Contract | [`CertificateRegistry`](https://sepolia.etherscan.io/address/0x81B27FddEa8c5942282baDf6594408721046BDf7) |
| Source verification | [Verified — Exact Match](images/etherscan-verified.png) |

To deploy a separate instance, copy [`.env.example`](../.env.example) to `.env` in the repository root and configure the following variables.

| Variable | Purpose |
| --- | --- |
| `SEPOLIA_RPC_URL` | Sepolia JSON-RPC endpoint |
| `PRIVATE_KEY` | Deployment test wallet's private key with the `0x` prefix |
| `ETHERSCAN_API_KEY` | Contract source verification |

```bash
npm run deploy:sepolia
```

The [deployment script](../scripts/deploy.js) prints the contract address, deployment block and Hardhat verification command.

Update `frontend/.env` with the deployed address, deployment block, Sepolia RPC endpoint and chain ID `11155111`, then restart Vite.

> Keep private keys out of the frontend and never commit `.env` files.

## Repository structure

```text
blockchain-certificate-registry/
├── contracts/
│   └── CertificateRegistry.sol       # Registry smart contract
├── docs/
│   └── images/                       # Architecture diagram and screenshots
├── frontend/
│   ├── src/
│   │   ├── abi/                      # Contract ABI
│   │   ├── app/                      # Routing and shared application state
│   │   ├── components/               # Reusable UI components
│   │   ├── features/                 # Verify, issue and admin pages
│   │   ├── hooks/                    # Wallet and transaction hooks
│   │   └── lib/                      # Hashing and blockchain utilities
│   ├── .env.example
│   └── README.md
├── scripts/
│   ├── deploy.js                     # Contract deployment
│   └── seed.js                       # Local demonstration data
├── test/
│   ├── CertificateRegistry.test.js
│   ├── errorDecoding.test.js
│   └── hashParity.test.js
├── .env.example
├── hardhat.config.js
├── package.json
└── LICENSE
```

See the [frontend README](../frontend/README.md) for additional implementation and configuration details.

## Author

**Esam Jouda**  
BER4233 Blockchain  
UCSI University, 2026

## License

This project is licensed under the [MIT License](../LICENSE).
