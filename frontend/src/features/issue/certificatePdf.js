import { jsPDF } from "jspdf";
import { chainName, EXPECTED_CHAIN_ID } from "../../lib/chain";
import { formatTimestamp } from "../../lib/dates";

/**
 * PDF generation, as a pure function of (snapshot fields, hash, QR canvas).
 *
 * The caller passes the SNAPSHOT taken at submit time, never live form state:
 * editing a field after issuing must not produce a PDF that fails
 * verification. The QR encodes the same snapshot, so paper, QR and chain all
 * describe identical bytes (the canonical form is what prints).
 */
export function downloadCertificatePdf(fields, hash, qrCanvasContainer) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header
  doc.setFontSize(22);
  doc.text("UCSI University", pageWidth / 2, 30, { align: "center" });
  doc.setFontSize(16);
  doc.text("Certificate of Achievement", pageWidth / 2, 42, { align: "center" });

  // Divider
  doc.setDrawColor(26, 86, 219);
  doc.setLineWidth(0.5);
  doc.line(30, 48, pageWidth - 30, 48);

  // Certificate details
  doc.setFontSize(12);
  doc.setTextColor(55, 65, 81);
  const startY = 62;
  const lineHeight = 10;
  const rows = [
    ["Student Name", fields.studentName],
    ["Student ID", fields.studentId],
    ["Programme", fields.programme],
    ["CGPA", fields.cgpa],
    ["Graduation Date", formatTimestamp(fields.graduationDate)],
    ["Certificate Serial", fields.certificateSerial],
  ];

  rows.forEach(([label, value], i) => {
    const y = startY + i * lineHeight;
    doc.setFont(undefined, "bold");
    doc.text(label + ":", 25, y);
    doc.setFont(undefined, "normal");
    doc.text(String(value), 80, y);
  });

  // Hash
  const hashY = startY + rows.length * lineHeight + 5;
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  doc.text("Certificate Hash:", 25, hashY);
  doc.text(hash, 25, hashY + 5);

  // Embedded QR (rendered off-screen by the page)
  const canvas = qrCanvasContainer?.querySelector("canvas");
  if (canvas) {
    const imgData = canvas.toDataURL("image/png");
    const qrSize = 50;
    doc.addImage(imgData, "PNG", pageWidth / 2 - qrSize / 2, hashY + 12, qrSize, qrSize);
    doc.setFontSize(8);
    doc.text("Scan to verify", pageWidth / 2, hashY + 12 + qrSize + 5, { align: "center" });
  }

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(156, 163, 175);
  doc.text(
    `Certificate hash anchored on-chain (${chainName(EXPECTED_CHAIN_ID)}).`,
    pageWidth / 2,
    280,
    { align: "center" }
  );

  doc.save(`certificate-${fields.certificateSerial || "download"}.pdf`);
}
