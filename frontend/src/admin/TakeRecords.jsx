import { useEffect, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { FiCheckCircle, FiRefreshCw, FiXCircle } from "react-icons/fi";
import Navbar from "../components/Navbar";
import api, { getErrorMessage } from "../auth/api";
import { formatDate, formatTime } from "../utils/format";

const READER_ID = "qr-reader";

const CAMERA_HELP =
  "Could not start the camera. Allow camera access in your browser and open this page over HTTPS or on localhost.";

export default function TakeRecords() {
  const [phase, setPhase] = useState("scanning");
  const [attempt, setAttempt] = useState(0);
  const [cameraError, setCameraError] = useState("");
  const [result, setResult] = useState(null);

  const scanning = phase === "scanning";

  useEffect(() => {
    if (!scanning) return undefined;

    let cancelled = false;
    let handled = false;
    let scanner = null;

    const submit = async (token) => {
      setPhase("processing");
      setResult(null);
      try {
        const { data } = await api.post("record-attendance/", { token });
        setResult({ ok: true, message: data.message, record: data.record });
      } catch (err) {
        setResult({ ok: false, message: getErrorMessage(err, "Could not record attendance.") });
      } finally {
        setPhase("done");
      }
    };

    // Camera start/stop calls are chained so React StrictMode's double effect
    // never has two scanners starting on the same element at once.
    scannerQueue = scannerQueue.then(async () => {
      if (cancelled) return;
      scanner = new Html5Qrcode(READER_ID, { verbose: false });
      try {
        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: (width, height) => {
              const size = Math.floor(Math.min(width, height) * 0.75);
              return { width: size, height: size };
            },
          },
          (decodedText) => {
            if (handled) return;
            handled = true;
            submit(decodedText);
          },
          () => {}
        );
      } catch {
        scanner = null;
        if (!cancelled) setCameraError(CAMERA_HELP);
      }
    });

    return () => {
      cancelled = true;
      scannerQueue = scannerQueue.then(async () => {
        if (!scanner) return;
        try {
          await scanner.stop();
        } catch {
          // already stopped
        }
        try {
          scanner.clear();
        } catch {
          // element already gone
        }
      });
    };
  }, [scanning, attempt]);

  const scanNext = () => {
    setResult(null);
    setCameraError("");
    setPhase("scanning");
  };

  const retryCamera = () => {
    setCameraError("");
    setAttempt((count) => count + 1);
  };

  const record = result?.record;

  return (
    <>
      <Navbar />
      <main className="app-page">
        <div className="app-page__inner">
          <h1 className="app-page__title">Scan attendance QR</h1>

          <section className="ui-card scan">
            {scanning && (
              <>
                <p className="ui-muted">Point the camera at the QR code on the student's phone.</p>

                {cameraError && (
                  <div className="ui-alert ui-alert--error" role="alert">
                    <span>{cameraError}</span>
                    <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={retryCamera}>
                      Retry
                    </button>
                  </div>
                )}

                <div id={READER_ID} className="scan__reader" />
              </>
            )}

            {phase === "processing" && (
              <div className="ui-loading" role="status">
                <span className="ui-spinner" aria-hidden="true" /> Recording attendance…
              </div>
            )}

            {phase === "done" && result && (
              <div className={`result-card ${result.ok ? "is-success" : "is-error"}`} role="status">
                <div className="result-card__head">
                  {result.ok ? <FiCheckCircle aria-hidden="true" /> : <FiXCircle aria-hidden="true" />}
                  <strong>{result.message}</strong>
                </div>

                {record && (
                  <dl className="result-card__details">
                    <div>
                      <dt>Name</dt>
                      <dd>{record.name || "—"}</dd>
                    </div>
                    <div>
                      <dt>Student ID</dt>
                      <dd>{record.student_id}</dd>
                    </div>
                    <div>
                      <dt>Course</dt>
                      <dd>{record.course || "—"}</dd>
                    </div>
                    <div>
                      <dt>Date</dt>
                      <dd>{formatDate(record.date)}</dd>
                    </div>
                    <div>
                      <dt>Clock in</dt>
                      <dd>{formatTime(record.clock_in)}</dd>
                    </div>
                    <div>
                      <dt>Clock out</dt>
                      <dd>{formatTime(record.clock_out)}</dd>
                    </div>
                  </dl>
                )}

                <button type="button" className="ui-btn ui-btn--primary" onClick={scanNext}>
                  <FiRefreshCw aria-hidden="true" /> Scan next student
                </button>
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}

let scannerQueue = Promise.resolve();