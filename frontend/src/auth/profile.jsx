import { useCallback, useEffect, useState } from "react";
import { FiEdit2, FiKey } from "react-icons/fi";
import Navbar from "../components/Navbar";
import Modal from "../components/Modal";
import api, { getErrorMessage, getFieldErrors, updateSessionUser } from "./api";

const PASSWORD_HINT = "At least 8 characters with upper and lower case letters, a number and one of @ $ ! % * ? &";

function formatDate(value) {
  if (!value) return "—";
  const [year, month, day] = String(value).split("-");
  return year && month && day ? `${day}-${month}-${year}` : value;
}

function orDash(value) {
  return value ? value : "—";
}

function TextField({ label, name, value, onChange, error, type = "text", autoComplete, required = false, hint }) {
  const id = `field-${name}`;
  return (
    <div className="ui-field">
      <label className="ui-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        required={required}
        className={`ui-input${error ? " is-invalid" : ""}`}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {hint && !error && <p className="ui-hint">{hint}</p>}
      {error && (
        <p className="ui-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

const EMPTY_PASSWORD_FORM = { old_password: "", new_password: "", confirm_password: "" };

export default function Profile() {
  const [status, setStatus] = useState("loading");
  const [loadError, setLoadError] = useState("");
  const [profile, setProfile] = useState(null);
  const [role, setRole] = useState("");
  const [notice, setNotice] = useState("");

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [editErrors, setEditErrors] = useState({});
  const [editError, setEditError] = useState("");
  const [saving, setSaving] = useState(false);

  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState(EMPTY_PASSWORD_FORM);
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordError, setPasswordError] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);

  const loadProfile = useCallback(async () => {
    setStatus("loading");
    setLoadError("");
    try {
      const { data } = await api.get("profile/");
      setProfile(data.data);
      setRole(data.role);
      setStatus("ready");
    } catch (err) {
      setLoadError(getErrorMessage(err, "Could not load your profile."));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (!notice) return undefined;
    const id = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(id);
  }, [notice]);

  const isAdmin = role === "admin";

  const displayName = profile
    ? isAdmin
      ? [profile.first_name, profile.last_name].filter(Boolean).join(" ") || profile.username
      : profile.name || profile.username
    : "";

  const rows = profile
    ? isAdmin
      ? [
          ["Username", orDash(profile.username)],
          ["First name", orDash(profile.first_name)],
          ["Last name", orDash(profile.last_name)],
          ["Email", orDash(profile.email)],
        ]
      : [
          ["Username", orDash(profile.username || profile.name)],
          ["Email", orDash(profile.email)],
          ["Student ID", orDash(profile.student_id)],
          ["Course", orDash(profile.course)],
          ["Phone", orDash(profile.phone_no)],
          ["Joining date", formatDate(profile.joining_date)],
          ["Ending date", formatDate(profile.ending_date)],
        ]
    : [];

  const openEdit = () => {
    setEditForm({
      username: profile.username || profile.name || "",
      email: profile.email || "",
      phone_no: profile.phone_no || "",
      first_name: profile.first_name || "",
      last_name: profile.last_name || "",
    });
    setEditErrors({});
    setEditError("");
    setEditOpen(true);
  };

  const handleEditChange = (event) => {
    const { name, value } = event.target;
    setEditForm((previous) => ({ ...previous, [name]: value }));
  };

  const submitEdit = async (event) => {
    event.preventDefault();
    if (saving) return;

    const payload = isAdmin
      ? {
          username: editForm.username.trim(),
          email: editForm.email.trim(),
          first_name: editForm.first_name.trim(),
          last_name: editForm.last_name.trim(),
        }
      : {
          username: editForm.username.trim(),
          email: editForm.email.trim(),
          phone_no: editForm.phone_no.trim(),
        };

    setSaving(true);
    setEditErrors({});
    setEditError("");

    try {
      const { data } = await api.put("profile/update/", payload);
      setProfile(data.data);
      updateSessionUser({ username: data.data.username, email: data.data.email });
      setEditOpen(false);
      setNotice("Profile updated successfully.");
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setEditErrors(fieldErrors);
      setEditError(Object.keys(fieldErrors).length ? "" : getErrorMessage(err, "Could not update your profile."));
    } finally {
      setSaving(false);
    }
  };

  const openPassword = () => {
    setPasswordForm(EMPTY_PASSWORD_FORM);
    setPasswordErrors({});
    setPasswordError("");
    setShowPasswords(false);
    setPasswordOpen(true);
  };

  const handlePasswordChange = (event) => {
    const { name, value } = event.target;
    setPasswordForm((previous) => ({ ...previous, [name]: value }));
  };

  const submitPassword = async (event) => {
    event.preventDefault();
    if (passwordSaving) return;

    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setPasswordErrors({ confirm_password: "Passwords do not match." });
      setPasswordError("");
      return;
    }

    setPasswordSaving(true);
    setPasswordErrors({});
    setPasswordError("");

    try {
      await api.post("profile/change-password/", {
        old_password: passwordForm.old_password,
        new_password: passwordForm.new_password,
      });
      setPasswordForm(EMPTY_PASSWORD_FORM);
      setPasswordOpen(false);
      setNotice("Password changed successfully.");
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setPasswordErrors(fieldErrors);
      setPasswordError(
        Object.keys(fieldErrors).length ? "" : getErrorMessage(err, "Could not change your password.")
      );
    } finally {
      setPasswordSaving(false);
    }
  };

  const passwordFieldType = showPasswords ? "text" : "password";

  return (
    <>
      <Navbar />

      <main className="app-page">
        <div className="app-page__inner prof">
          <h1 className="app-page__title">My profile</h1>

          {notice && (
            <div className="ui-alert ui-alert--success" role="status">
              {notice}
            </div>
          )}

          {status === "loading" && (
            <div className="ui-loading" role="status">
              <span className="ui-spinner" aria-hidden="true" /> Loading your profile…
            </div>
          )}

          {status === "error" && (
            <div className="ui-alert ui-alert--error" role="alert">
              <span>{loadError}</span>
              <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={loadProfile}>
                Try again
              </button>
            </div>
          )}

          {status === "ready" && profile && (
            <section className="ui-card">
              <div className="prof__header">
                <span className="prof__avatar" aria-hidden="true">
                  {displayName.charAt(0).toUpperCase()}
                </span>
                <div className="prof__identity">
                  <h2 className="prof__name">{displayName}</h2>
                  <span className={`ui-badge ${isAdmin ? "ui-badge--accent" : "ui-badge--neutral"}`}>
                    {isAdmin ? "Admin" : "Student"}
                  </span>
                </div>
                <div className="prof__actions">
                  <button type="button" className="ui-btn ui-btn--primary" onClick={openEdit}>
                    <FiEdit2 aria-hidden="true" /> Edit profile
                  </button>
                  <button type="button" className="ui-btn ui-btn--secondary" onClick={openPassword}>
                    <FiKey aria-hidden="true" /> Change password
                  </button>
                </div>
              </div>

              <dl className="prof__list">
                {rows.map(([label, value]) => (
                  <div className="prof__row" key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      </main>

      {editOpen && (
        <Modal title="Edit profile" onClose={() => setEditOpen(false)}>
          <form onSubmit={submitEdit}>
            {editError && (
              <div className="ui-alert ui-alert--error" role="alert">
                {editError}
              </div>
            )}

            <TextField
              label="Username"
              name="username"
              value={editForm.username}
              onChange={handleEditChange}
              error={editErrors.username}
              autoComplete="username"
              required
            />
            <TextField
              label="Email"
              name="email"
              type="email"
              value={editForm.email}
              onChange={handleEditChange}
              error={editErrors.email}
              autoComplete="email"
              required
            />

            {isAdmin ? (
              <>
                <TextField
                  label="First name"
                  name="first_name"
                  value={editForm.first_name}
                  onChange={handleEditChange}
                  error={editErrors.first_name}
                  autoComplete="given-name"
                />
                <TextField
                  label="Last name"
                  name="last_name"
                  value={editForm.last_name}
                  onChange={handleEditChange}
                  error={editErrors.last_name}
                  autoComplete="family-name"
                />
              </>
            ) : (
              <TextField
                label="Phone number"
                name="phone_no"
                type="tel"
                value={editForm.phone_no}
                onChange={handleEditChange}
                error={editErrors.phone_no}
                autoComplete="tel"
                required
              />
            )}

            <div className="ui-modal__actions">
              <button type="button" className="ui-btn ui-btn--secondary" onClick={() => setEditOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="ui-btn ui-btn--primary" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {passwordOpen && (
        <Modal title="Change password" onClose={() => setPasswordOpen(false)}>
          <form onSubmit={submitPassword}>
            {passwordError && (
              <div className="ui-alert ui-alert--error" role="alert">
                {passwordError}
              </div>
            )}

            <TextField
              label="Current password"
              name="old_password"
              type={passwordFieldType}
              value={passwordForm.old_password}
              onChange={handlePasswordChange}
              error={passwordErrors.old_password}
              autoComplete="current-password"
              required
            />
            <TextField
              label="New password"
              name="new_password"
              type={passwordFieldType}
              value={passwordForm.new_password}
              onChange={handlePasswordChange}
              error={passwordErrors.new_password}
              autoComplete="new-password"
              hint={PASSWORD_HINT}
              required
            />
            <TextField
              label="Confirm new password"
              name="confirm_password"
              type={passwordFieldType}
              value={passwordForm.confirm_password}
              onChange={handlePasswordChange}
              error={passwordErrors.confirm_password}
              autoComplete="new-password"
              required
            />

            <label className="ui-check">
              <input
                type="checkbox"
                checked={showPasswords}
                onChange={(event) => setShowPasswords(event.target.checked)}
              />
              Show passwords
            </label>

            <div className="ui-modal__actions">
              <button type="button" className="ui-btn ui-btn--secondary" onClick={() => setPasswordOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="ui-btn ui-btn--primary" disabled={passwordSaving}>
                {passwordSaving ? "Updating…" : "Update password"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}