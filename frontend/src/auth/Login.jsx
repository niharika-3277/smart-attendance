import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiEye, FiEyeOff, FiLock, FiMail } from "react-icons/fi";
import api, { getErrorMessage, homePathFor, saveSession } from "./api";
import logo from "../assets/logo.png";

const OTP_LENGTH = 6;
const EMPTY_OTP = Array(OTP_LENGTH).fill("");
const RESEND_COOLDOWN_SECONDS = 30;
const DEFAULT_EXPIRY_SECONDS = 300;

function formatClock(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export default function Login() {
  const navigate = useNavigate();
  const inputRefs = useRef([]);

  const [step, setStep] = useState("credentials");
  const [form, setForm] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState(EMPTY_OTP);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (step !== "otp") return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [step]);

  useEffect(() => {
    if (step === "otp") {
      inputRefs.current[0]?.focus();
    }
  }, [step]);

  const secondsLeft = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const otpValue = otp.join("");
  const otpExpired = step === "otp" && secondsLeft === 0;

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const requestOtp = async ({ resend = false } = {}) => {
    if (loading) return;
    setError("");
    setInfo("");
    setLoading(true);

    try {
      const { data } = await api.post("send-otp/", {
        email: form.email.trim(),
        password: form.password,
      });
      const started = Date.now();
      setNow(started);
      setExpiresAt(started + (data.expires_in || DEFAULT_EXPIRY_SECONDS) * 1000);
      setResendAt(started + RESEND_COOLDOWN_SECONDS * 1000);
      setOtp(EMPTY_OTP);
      setStep("otp");
      if (resend) {
        setInfo("A new code has been sent to your email.");
        inputRefs.current[0]?.focus();
      }
    } catch (err) {
      setError(getErrorMessage(err, "Could not send the code. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const handleCredentialsSubmit = (event) => {
    event.preventDefault();
    requestOtp();
  };

  const handleVerifySubmit = async (event) => {
    event.preventDefault();
    if (loading) return;

    if (otpValue.length < OTP_LENGTH) {
      setError("Enter the 6-digit code.");
      return;
    }
    if (otpExpired) {
      setError("This code has expired. Please request a new one.");
      return;
    }

    setError("");
    setInfo("");
    setLoading(true);

    try {
      const { data } = await api.post("verify-otp/", {
        email: form.email.trim(),
        otp: otpValue,
      });
      saveSession({
        access: data.access,
        refresh: data.refresh,
        role: data.role,
        user: data.user,
      });
      navigate(homePathFor(data.role), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Could not verify the code. Please try again."));
      setOtp(EMPTY_OTP);
      inputRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const fillFrom = (start, digits) => {
    const chars = digits.slice(0, OTP_LENGTH - start).split("");
    setOtp((previous) => {
      const next = [...previous];
      chars.forEach((char, offset) => {
        next[start + offset] = char;
      });
      return next;
    });
    inputRefs.current[Math.min(start + chars.length, OTP_LENGTH - 1)]?.focus();
  };

  const handleOtpChange = (index, rawValue) => {
    const digits = rawValue.replace(/\D/g, "");
    if (!digits) {
      setOtp((previous) => {
        const next = [...previous];
        next[index] = "";
        return next;
      });
      return;
    }
    fillFrom(index, digits);
  };

  const handleOtpKeyDown = (event, index) => {
    if (event.key === "Backspace" && !otp[index] && index > 0) {
      event.preventDefault();
      setOtp((previous) => {
        const next = [...previous];
        next[index - 1] = "";
        return next;
      });
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (event, index) => {
    event.preventDefault();
    const digits = event.clipboardData.getData("text").replace(/\D/g, "");
    if (digits) fillFrom(index, digits);
  };

  const backToCredentials = () => {
    setStep("credentials");
    setOtp(EMPTY_OTP);
    setError("");
    setInfo("");
  };

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <img src={logo} alt="" width="56" height="40" />
          <span>My Attendance</span>
        </div>

        {step === "credentials" ? (
          <form onSubmit={handleCredentialsSubmit}>
            <h1 className="auth-title">Welcome back</h1>
            <p className="auth-subtitle">Sign in with your email and password. We will email you a one-time code.</p>

            {error && (
              <div className="ui-alert ui-alert--error" role="alert">
                {error}
              </div>
            )}

            <label className="ui-field">
              <span className="ui-label">Email</span>
              <span className="ui-input-wrap">
                <FiMail className="ui-input-icon" aria-hidden="true" />
                <input
                  className="ui-input ui-input--icon"
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleFieldChange}
                  autoComplete="username"
                  placeholder="you@example.com"
                  required
                />
              </span>
            </label>

            <label className="ui-field">
              <span className="ui-label">Password</span>
              <span className="ui-input-wrap">
                <FiLock className="ui-input-icon" aria-hidden="true" />
                <input
                  className="ui-input ui-input--icon ui-input--action"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  value={form.password}
                  onChange={handleFieldChange}
                  autoComplete="current-password"
                  placeholder="Your password"
                  required
                />
                <button
                  type="button"
                  className="ui-input-action"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <FiEyeOff /> : <FiEye />}
                </button>
              </span>
            </label>

            <button type="submit" className="ui-btn ui-btn--primary ui-btn--block" disabled={loading}>
              {loading ? "Sending code…" : "Send one-time code"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifySubmit}>
            <button type="button" className="auth-back" onClick={backToCredentials}>
              <FiArrowLeft aria-hidden="true" /> Use a different account
            </button>

            <h1 className="auth-title">Enter your code</h1>
            <p className="auth-subtitle">
              We sent a 6-digit code to <strong>{form.email.trim()}</strong>.
            </p>

            {error && (
              <div className="ui-alert ui-alert--error" role="alert">
                {error}
              </div>
            )}
            {info && (
              <div className="ui-alert ui-alert--success" role="status">
                {info}
              </div>
            )}

            <div className="otp-grid" role="group" aria-label="One-time code">
              {otp.map((digit, index) => (
                <input
                  key={index}
                  ref={(element) => {
                    inputRefs.current[index] = element;
                  }}
                  className="ui-input otp-cell"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={index === 0 ? OTP_LENGTH : 1}
                  autoComplete={index === 0 ? "one-time-code" : "off"}
                  value={digit}
                  aria-label={`Digit ${index + 1}`}
                  onChange={(event) => handleOtpChange(index, event.target.value)}
                  onKeyDown={(event) => handleOtpKeyDown(event, index)}
                  onPaste={(event) => handleOtpPaste(event, index)}
                  onFocus={(event) => event.target.select()}
                />
              ))}
            </div>

            <p className={`auth-timer${otpExpired ? " is-expired" : ""}`} aria-live="polite">
              {otpExpired ? "Code expired" : `Code expires in ${formatClock(secondsLeft)}`}
            </p>

            <button
              type="submit"
              className="ui-btn ui-btn--primary ui-btn--block"
              disabled={loading || otpValue.length < OTP_LENGTH || otpExpired}
            >
              {loading ? "Verifying…" : "Verify and sign in"}
            </button>

            <div className="auth-resend">
              <span>Didn't get the code?</span>
              <button
                type="button"
                className="ui-link-btn"
                onClick={() => requestOtp({ resend: true })}
                disabled={loading || resendIn > 0}
              >
                {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}