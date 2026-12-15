import { useState, useRef, useEffect } from "react";
import { Html5Qrcode } from "html5-qrcode";

/**
 * Camera lifecycle for the QR path, kept out of the page so the messy part —
 * starting, stopping and unmount-cleanup of a live camera stream — has one
 * owner.
 *
 * Requests the REAR camera (facingMode: environment): the expected user is an
 * employer pointing a phone at a printed certificate.
 *
 * `onDecode` receives the parsed six fields. Scan → answer with no second
 * click — the caller runs verification immediately on the decoded values.
 */
export default function QrScanner({ onDecode, onError }) {
  const [scanning, setScanning] = useState(false);
  const scannerRef = useRef(null);

  async function start() {
    setScanning(true);
    // Wait one tick so the container div renders before the library mounts into it.
    await new Promise((r) => setTimeout(r, 50));

    const scanner = new Html5Qrcode("qr-reader");
    scannerRef.current = scanner;

    try {
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          try {
            const parsed = JSON.parse(decodedText);
            const fields = {
              studentName: parsed.studentName || "",
              studentId: parsed.studentId || "",
              programme: parsed.programme || "",
              cgpa: parsed.cgpa || "",
              graduationDate: parsed.graduationDate?.toString() || "",
              certificateSerial: parsed.certificateSerial || "",
            };
            stop();
            onDecode(fields);
          } catch {
            // Not valid JSON — ignore this frame and keep scanning.
          }
        }
      );
    } catch (err) {
      onError?.("Camera access denied or unavailable: " + err.message);
      setScanning(false);
    }
  }

  function stop() {
    if (scannerRef.current) {
      scannerRef.current.stop().catch(() => {});
      scannerRef.current = null;
    }
    setScanning(false);
  }

  // The camera must not outlive the page (unmount during an active scan).
  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  return (
    <div className="qr-scanner">
      <button
        type="button"
        className="btn btn-secondary"
        onClick={scanning ? stop : start}
      >
        {scanning ? "Stop scanner" : "Scan QR code"}
      </button>
      {scanning && <div id="qr-reader" className="qr-reader" />}
    </div>
  );
}
