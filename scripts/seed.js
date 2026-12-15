const hre = require("hardhat");

// Import the ONE canonical hash implementation the frontend actually runs,
// rather than keeping a third hand-copied version here. The module is ESM and
// this script is CommonJS, hence the dynamic import.
async function loadCertHash() {
  return import("../frontend/src/lib/certHash.js");
}

async function main() {
  // account #0 deploys, so it is both custodian and registrar. #1 becomes a head
  // of department. #2 is appointed registrar to demonstrate the role split.
  const [deployer, issuerSigner, registrarSigner] = await hre.ethers.getSigners();
  const address = process.env.CONTRACT_ADDRESS;
  if (!address) {
    console.error("Set CONTRACT_ADDRESS env var first (from deploy output)");
    console.error('  PowerShell:  $env:CONTRACT_ADDRESS = "0x..."');
    console.error("  bash:        export CONTRACT_ADDRESS=0x...");
    process.exitCode = 1;
    return;
  }

  const { computeCertHash } = await loadCertHash();
  const registry = await hre.ethers.getContractAt("CertificateRegistry", address);

  // 1. Custodian appoints a separate registrar (role separation, on purpose)
  console.log("Custodian appointing registrar:", registrarSigner.address);
  await (await registry.connect(deployer).setRegistrar(registrarSigner.address)).wait();
  console.log("  -> Registrar set");

  // 2. The REGISTRAR (not the custodian) authorises a head of department
  console.log("Registrar adding issuer:", issuerSigner.address);
  const addTx = await registry.connect(registrarSigner).addIssuer(issuerSigner.address, "UCSI Faculty of Engineering");
  await addTx.wait();
  console.log("  -> Issuer added");

  // 2. Issue certificate A (will stay valid)
  const certA = {
    studentName: "Alice Tan", studentId: "1001001",
    programme: "BEng Computer Engineering", cgpa: "3.75",
    graduationDate: "1790380800", certificateSerial: "UCSI-2026-000001",
  };
  const hashA = computeCertHash(certA);
  const issueTxA = await registry.connect(issuerSigner).issueCertificate(hashA);
  await issueTxA.wait();
  console.log("Issued cert A (valid):", hashA);

  // 3. Issue certificate B (will be revoked)
  const certB = {
    studentName: "Bob Lee", studentId: "1001002",
    programme: "BSc Computer Science", cgpa: "3.20",
    graduationDate: "1790380800", certificateSerial: "UCSI-2026-000002",
  };
  const hashB = computeCertHash(certB);
  const issueTxB = await registry.connect(issuerSigner).issueCertificate(hashB);
  await issueTxB.wait();
  console.log("Issued cert B (will revoke):", hashB);

  // 4. The REGISTRAR revokes certificate B — reason 2 (academic misconduct)
  const revokeTx = await registry.connect(registrarSigner).revokeCertificate(hashB, 2);
  await revokeTx.wait();
  console.log("Revoked cert B, reason: 2 (academic misconduct)");

  // 5. Print summary
  console.log("\n--- Seed complete ---");
  console.log("custodian :", await registry.custodian());
  console.log("registrar :", await registry.registrar());
  console.log("issuer    :", issuerSigner.address);
  console.log("totalIssued:", (await registry.totalIssued()).toString());
  console.log("totalRevoked:", (await registry.totalRevoked()).toString());

  const [validA, statusA] = await registry.verifyCertificate(hashA);
  const [validB, statusB] = await registry.verifyCertificate(hashB);
  console.log("Cert A — valid:", validA, " status:", statusA.toString());
  console.log("Cert B — valid:", validB, " status:", statusB.toString());
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
