import Field from "./Field";
import { FIELD_LABELS } from "./certificateFieldMeta";
import { timestampToDate } from "../lib/dates";

/**
 * The six certificate fields, shared by Verify and Issue.
 *
 * They MUST stay identical on both pages: the hash is computed from exactly
 * these six values, so a field present on one page and absent on the other
 * would make honest input unverifiable. Sharing the component makes that
 * impossible rather than merely intended.
 *
 * The date field converts through lib/dates.js so both pages anchor the same
 * UTC-midnight timestamp byte for byte.
 */

const PLACEHOLDERS = {
  studentName: "Alice Tan",
  studentId: "1001234",
  programme: "BEng Computer Engineering",
  cgpa: "3.75",
  certificateSerial: "UCSI-2026-000001",
};

export default function CertificateFields({ fields, onField, onDate }) {
  const text = (name) => (
    <Field key={name} label={FIELD_LABELS[name]}>
      {(a11y) => (
        <input
          {...a11y}
          name={name}
          value={fields[name]}
          onChange={onField}
          placeholder={PLACEHOLDERS[name]}
          autoComplete="off"
          required
        />
      )}
    </Field>
  );

  return (
    <div className="field-grid">
      {text("studentName")}
      {text("studentId")}
      {text("programme")}
      {text("cgpa")}
      <Field label={FIELD_LABELS.graduationDate}>
        {(a11y) => (
          <input
            {...a11y}
            type="date"
            name="graduationDatePicker"
            value={timestampToDate(fields.graduationDate)}
            onChange={onDate}
            required
          />
        )}
      </Field>
      {text("certificateSerial")}
    </div>
  );
}
