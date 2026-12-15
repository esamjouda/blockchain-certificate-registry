const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with:", deployer.address);
  console.log("Balance:", hre.ethers.formatEther(await hre.ethers.provider.getBalance(deployer.address)), "ETH");

  const Registry = await hre.ethers.getContractFactory("CertificateRegistry");
  const registry = await Registry.deploy();
  await registry.waitForDeployment();

  const address = await registry.getAddress();
  console.log("CertificateRegistry deployed to:", address);

  const tx = registry.deploymentTransaction();
  const receipt = await tx.wait(1);
  console.log("Deployment gas used:", receipt.gasUsed.toString());
  // The activity log queries events from here instead of scanning from genesis.
  console.log("Deployment block:", receipt.blockNumber, "-> set VITE_DEPLOY_BLOCK in frontend/.env");

  // On a live network, wait for more confirmations before verifying.
  const network = await hre.ethers.provider.getNetwork();
  if (network.chainId !== 31337n) {
    console.log("Waiting for 5 confirmations...");
    await tx.wait(5);
    console.log(`\nVerify with:\n  npx hardhat verify --network sepolia ${address}`);
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
