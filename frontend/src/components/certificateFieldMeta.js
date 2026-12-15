/**
 * Shape and labels of the six certificate fields, shared by Verify, Issue and
 * the canonicalisation notice. Kept out of the component file so that file
 * exports only a component (fast-refresh rule), and out of lib/ because these
 * are presentation labels, not domain logic — the domain's field set is fixed
 * by lib/certHash.js.
 */

export const EMPTY_FIELDS = {
  studentName: "",
  studentId: "",
  programme: "",
  cgpa: "",
  graduationDate: "",
  certificateSerial: "",
};

export const FIELD_LABELS = {
  studentName: "Student name",
  studentId: "Student ID",
  programme: "Programme",
  cgpa: "CGPA",
  graduationDate: "Graduation date",
  certificateSerial: "Certificate serial",
};
