require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks: {
    hardhat: {
      // Opt-in interval mining, for demo rehearsal only (set MINING_INTERVAL in ms, e.g. `MINING_INTERVAL=1000 npm run node`).
      //
      // By default Hardhat mines only when a transaction arrives, so block depth
      // never advances on an idle chain and the UI's confirmation counter sits at
      // 1. Setting an interval makes blocks tick, so the depth milestone is
      // actually demonstrable locally.
      //
      // Deliberately env-gated rather than always-on: interval mining advances
      // block timestamps underneath the test suite's fixture snapshots. Tests must
      // keep running against the default on-demand miner.
      mining: process.env.MINING_INTERVAL
        ? { auto: true, interval: Number(process.env.MINING_INTERVAL) }
        : { auto: true, interval: 0 },
    },
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || "",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
    },
  },
  etherscan: { apiKey: process.env.ETHERSCAN_API_KEY },
  gasReporter: { enabled: true, currency: "USD" },
};
