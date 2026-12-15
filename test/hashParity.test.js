const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

/**
 * This suite imports the REAL frontend module instead of re-declaring a
 * hand-copied hash function. Previously it compared its own private copy against
 * the contract, which meant it could stay green while the file the application
 * actually runs had drifted - the one failure it exists to prevent.
 *
 * The frontend module is ESM and Hardhat tests are CommonJS, hence await import().
 *
 * COUPLING: this resolves as ESM because frontend/package.json declares
 * "type": "module". If that file is ever moved or removed, this import fails with
 * "Cannot use import statement outside a module" — the fix is to restore it, not
 * to re-copy the hash function back into this file.
 */
let computeCertHash, canonicalizeFields;

before(async function () {
  const mod = await import("../frontend/src/lib/certHash.js");
  computeCertHash = mod.computeCertHash;
  canonicalizeFields = mod.canonicalizeFields;
});

describe("Hash parity (JS <-> contract)", function () {

  async function deployFixture() {
    const Registry = await ethers.getContractFactory("CertificateRegistry");
    const registry = await Registry.deploy();
    return { registry };
  }

  const SAMPLE = {
    studentName: "Mahmoud Darwish",
    studentId: "1002345",
    programme: "BEng Computer Engineering",
    cgpa: "3.85",
    graduationDate: "1790380800",
    certificateSerial: "UCSI-2026-000042",
  };

  function contractHash(registry, f) {
    return registry.computeCertificateHash(
      f.studentName, f.studentId, f.programme, f.cgpa,
      BigInt(f.graduationDate), f.certificateSerial
    );
  }

  it("JS hash matches contract hash exactly (canonical input)", async function () {
    const { registry } = await loadFixture(deployFixture);
    expect(computeCertHash(SAMPLE)).to.equal(await contractHash(registry, SAMPLE));
  });

  /**
   * THE NO-ORPHAN PROPERTY, stated as a test rather than a one-off measurement.
   *
   * Adding canonicalisation was only safe because it is the identity function on
   * input that was already clean — so certificates issued before the change still
   * verify afterwards. That was originally proven by re-seeding and comparing a
   * specific hash, which ties the proof to particular fixture data. Asserting the
   * property directly keeps it true no matter what the seed data later becomes.
   */
  it("canonicalisation is identity on already-clean input (no-orphan property)", async function () {
    const canonical = canonicalizeFields(SAMPLE);
    for (const key of Object.keys(SAMPLE)) {
      expect(canonical[key], `field ${key} was altered`).to.equal(SAMPLE[key]);
    }
    expect(computeCertHash(SAMPLE)).to.equal(computeCertHash(canonical));
  });

  /**
   * The contract cannot canonicalise - Unicode NFC normalisation needs Unicode
   * data tables that Solidity has no access to, so the canonical form is defined
   * at the application layer. This test pins that contract: messy JS input must
   * produce the same hash the contract produces for the cleaned-up input.
   */
  it("un-canonicalised JS input equals contract hash of canonicalised input", async function () {
    const { registry } = await loadFixture(deployFixture);

    const messy = {
      ...SAMPLE,
      studentName: "  Mahmoud\u200B   Darwish  ",
      programme: "BEng  Computer\tEngineering",
    };

    const canonical = canonicalizeFields(messy);
    expect(canonical.studentName).to.equal("Mahmoud Darwish");
    expect(canonical.programme).to.equal("BEng Computer Engineering");

    expect(computeCertHash(messy)).to.equal(await contractHash(registry, canonical));
    expect(computeCertHash(messy)).to.equal(computeCertHash(SAMPLE));
  });

  it("NFC and NFD spellings of the same name produce the same hash", async function () {
    const nfc = { ...SAMPLE, studentName: "Jos\u00E9 Ramirez" };   // precomposed
    const nfd = { ...SAMPLE, studentName: "Jose\u0301 Ramirez" };  // e + combining acute
    expect(nfc.studentName).to.not.equal(nfd.studentName);            // different strings
    expect(computeCertHash(nfc)).to.equal(computeCertHash(nfd));      // same certificate
  });

  it("canonicalisation does not weaken tamper detection", async function () {
    expect(computeCertHash({ ...SAMPLE, cgpa: "3.86" })).to.not.equal(computeCertHash(SAMPLE));
    expect(computeCertHash({ ...SAMPLE, studentName: "Mahmood Darwish" }))
      .to.not.equal(computeCertHash(SAMPLE));
    // Case is meaningful and must NOT be folded away.
    expect(computeCertHash({ ...SAMPLE, studentName: "mahmoud darwish" }))
      .to.not.equal(computeCertHash(SAMPLE));
  });

  it("changing studentName produces a different hash", async function () {
    expect(computeCertHash({ ...SAMPLE, studentName: "Ahmed Darwish" }))
      .to.not.equal(computeCertHash(SAMPLE));
  });

  it("changing studentId produces a different hash", async function () {
    expect(computeCertHash({ ...SAMPLE, studentId: "1002346" }))
      .to.not.equal(computeCertHash(SAMPLE));
  });

  it("changing programme produces a different hash", async function () {
    expect(computeCertHash({ ...SAMPLE, programme: "BSc Computer Science" }))
      .to.not.equal(computeCertHash(SAMPLE));
  });

  it("changing cgpa produces a different hash", async function () {
    expect(computeCertHash({ ...SAMPLE, cgpa: "3.86" }))
      .to.not.equal(computeCertHash(SAMPLE));
  });

  it("changing graduationDate produces a different hash", async function () {
    expect(computeCertHash({ ...SAMPLE, graduationDate: "1758844801" }))
      .to.not.equal(computeCertHash(SAMPLE));
  });

  it("changing certificateSerial produces a different hash", async function () {
    expect(computeCertHash({ ...SAMPLE, certificateSerial: "UCSI-2026-000043" }))
      .to.not.equal(computeCertHash(SAMPLE));
  });
});
