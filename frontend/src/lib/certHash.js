import { ethers } from "ethers";

/**
 * SINGLE SOURCE OF TRUTH for the certificate hash.
 *
 * This module is imported by the frontend, by test/hashParity.test.js and by
 * scripts/seed.js. Do not copy this logic anywhere — a hand-mirrored copy is
 * exactly the drift the parity test is supposed to catch and cannot.
 */

// U+200B ZWSP, U+200C ZWNJ, U+200D ZWJ, U+FEFF ZWNBSP/BOM.
// Written as escapes on purpose: the literal characters are invisible in an editor.
const ZERO_WIDTH = new RegExp("\\u200B|\\u200C|\\u200D|\\uFEFF", "gu");

/**
 * Canonical form of a single certificate field.
 *
 * A hash is brittle by design: one differing byte means NOT FOUND. That is the
 * property we want against forgery, but it also means a verifier who types a
 * visually identical value must produce byte-identical input. Canonicalisation
 * is where "visually identical" is defined, and it lives here — at the
 * application layer — because the contract cannot do it (see below).
 *
 * The steps, in order:
 *   1. NFC   — "José" can be one codepoint (U+00E9) or two (e + U+0301). They
 *              render identically and hash differently. NFC composes both to
 *              the same bytes.
 *   2. strip zero-width — U+200B/C/D and U+FEFF are invisible and arrive free
 *              with any copy-paste out of a PDF. The six fields are Latin-script
 *              administrative data, so these carry no meaning here.
 *   3. collapse whitespace — \s covers NBSP (U+00A0) and tabs, so "Alice  Tan"
 *              and "Alice<NBSP>Tan" both become "Alice Tan".
 *   4. trim   — leading/trailing whitespace.
 *
 * Deliberately NOT done: case folding. "Ali" and "ALI" are different values in
 * a university record, and folding them would let one student's certificate
 * verify against another's data.
 */
export function canonicalizeField(value) {
  return String(value ?? "")
    .normalize("NFC")
    .replace(ZERO_WIDTH, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Canonical form of all six fields. */
export function canonicalizeFields(fields) {
  return {
    studentName: canonicalizeField(fields.studentName),
    studentId: canonicalizeField(fields.studentId),
    programme: canonicalizeField(fields.programme),
    cgpa: canonicalizeField(fields.cgpa),
    graduationDate: canonicalizeField(fields.graduationDate),
    certificateSerial: canonicalizeField(fields.certificateSerial),
  };
}

/**
 * Canonical certificate hash.
 *
 * Field order and abi.encode (NOT encodePacked) are load-bearing — see the
 * contract's computeCertificateHash. Input is canonicalised first, so
 * computeCertHash(raw) === contract.computeCertificateHash(...canonical).
 */
export function computeCertHash(fields) {
  const c = canonicalizeFields(fields);
  const coder = ethers.AbiCoder.defaultAbiCoder();
  const encoded = coder.encode(
    ["string", "string", "string", "string", "uint64", "string"],
    [
      c.studentName,
      c.studentId,
      c.programme,
      c.cgpa,
      BigInt(c.graduationDate),
      c.certificateSerial,
    ]
  );
  return ethers.keccak256(encoded);
}
