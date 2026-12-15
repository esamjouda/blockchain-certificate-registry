// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title  CertificateRegistry
 * @notice Anchors academic certificate hashes on-chain for tamper-evident
 *         issuance and public verification.
 *
 * @dev    DESIGN PRINCIPLE: the chain is the trust layer, not the storage layer.
 *         No personally identifiable information is ever written on-chain.
 *         Certificate content lives off-chain; only its keccak256 hash is
 *         anchored here. Solidity visibility modifiers are NOT confidentiality —
 *         all contract storage is publicly readable regardless of `private`.
 */
contract CertificateRegistry {

    /* ─────────────── Types ─────────────── */

    /// @dev None is the implicit default for unissued hashes.
    ///      Expired is reserved for time-limited credentials (future work).
    enum Status { None, Valid, Revoked, Expired }

    struct Issuer {
        bool   authorised;
        uint64 addedAt;
        string name;        // e.g. "UCSI Faculty of Engineering" — institutional, not personal
    }

    /// @dev Field order is deliberate: packs into 2 storage slots, not 6.
    struct Certificate {
        address issuer;      // 20 bytes ─┐
        uint64  issuedAt;    //  8 bytes  │ slot 1 (30/32 used)
        Status  status;      //  1 byte   │
        uint8   reason;      //  1 byte  ─┘
        address revokedBy;   // 20 bytes ─┐ slot 2 (28/32 used)
        uint64  revokedAt;   //  8 bytes ─┘
    }

    /* ─────────────── Revocation reason codes ───────────────
     * Numeric, never free text: a human-readable reason on a public chain
     * would permanently publish damaging personal information.
     *   1 = administrative error
     *   2 = academic misconduct
     *   3 = superseded / reissued
     *   4 = other (detail held in university records)
     */
    uint8 private constant MAX_REASON = 4;

    /* ─────────────── State ─────────────── */

    /* ─────────────── Roles ───────────────
     * Three tiers, deliberately separated by privilege rather than by convenience.
     *
     *   custodian — GOVERNANCE. Appoints the registrar and transfers custody.
     *               Cannot touch issuers or certificates. Used rarely, so this key
     *               can be kept cold (hardware wallet, offline) unlike the others.
     *
     *   registrar — ACADEMIC ADMINISTRATION. Authorises and de-authorises issuers,
     *               and revokes certificates. Cannot change governance, so a
     *               compromised registrar cannot lock the institution out — the
     *               custodian simply appoints a replacement.
     *
     *   issuer    — ISSUANCE. Heads of department. Can only issue.
     *
     * NOTE ON WHAT THIS DOES AND DOES NOT BUY: separating duties does not remove
     * the single point of failure. The custodian key can still appoint a rogue
     * registrar, so stealing it remains catastrophic. What separation buys is that
     * losing or compromising the *operational* key is now recoverable rather than
     * terminal, and that each key can be protected in proportion to how often it
     * is used. Removing the single point of failure requires a multi-signature
     * wallet as custodian — which needs no change here, because `custodian` is
     * just an address.
     */
    address public custodian;
    address public pendingCustodian;
    address public registrar;

    mapping(address => Issuer)       public  issuers;
    mapping(bytes32 => Certificate)  private _certificates;

    uint256 public totalIssued;
    uint256 public totalRevoked;

    /* ─────────────── Errors ───────────────
     * Custom errors instead of require-strings: cheaper deployment and
     * cheaper reverts (no string stored in bytecode), and self-documenting.
     */
    error NotCustodian();
    error NotRegistrar();
    error NotPendingCustodian();
    error NotAuthorisedIssuer();
    error ZeroAddress();
    error ZeroHash();
    error EmptyBatch();
    error AlreadyIssued();
    error NotIssued();
    error AlreadyRevoked();
    error IssuerAlreadyAuthorised();
    error IssuerNotAuthorised();
    error InvalidReason();

    /* ─────────────── Events ───────────────
     * The audit trail. Indexed params are filterable off-chain, so the
     * frontend can query "everything address X ever did" in one call.
     *
     * ATTRIBUTION: every state-changing event records the acting address
     * (`by` = msg.sender) as an indexed param. The subject alone is not enough:
     * registrars and custodians change over time, so without the actor there is
     * no way to prove WHICH registrar authorised an issuer, or WHICH custodian
     * appointed a registrar — and that seam (a key handover, or a compromised
     * key) is exactly where an audit trail earns its keep.
     *
     * RegistrarChanged carries three indexed params — the EVM's cap for
     * non-anonymous events. That is also why timestamps are never indexed:
     * topics are capped at three and there is no topic-filtering use for time.
     */
    event IssuerAdded(address indexed issuer, address indexed by, string name, uint64 timestamp);
    event IssuerRevoked(address indexed issuer, address indexed by, uint64 timestamp);
    event CertificateIssued(bytes32 indexed certHash, address indexed issuer, uint64 timestamp);
    event CertificateRevoked(bytes32 indexed certHash, address indexed revokedBy, uint8 reason, uint64 timestamp);
    event RegistrarChanged(address indexed previousRegistrar, address indexed newRegistrar, address indexed by, uint64 timestamp);
    event CustodyTransferProposed(address indexed currentCustodian, address indexed proposedCustodian, uint64 timestamp);
    event CustodyTransferred(address indexed previousCustodian, address indexed newCustodian, uint64 timestamp);

    /* ─────────────── Modifiers ─────────────── */

    modifier onlyCustodian() {
        if (msg.sender != custodian) revert NotCustodian();
        _;
    }

    modifier onlyRegistrar() {
        if (msg.sender != registrar) revert NotRegistrar();
        _;
    }

    modifier onlyIssuer() {
        if (!issuers[msg.sender].authorised) revert NotAuthorisedIssuer();
        _;
    }

    /* ─────────────── Constructor ─────────────── */

    /**
     * @dev The deployer takes BOTH roles so the registry is never deployed into an
     *      unusable state. A production deployment should immediately call
     *      setRegistrar() to hand academic administration to a different address —
     *      holding both roles on one key forfeits the separation entirely.
     */
    constructor() {
        custodian = msg.sender;
        registrar = msg.sender;
        emit CustodyTransferred(address(0), msg.sender, uint64(block.timestamp));
        emit RegistrarChanged(address(0), msg.sender, msg.sender, uint64(block.timestamp));
    }

    /* ─────────────── Governance (custodian) ─────────────── */

    /**
     * @notice Appoint the registrar.
     * @dev    Single-step on purpose, unlike custody transfer. A mistake here is
     *         recoverable — the custodian simply calls it again — so the extra
     *         friction of a two-step handshake buys nothing.
     */
    function setRegistrar(address account) external onlyCustodian {
        if (account == address(0)) revert ZeroAddress();
        address previous = registrar;
        registrar = account;
        // `by` is recorded even though only the custodian can reach this line:
        // the custodian is an address that changes over custody handovers, and
        // the event must pin who acted, not merely who could have.
        emit RegistrarChanged(previous, account, msg.sender, uint64(block.timestamp));
    }

    /* ─────────────── Issuer management ─────────────── */

    function addIssuer(address account, string calldata issuerName) external onlyRegistrar {
        if (account == address(0))         revert ZeroAddress();
        if (issuers[account].authorised)   revert IssuerAlreadyAuthorised();

        issuers[account] = Issuer({
            authorised: true,
            addedAt:    uint64(block.timestamp),
            name:       issuerName
        });

        emit IssuerAdded(account, msg.sender, issuerName, uint64(block.timestamp));
    }

    /**
     * @notice De-authorise an issuer.
     * @dev    DESIGN DECISION: certificates already issued by this address
     *         REMAIN VALID. An administrator leaving the university does not
     *         retroactively invalidate the degrees they signed. Fraudulent
     *         individual certificates are handled by revokeCertificate().
     */
    function revokeIssuer(address account) external onlyRegistrar {
        if (!issuers[account].authorised) revert IssuerNotAuthorised();

        issuers[account].authorised = false;
        emit IssuerRevoked(account, msg.sender, uint64(block.timestamp));
    }

    /* ─────────────── Issuance ─────────────── */

    /**
     * @param certHash keccak256(abi.encode(...canonical certificate fields...))
     *                 computed off-chain — see computeCertificateHash().
     */
    function issueCertificate(bytes32 certHash) public onlyIssuer {
        if (certHash == bytes32(0))               revert ZeroHash();
        // issuedAt == 0 means "never issued" — no separate exists flag needed.
        if (_certificates[certHash].issuedAt != 0) revert AlreadyIssued();

        _certificates[certHash] = Certificate({
            issuer:    msg.sender,
            issuedAt:  uint64(block.timestamp),
            status:    Status.Valid,
            reason:    0,
            revokedBy: address(0),
            revokedAt: 0
        });

        unchecked { ++totalIssued; }
        emit CertificateIssued(certHash, msg.sender, uint64(block.timestamp));
    }

    /**
     * @notice Bulk issuance — amortises the 21,000 gas base transaction cost.
     * @dev    Partial mitigation only. Merkle-root anchoring is the real
     *         scaling answer; analysed in the report, not implemented here
     *         because per-certificate records keep revocation surgical.
     */
    function issueBatch(bytes32[] calldata certHashes) external onlyIssuer {
        uint256 n = certHashes.length;
        if (n == 0) revert EmptyBatch();

        for (uint256 i; i < n;) {
            issueCertificate(certHashes[i]);
            unchecked { ++i; }
        }
    }

    /* ─────────────── Revocation ─────────────── */

    /**
     * @notice Revoke a certificate.
     * @dev    Nothing is deleted — blockchains are append-only. The original
     *         issuance transaction remains on-chain permanently; this appends
     *         a new state. Immutability is a property of the log, not of the
     *         current state.
     * @param reason Numeric code (1-4). NEVER a free-text string: that would
     *               permanently publish damaging personal information.
     */
    function revokeCertificate(bytes32 certHash, uint8 reason) external onlyRegistrar {
        Certificate storage cert = _certificates[certHash];

        if (cert.issuedAt == 0)              revert NotIssued();
        if (cert.status == Status.Revoked)   revert AlreadyRevoked();
        if (reason == 0 || reason > MAX_REASON) revert InvalidReason();

        cert.status    = Status.Revoked;
        cert.reason    = reason;
        cert.revokedBy = msg.sender;
        cert.revokedAt = uint64(block.timestamp);

        unchecked { ++totalRevoked; }
        emit CertificateRevoked(certHash, msg.sender, reason, uint64(block.timestamp));
    }

    /* ─────────────── Verification ─────────────── */

    /**
     * @notice Public verification. Free — a view call never touches chain state,
     *         so no wallet and no gas are required.
     * @return isValid true only if the certificate exists AND is not revoked.
     * @return status  distinguishes "never issued" from "issued then revoked".
     */
    function verifyCertificate(bytes32 certHash)
        external
        view
        returns (bool isValid, Status status)
    {
        Certificate storage cert = _certificates[certHash];
        if (cert.issuedAt == 0) return (false, Status.None);
        return (cert.status == Status.Valid, cert.status);
    }

    /// @notice Full record, for admin and audit views.
    function getCertificate(bytes32 certHash) external view returns (Certificate memory) {
        return _certificates[certHash];
    }

    /* ─────────────── Custody transfer (two-step) ─────────────── */

    /**
     * @dev Two-step, unlike setRegistrar(): a typo here is NOT recoverable. Custody
     *      handed to an address nobody controls means the registrar can never be
     *      replaced again, which is the same outcome as losing the key. The second
     *      step proves the destination is live before authority moves.
     */
    function transferCustody(address newCustodian) external onlyCustodian {
        if (newCustodian == address(0)) revert ZeroAddress();
        pendingCustodian = newCustodian;
        emit CustodyTransferProposed(custodian, newCustodian, uint64(block.timestamp));
    }

    function acceptCustody() external {
        if (msg.sender != pendingCustodian) revert NotPendingCustodian();
        address previous = custodian;
        custodian = pendingCustodian;
        pendingCustodian = address(0);
        emit CustodyTransferred(previous, custodian, uint64(block.timestamp));
    }

    /* ─────────────── Canonical hash reference ─────────────── */

    /**
     * @notice Canonical hash definition. REFERENCE ONLY.
     *
     * @dev    ⚠️ CALL THIS OFF-CHAIN ONLY (eth_call / staticcall). Calling it
     *         inside a transaction would put the student's personal fields into
     *         public calldata forever — defeating the entire privacy design.
     *         Production hashing happens in the frontend; this exists so the
     *         canonical field order is unambiguously documented on-chain.
     *
     *         abi.encode, NOT abi.encodePacked: packed encoding of adjacent
     *         dynamic strings can collide, e.g. ("Ahmed","Ali") and
     *         ("Ahme","dAli") produce identical bytes. abi.encode
     *         length-prefixes each field and cannot collide.
     *
     *         CANONICAL FORM IS DEFINED OFF-CHAIN. This function hashes exactly
     *         the bytes it is given; it does not normalise them. Callers must
     *         pass already-canonicalised values, produced by the single
     *         implementation in frontend/src/lib/certHash.js:
     *           NFC -> strip zero-width -> collapse whitespace runs -> trim,
     *           with case deliberately preserved.
     *         This lives at the application layer for two reasons: Unicode NFC
     *         normalisation requires Unicode data tables Solidity cannot reach,
     *         and canonicalisation is a policy that may need to evolve, which an
     *         immutable contract is the wrong place to freeze. The contract's
     *         job is to fix field order and types — which is all it does.
     */
    function computeCertificateHash(
        string calldata studentName,
        string calldata studentId,
        string calldata programme,
        string calldata cgpa,
        uint64          graduationDate,
        string calldata certificateSerial
    ) external pure returns (bytes32) {
        return keccak256(
            abi.encode(studentName, studentId, programme, cgpa, graduationDate, certificateSerial)
        );
    }
}
