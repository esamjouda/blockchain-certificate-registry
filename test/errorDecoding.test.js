const { expect } = require("chai");
const { ethers } = require("hardhat");

/**
 * Covers frontend/src/lib/errors.js — the module that replaced the original
 * string-matching error handling.
 *
 * WHY THIS SUITE EXISTS. The pages used to detect failures with
 * `msg.includes("NotOwner")`. That never fired, because ethers reports a custom
 * error as `execution reverted (unknown custom error)` with `reason === null`,
 * leaving only the 4-byte selector in `err.data`. The bug survived an earlier
 * audit because that audit probed through Hardhat's in-process provider, which
 * enriches the message text as a developer convenience — a path the browser never
 * takes.
 *
 * So these tests deliberately assert against the RAW error shapes the real
 * providers produce, including the shape MetaMask produces, rather than against
 * whatever Hardhat happens to hand back.
 */
let decodeContractError;

before(async function () {
  ({ decodeContractError } = await import("../frontend/src/lib/errors.js"));
});

describe("Contract error decoding", function () {

  // Selectors computed from the ABI rather than hardcoded, so renaming an error
  // in the contract fails this suite instead of silently passing.
  const SELECTORS = {};
  before(async function () {
    const artifact = await ethers.getContractFactory("CertificateRegistry");
    for (const frag of artifact.interface.fragments) {
      if (frag.type === "error") {
        SELECTORS[frag.name] = ethers.id(`${frag.name}()`).slice(0, 10);
      }
    }
  });

  it("decodes every custom error the contract can raise", function () {
    const names = Object.keys(SELECTORS);
    expect(names.length).to.equal(13);

    for (const name of names) {
      const result = decodeContractError({ data: SELECTORS[name] });
      expect(result.name, `selector for ${name}`).to.equal(name);
      expect(result.message).to.be.a("string").and.not.equal("");
    }
  });

  it("handles the shape a JsonRpcProvider actually throws", function () {
    // Reproduced from a real failed estimateGas against a local node: a
    // non-registrar calling addIssuer. Note reason === null and the name absent
    // from the message — the selector is the only usable signal.
    const real = {
      code: "CALL_EXCEPTION",
      action: "estimateGas",
      reason: null,
      data: "0x2ad95351", // NotRegistrar()
      shortMessage: "execution reverted (unknown custom error)",
      message: 'execution reverted (unknown custom error) (action="estimateGas", data="0x2ad95351", reason=null)',
    };
    // The old string-matching approach would have failed on exactly this input.
    expect(real.message.includes("NotRegistrar")).to.be.false;

    const decoded = decodeContractError(real);
    expect(decoded.name).to.equal("NotRegistrar");
    expect(decoded.message).to.match(/registrar/i);
  });

  it("distinguishes the two administrative roles", function () {
    expect(decodeContractError({ data: "0x2ad95351" }).name).to.equal("NotRegistrar");
    expect(decodeContractError({ data: "0x918cb1dd" }).name).to.equal("NotCustodian");
    expect(decodeContractError({ data: "0x317a64b5" }).name).to.equal("NotPendingCustodian");
  });

  it("finds revert data nested the way MetaMask nests it", function () {
    const shapes = [
      { data: "0x18798671" },
      { info: { error: { data: "0x18798671" } } },
      { error: { data: "0x18798671" } },
      { error: { error: { data: "0x18798671" } } },
      { cause: { data: "0x18798671" } },
      { data: { data: "0x18798671" } },
    ];
    for (const [i, shape] of shapes.entries()) {
      expect(decodeContractError(shape).name, `shape ${i}`).to.equal("NotAuthorisedIssuer");
    }
  });

  it("falls back to message text for Hardhat's enriched errors", function () {
    const hardhatStyle = {
      message: "VM Exception while processing transaction: reverted with custom error 'NotAuthorisedIssuer()'",
    };
    expect(decodeContractError(hardhatStyle).name).to.equal("NotAuthorisedIssuer");
  });

  it("recognises a user rejecting the wallet prompt", function () {
    expect(decodeContractError({ code: "ACTION_REJECTED", message: "user rejected action" }).name)
      .to.equal("UserRejected");
    expect(decodeContractError({ message: "MetaMask Tx Signature: User denied transaction signature." }).name)
      .to.equal("UserRejected");
  });

  it("degrades gracefully on things it cannot decode", function () {
    // Unknown selector — must not throw, must not claim a wrong name.
    const unknown = decodeContractError({ data: "0xdeadbeef" });
    expect(unknown.name).to.equal(null);

    // Plain Error, e.g. the wrong-network guard in contract.js
    const plain = decodeContractError(new Error("Wrong network: wallet is on chain 1"));
    expect(plain.name).to.equal(null);
    expect(plain.message).to.include("Wrong network");

    // Nothing at all
    expect(() => decodeContractError(undefined)).to.not.throw();
    expect(() => decodeContractError(null)).to.not.throw();
  });
});
