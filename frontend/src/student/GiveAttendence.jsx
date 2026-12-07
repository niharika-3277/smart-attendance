import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { FiLogIn, FiLogOut } from "react-icons/fi";
import Navbar from "../components/Navbar";
import api, { getErrorMessage } from "../auth/api";
import useTodayAttendance from "../hooks/useTodayAttendance";
import { formatTime } from "../utils/format";

const GEO_ERRORS = {
  1: "Location permission was denied. Allow location access for this site and try again.",
  2: "Your location is unavailable. Check that GPS or location services are on.",
  3: "Finding your location took too long. Move to an open area and try again.",
};

const STATUS_POLL_MS = 4000;

function formatClock(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  return `${minutes}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

export default function GiveAttendence() {
  const { record, loading: statusLoading, error: statusError, reload } = useTodayAttendance();
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [qr, setQr] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  const secondsLeft = qr ? Math.max(0, Math.ceil((qr.expiresAt - now) / 1000)) : 0;
  const qrActive = Boolean(qr) && secondsLeft > 0;

  useEffect(() => {
    if (!qr) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [qr]);

  useEffect(() => {
    if (!qrActive) return undefined;
    const id = window.setInterval(() => reload({ silent: true }), STATUS_POLL_MS);
    return () => window.clearInterval(id);
  }, [qrActive, reload]);

  useEffect(() => {
    if (!qr || !record) return;
    const recorded = qr.action === "Clock In" ? Boolean(record.clock_in) : Boolean(record.clock_out);
    if (recorded) {
      setQr(null);
      setNotice(`${qr.action} recorded successfully.`);
    }
  }, [qr, record]);

  useEffect(() => {
    if (qr && secondsLeft === 0) {
      reload({ silent: true });
    }
  }, [qr, secondsLeft, reload]);

  const canClockIn = !statusLoading && !record;
  const canClockOut = !statusLoading && Boolean(record?.clock_in) && !record?.clock_out;

  const generate = (action) => {
    if (pending) return;
    setError("");
    setNotice("");
    setQr(null);

    if (!window.isSecureContext) {
      setError("Location access needs HTTPS (or localhost). Open the site over a secure connection.");
      return;
    }
    if (!navigator.geolocation) {
      setError("Your browser does not support location access.");
      return;
    }

    setPending(action);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { data } = await api.post("generate-qr/", {
            action,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
          const started = Date.now();
          setNow(started);
          setQr({
            token: data.token,
            action: data.action,
            expiresAt: started + data.expires_in * 1000,
          });
        } catch (err) {
          setError(getErrorMessage(err, "Could not generate your QR code."));
          reload({ silent: true });
        } finally {
          setPending("");
        }
      },
      (geoError) => {
        setError(GEO_ERRORS[geoError.code] || "Could not get your location.");
        setPending("");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  };

  let todayText = "Not clocked in yet";
  if (record?.clock_out) {
    todayText = `Completed (in ${formatTime(record.clock_in)}, out ${formatTime(record.clock_out)})`;
  } else if (record?.clock_in) {
    todayText = `Clocked in at ${formatTime(record.clock_in)}`;
  }

  return (
    <>
      <Navbar />
      <main className="app-page">
        <div className="app-page__inner stack">
          <h1 className="app-page__title">Give attendance</h1>

          {notice && (
            <div className="ui-alert ui-alert--success" role="status">
              {notice}
            </div>
          )}
          {(error || statusError) && (
            <div className="ui-alert ui-alert--error" role="alert">
              {error || statusError}
            </div>
          )}

          <section className="ui-card">
            <p className="ui-label">Today</p>
            <p className="status-line">{statusLoading ? "Checking…" : todayText}</p>

            <div className="action-row">
              <button
                type="button"
                className="ui-btn ui-btn--primary"
                onClick={() => generate("Clock In")}
                disabled={!canClockIn || Boolean(pending)}
              >
                <FiLogIn aria-hidden="true" /> {pending === "Clock In" ? "Checking location…" : "Clock in"}
              </button>
              <button
                type="button"
                className="ui-btn ui-btn--secondary"
                onClick={() => generate("Clock Out")}
                disabled={!canClockOut || Boolean(pending)}
              >
                <FiLogOut aria-hidden="true" /> {pending === "Clock Out" ? "Checking location…" : "Clock out"}
              </button>
            </div>
            <p className="ui-hint">
              We check that you are at the attendance location, then show a QR code for the admin to scan.
            </p>
          </section>

          {qr && (
            <section className="ui-card qr-panel" aria-live="polite">
              {qrActive ? (
                <>
                  <h2 className="qr-panel__title">{qr.action} QR code</h2>
                  <div className="qr-frame">
                    <QRCodeSVG value={qr.token} size={240} level="M" />
                  </div>
                  <p className="ui-muted">Show this to the admin. It expires in {formatClock(secondsLeft)}.</p>
                </>
              ) : (
                <>
                  <h2 className="qr-panel__title">QR code expired</h2>
                  <p className="ui-muted">Generate a new one to continue.</p>
                </>
              )}
            </section>
          )}
        </div>
      </main>
    </>
  );
}