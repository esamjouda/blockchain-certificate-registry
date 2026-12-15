const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");
const { anyUint } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

describe("CertificateRegistry", function () {

  // Fixture: deployed once, snapshotted, restored before each test. Fast.
  async function deployFixture() {
    const [owner, issuer, otherIssuer, attacker, newOwner] = await ethers.getSigners();
    const Registry = await ethers.getContractFactory("CertificateRegistry");
    const registry = await Registry.deploy();
    await registry.addIssuer(issuer.address, "UCSI Faculty of Engineering");
    return { registry, owner, issuer, otherIssuer, attacker, newOwner };
  }

  /**
   * TEST FIXTURE ONLY — not a reference implementation, and deliberately not
   * imported from frontend/src/lib/certHash.js.
   *
   * The contract accepts any bytes32; these tests only need distinct, stable
   * values to issue and revoke. There is no parity obligation here, so this
   * helper cannot drift "wrong". The canonical hash — the one that must match
   * the contract byte for byte — lives in frontend/src/lib/certHash.js and is
   * exercised by test/hashParity.test.js. Do not copy this function out of here.
   */
  function certHash(fields) {
    const coder = ethers.AbiCoder.defaultAbiCoder();
    return ethers.keccak256(coder.encode(
      ["string", "string", "string", "string", "uint64", "string"],
      [fields.name, fields.id, fields.programme, fields.cgpa, fields.gradDate, fields.serial]
    ));
  }

  const SAMPLE = {
    name: "Test Student", id: "1001234", programme: "BEng Computer Engineering",
    cgpa: "3.75", gradDate: 1790380800n, serial: "UCSI-2026-000001",
  };

  const Status = { None: 0n, Valid: 1n, Revoked: 2n, Expired: 3n };

  /* ═══════════ Deployment ═══════════ */
  describe("Deployment", function () {
    it("sets the deployer as both custodian and registrar", async function () {
      const { registry, owner } = await loadFixture(deployFixture);
      expect(await registry.custodian()).to.equal(owner.address);
      expect(await registry.registrar()).to.equal(owner.address);
    });

    it("starts with zero counters", async function () {
      const { registry } = await loadFixture(deployFixture);
      expect(await registry.totalIssued()).to.equal(0n);
      expect(await registry.totalRevoked()).to.equal(0n);
    });
  });

  /* ═══════════ Issuer management ═══════════ */
  describe("Issuer management", function () {
    it("owner can add an issuer and it emits", async function () {
      const { registry, owner, otherIssuer } = await loadFixture(deployFixture);
      await expect(registry.addIssuer(otherIssuer.address, "Faculty of Business"))
        .to.emit(registry, "IssuerAdded")
        .withArgs(otherIssuer.address, owner.address, "Faculty of Business", anyUint); // actor pinned
      expect((await registry.issuers(otherIssuer.address)).authorised).to.be.true;
    });

    it("rejects the zero address", async function () {
      const { registry } = await loadFixture(deployFixture);
      await expect(registry.addIssuer(ethers.ZeroAddress, "Nobody"))
        .to.be.revertedWithCustomError(registry, "ZeroAddress");
    });

    it("rejects duplicate authorisation", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      await expect(registry.addIssuer(issuer.address, "Duplicate"))
        .to.be.revertedWithCustomError(registry, "IssuerAlreadyAuthorised");
    });

    it("owner can revoke an issuer", async function () {
      const { registry, owner, issuer } = await loadFixture(deployFixture);
      await expect(registry.revokeIssuer(issuer.address))
        .to.emit(registry, "IssuerRevoked")
        .withArgs(issuer.address, owner.address, anyUint); // actor pinned
      expect((await registry.issuers(issuer.address)).authorised).to.be.false;
    });

    // revokeIssuer's guard.
    it("cannot revoke an address that was never an issuer", async function () {
      const { registry, attacker } = await loadFixture(deployFixture);
      await expect(registry.revokeIssuer(attacker.address))
        .to.be.revertedWithCustomError(registry, "IssuerNotAuthorised");
    });

    // Re-authorisation after revocation.
    it("a revoked issuer can be re-authorised", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      await registry.revokeIssuer(issuer.address);
      expect((await registry.issuers(issuer.address)).authorised).to.be.false;

      await expect(registry.addIssuer(issuer.address, "UCSI Faculty of Engineering (reinstated)"))
        .to.emit(registry, "IssuerAdded");

      const record = await registry.issuers(issuer.address);
      expect(record.authorised).to.be.true;
      expect(record.name).to.equal("UCSI Faculty of Engineering (reinstated)");
    });

    it("a re-authorised issuer can issue again", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      await registry.revokeIssuer(issuer.address);
      await registry.addIssuer(issuer.address, "Reinstated");
      await expect(registry.connect(issuer).issueCertificate(certHash(SAMPLE)))
        .to.emit(registry, "CertificateIssued");
    });
  });

  /* ═══════════ Issuance ═══════════ */
  describe("Issuance", function () {
    it("authorised issuer can issue", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      const h = certHash(SAMPLE);
      await expect(registry.connect(issuer).issueCertificate(h))
        .to.emit(registry, "CertificateIssued").withArgs(h, issuer.address, anyUint);
      expect(await registry.totalIssued()).to.equal(1n);
    });

    it("records the issuing address", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      const h = certHash(SAMPLE);
      await registry.connect(issuer).issueCertificate(h);
      expect((await registry.getCertificate(h)).issuer).to.equal(issuer.address);
    });

    it("rejects the zero hash", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      await expect(registry.connect(issuer).issueCertificate(ethers.ZeroHash))
        .to.be.revertedWithCustomError(registry, "ZeroHash");
    });

    it("rejects duplicate issuance (protects the audit trail)", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      const h = certHash(SAMPLE);
      await registry.connect(issuer).issueCertificate(h);
      await expect(registry.connect(issuer).issueCertificate(h))
        .to.be.revertedWithCustomError(registry, "AlreadyIssued");
    });

    it("batch issues multiple certificates", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      const hashes = [1, 2, 3].map(n => certHash({ ...SAMPLE, serial: `UCSI-2026-00000${n}` }));
      await registry.connect(issuer).issueBatch(hashes);
      expect(await registry.totalIssued()).to.equal(3n);
    });

    it("rejects an empty batch", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      await expect(registry.connect(issuer).issueBatch([]))
        .to.be.revertedWithCustomError(registry, "EmptyBatch");
    });
  });

  /* ═══════════ Revocation ═══════════ */
  describe("Revocation", function () {
    it("owner can revoke and the record is preserved", async function () {
      const { registry, owner, issuer } = await loadFixture(deployFixture);
      const h = certHash(SAMPLE);
      await registry.connect(issuer).issueCertificate(h);
      await expect(registry.revokeCertificate(h, 2))
        .to.emit(registry, "CertificateRevoked");

      const cert = await registry.getCertificate(h);
      expect(cert.status).to.equal(Status.Revoked);
      expect(cert.reason).to.equal(2n);
      expect(cert.revokedBy).to.equal(owner.address);
      expect(cert.issuer).to.equal(issuer.address);   // history intact
      expect(cert.issuedAt).to.be.gt(0n);             // nothing deleted
    });

    it("cannot revoke a non-existent certificate", async function () {
      const { registry } = await loadFixture(deployFixture);
      await expect(registry.revokeCertificate(certHash(SAMPLE), 1))
        .to.be.revertedWithCustomError(registry, "NotIssued");
    });

    it("cannot revoke twice", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      const h = certHash(SAMPLE);
      await registry.connect(issuer).issueCertificate(h);
      await registry.revokeCertificate(h, 1);
      await expect(registry.revokeCertificate(h, 1))
        .to.be.revertedWithCustomError(registry, "AlreadyRevoked");
    });

    it("rejects reason code 0", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      const h = certHash(SAMPLE);
      await registry.connect(issuer).issueCertificate(h);
      await expect(registry.revokeCertificate(h, 0))
        .to.be.revertedWithCustomError(registry, "InvalidReason");
    });

    it("rejects reason code above MAX_REASON", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      const h = certHash(SAMPLE);
      await registry.connect(issuer).issueCertificate(h);
      await expect(registry.revokeCertificate(h, 99))
        .to.be.revertedWithCustomError(registry, "InvalidReason");
    });
  });

  /* ═══════════ Verification ═══════════ */
  describe("Verification", function () {
    it("distinguishes never-issued from revoked", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      const h = certHash(SAMPLE);

      let [valid, status] = await registry.verifyCertificate(h);
      expect(valid).to.be.false;
      expect(status).to.equal(Status.None);

      await registry.connect(issuer).issueCertificate(h);
      [valid, status] = await registry.verifyCertificate(h);
      expect(valid).to.be.true;
      expect(status).to.equal(Status.Valid);

      await registry.revokeCertificate(h, 2);
      [valid, status] = await registry.verifyCertificate(h);
      expect(valid).to.be.false;
      expect(status).to.equal(Status.Revoked);
    });

    it("a tampered certificate fails verification", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      await registry.connect(issuer).issueCertificate(certHash(SAMPLE));
      const tampered = certHash({ ...SAMPLE, cgpa: "4.00" });
      const [valid] = await registry.verifyCertificate(tampered);
      expect(valid).to.be.false;
    });

    it("verification works with no wallet (read-only provider)", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      const h = certHash(SAMPLE);
      await registry.connect(issuer).issueCertificate(h);
      const readOnly = registry.connect(ethers.provider);
      const [valid] = await readOnly.verifyCertificate(h);
      expect(valid).to.be.true;
    });
  });

  /* ═══════════ ACCESS CONTROL — the security evidence ═══════════ */
  describe("Access control", function () {
    it("non-owner cannot add an issuer", async function () {
      const { registry, attacker } = await loadFixture(deployFixture);
      await expect(registry.connect(attacker).addIssuer(attacker.address, "Fake University"))
        .to.be.revertedWithCustomError(registry, "NotRegistrar");
    });

    it("non-owner cannot revoke an issuer", async function () {
      const { registry, attacker, issuer } = await loadFixture(deployFixture);
      await expect(registry.connect(attacker).revokeIssuer(issuer.address))
        .to.be.revertedWithCustomError(registry, "NotRegistrar");
    });

    it("unauthorised address cannot issue a certificate", async function () {
      const { registry, attacker } = await loadFixture(deployFixture);
      await expect(registry.connect(attacker).issueCertificate(certHash(SAMPLE)))
        .to.be.revertedWithCustomError(registry, "NotAuthorisedIssuer");
    });

    it("unauthorised address cannot batch issue", async function () {
      const { registry, attacker } = await loadFixture(deployFixture);
      const hashes = [certHash(SAMPLE)];
      await expect(registry.connect(attacker).issueBatch(hashes))
        .to.be.revertedWithCustomError(registry, "NotAuthorisedIssuer");
    });

    it("an issuer cannot revoke certificates (owner-only)", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      const h = certHash(SAMPLE);
      await registry.connect(issuer).issueCertificate(h);
      await expect(registry.connect(issuer).revokeCertificate(h, 1))
        .to.be.revertedWithCustomError(registry, "NotRegistrar");
    });

    it("non-custodian cannot transfer custody", async function () {
      const { registry, attacker, newOwner } = await loadFixture(deployFixture);
      await expect(registry.connect(attacker).transferCustody(newOwner.address))
        .to.be.revertedWithCustomError(registry, "NotCustodian");
    });

    /* ── Role separation: the point of splitting custodian from registrar ── */

    it("the registrar cannot change governance", async function () {
      const { registry, owner, otherIssuer, attacker } = await loadFixture(deployFixture);
      await registry.setRegistrar(otherIssuer.address);          // custodian appoints
      await expect(registry.connect(otherIssuer).setRegistrar(attacker.address))
        .to.be.revertedWithCustomError(registry, "NotCustodian");
      await expect(registry.connect(otherIssuer).transferCustody(attacker.address))
        .to.be.revertedWithCustomError(registry, "NotCustodian");
      expect(await registry.custodian()).to.equal(owner.address);
    });

    it("the custodian cannot touch issuers or certificates", async function () {
      const { registry, owner, issuer, otherIssuer } = await loadFixture(deployFixture);
      const h = certHash(SAMPLE);
      await registry.connect(issuer).issueCertificate(h);
      await registry.setRegistrar(otherIssuer.address);          // custodian gives up ops

      await expect(registry.connect(owner).addIssuer(owner.address, "Self"))
        .to.be.revertedWithCustomError(registry, "NotRegistrar");
      await expect(registry.connect(owner).revokeIssuer(issuer.address))
        .to.be.revertedWithCustomError(registry, "NotRegistrar");
      await expect(registry.connect(owner).revokeCertificate(h, 1))
        .to.be.revertedWithCustomError(registry, "NotRegistrar");
    });

    /**
     * THE RECOVERY PROPERTY — the concrete security benefit of the split.
     * A compromised or lost registrar key is no longer fatal: the custodian
     * appoints a replacement and administration continues. Under a single-owner
     * design, losing that key froze the registry permanently.
     */
    it("a compromised registrar can be replaced by the custodian", async function () {
      const { registry, attacker, otherIssuer, issuer } = await loadFixture(deployFixture);
      await registry.setRegistrar(attacker.address);             // key compromised
      expect(await registry.registrar()).to.equal(attacker.address);

      await registry.setRegistrar(otherIssuer.address);          // custodian recovers
      await expect(registry.connect(attacker).revokeIssuer(issuer.address))
        .to.be.revertedWithCustomError(registry, "NotRegistrar");
      await expect(registry.connect(otherIssuer).revokeIssuer(issuer.address))
        .to.emit(registry, "IssuerRevoked");
    });

    it("setRegistrar rejects the zero address and emits", async function () {
      const { registry, owner, otherIssuer } = await loadFixture(deployFixture);
      await expect(registry.setRegistrar(ethers.ZeroAddress))
        .to.be.revertedWithCustomError(registry, "ZeroAddress");
      await expect(registry.setRegistrar(otherIssuer.address))
        .to.emit(registry, "RegistrarChanged")
        .withArgs(owner.address, otherIssuer.address, owner.address, anyUint); // actor pinned
    });

    it("a revoked issuer can no longer issue", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      await registry.revokeIssuer(issuer.address);
      await expect(registry.connect(issuer).issueCertificate(certHash(SAMPLE)))
        .to.be.revertedWithCustomError(registry, "NotAuthorisedIssuer");
    });

    it("KEY DESIGN TEST: certificates issued before revocation remain valid", async function () {
      const { registry, issuer } = await loadFixture(deployFixture);
      const h = certHash(SAMPLE);
      await registry.connect(issuer).issueCertificate(h);
      await registry.revokeIssuer(issuer.address);
      const [valid] = await registry.verifyCertificate(h);
      expect(valid).to.be.true;
    });
  });

  /* ═══════════ Event attribution ═══════════
   * The seams these pin: issuer management attributed to the ACTING registrar
   * (not the custodian, not a predecessor), and registrar appointments
   * attributed to the ACTING custodian even after a custody handover. Without
   * the `by` param, both were unprovable from the log.
   */
  describe("Event attribution", function () {
    it("IssuerAdded / IssuerRevoked record the acting registrar, not the custodian", async function () {
      const { registry, otherIssuer, attacker } = await loadFixture(deployFixture);
      await registry.setRegistrar(otherIssuer.address);            // custodian delegates ops

      await expect(registry.connect(otherIssuer).addIssuer(attacker.address, "Faculty of Law"))
        .to.emit(registry, "IssuerAdded")
        .withArgs(attacker.address, otherIssuer.address, "Faculty of Law", anyUint);

      await expect(registry.connect(otherIssuer).revokeIssuer(attacker.address))
        .to.emit(registry, "IssuerRevoked")
        .withArgs(attacker.address, otherIssuer.address, anyUint);
    });

    it("RegistrarChanged records the acting custodian across a custody handover", async function () {
      const { registry, owner, newOwner, otherIssuer } = await loadFixture(deployFixture);
      await registry.transferCustody(newOwner.address);
      await registry.connect(newOwner).acceptCustody();            // custodian is now newOwner

      // previousRegistrar is still `owner` (custody transfer does not disturb the
      // registrar); the ACTOR is the new custodian — three distinct addresses.
      await expect(registry.connect(newOwner).setRegistrar(otherIssuer.address))
        .to.emit(registry, "RegistrarChanged")
        .withArgs(owner.address, otherIssuer.address, newOwner.address, anyUint);
    });
  });

  /* ═══════════ Two-step custody transfer ═══════════ */
  describe("Two-step custody transfer", function () {
    it("proposal alone does not transfer custody", async function () {
      const { registry, owner, newOwner } = await loadFixture(deployFixture);
      await expect(registry.transferCustody(newOwner.address))
        .to.emit(registry, "CustodyTransferProposed")
        .withArgs(owner.address, newOwner.address, anyUint); // timestamp present
      expect(await registry.custodian()).to.equal(owner.address);
      expect(await registry.pendingCustodian()).to.equal(newOwner.address);
    });

    it("only the pending custodian can accept", async function () {
      const { registry, owner, newOwner, attacker } = await loadFixture(deployFixture);
      await registry.transferCustody(newOwner.address);
      await expect(registry.connect(attacker).acceptCustody())
        .to.be.revertedWithCustomError(registry, "NotPendingCustodian");
      await expect(registry.connect(newOwner).acceptCustody())
        .to.emit(registry, "CustodyTransferred")
        .withArgs(owner.address, newOwner.address, anyUint); // timestamp present
      expect(await registry.custodian()).to.equal(newOwner.address);
    });

    it("the old custodian loses governance after transfer", async function () {
      const { registry, owner, newOwner, attacker } = await loadFixture(deployFixture);
      await registry.transferCustody(newOwner.address);
      await registry.connect(newOwner).acceptCustody();
      await expect(registry.connect(owner).setRegistrar(attacker.address))
        .to.be.revertedWithCustomError(registry, "NotCustodian");
      await expect(registry.connect(owner).transferCustody(attacker.address))
        .to.be.revertedWithCustomError(registry, "NotCustodian");
    });

    /**
     * Custody transfer changes governance ONLY. Academic administration is a
     * separate role and is deliberately unaffected — replacing the custodian
     * (e.g. an IT handover) must not disrupt the registrar's day-to-day work.
     */
    it("custody transfer does not disturb the registrar", async function () {
      const { registry, owner, newOwner, otherIssuer } = await loadFixture(deployFixture);
      await registry.transferCustody(newOwner.address);
      await registry.connect(newOwner).acceptCustody();

      expect(await registry.registrar()).to.equal(owner.address);
      await expect(registry.connect(owner).addIssuer(otherIssuer.address, "Faculty of Business"))
        .to.emit(registry, "IssuerAdded");
    });

    it("rejects transfer to zero address", async function () {
      const { registry } = await loadFixture(deployFixture);
      await expect(registry.transferCustody(ethers.ZeroAddress))
        .to.be.revertedWithCustomError(registry, "ZeroAddress");
    });
  });
});
