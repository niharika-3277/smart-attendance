import { useCallback, useEffect, useMemo, useState } from "react";
import { FiEdit2, FiPlus, FiSearch, FiTrash2 } from "react-icons/fi";
import Navbar from "../components/Navbar";
import Modal from "../components/Modal";
import TextField from "../components/TextField";
import api, { getErrorMessage, getFieldErrors } from "../auth/api";
import { formatDate } from "../utils/format";

const PASSWORD_HINT = "At least 8 characters with upper and lower case letters, a number and one of @ $ ! % * ? &";

const EMPTY_FORM = {
  username: "",
  email: "",
  student_id: "",
  phone_no: "",
  course: "",
  joining_date: "",
  ending_date: "",
  password: "",
  confirm_password: "",
};

export default function AddStudents() {
  const [students, setStudents] = useState([]);
  const [status, setStatus] = useState("loading");
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");

  const [editing, setEditing] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const load = useCallback(async () => {
    setStatus("loading");
    setLoadError("");
    try {
      const { data } = await api.get("add-student/");
      setStudents(Array.isArray(data) ? data : []);
      setStatus("ready");
    } catch (err) {
      setLoadError(getErrorMessage(err, "Could not load students."));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!notice) return undefined;
    const id = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(id);
  }, [notice]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return students;
    return students.filter((student) =>
      [student.username, student.email, student.student_id, student.phone_no, student.course]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    );
  }, [students, search]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setFormError("");
    setFormOpen(true);
  };

  const openEdit = (student) => {
    setEditing(student);
    setForm({
      username: student.username || "",
      email: student.email || "",
      student_id: student.student_id || "",
      phone_no: student.phone_no || "",
      course: student.course || "",
      joining_date: student.joining_date || "",
      ending_date: student.ending_date || "",
      password: "",
      confirm_password: "",
    });
    setErrors({});
    setFormError("");
    setFormOpen(true);
  };

  const closeForm = () => {
    if (!saving) setFormOpen(false);
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    const payload = {
      username: form.username.trim(),
      email: form.email.trim(),
      student_id: form.student_id.trim(),
      phone_no: form.phone_no.trim(),
      course: form.course.trim(),
      joining_date: form.joining_date || null,
      ending_date: form.ending_date || null,
    };
    if (form.password || form.confirm_password) {
      payload.password = form.password;
      payload.confirm_password = form.confirm_password;
    }

    setSaving(true);
    setErrors({});
    setFormError("");

    try {
      if (editing) {
        await api.put(`add-student/${editing.id}/`, payload);
      } else {
        await api.post("add-student/", payload);
      }
      setFormOpen(false);
      setNotice(editing ? "Student updated." : "Student added.");
      await load();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setErrors(fieldErrors);
      setFormError(Object.keys(fieldErrors).length ? "" : getErrorMessage(err, "Could not save the student."));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await api.delete(`add-student/${deleteTarget.id}/`);
      setDeleteTarget(null);
      setNotice("Student deleted.");
      await load();
    } catch (err) {
      setDeleteError(getErrorMessage(err, "Could not delete the student."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Navbar />
      <main className="app-page">
        <div className="app-page__inner app-page__inner--wide">
          <div className="page-head">
            <h1 className="app-page__title">Students</h1>
            <button type="button" className="ui-btn ui-btn--primary" onClick={openAdd}>
              <FiPlus aria-hidden="true" /> Add student
            </button>
          </div>

          {notice && (
            <div className="ui-alert ui-alert--success" role="status">
              {notice}
            </div>
          )}

          <section className="ui-card">
            <div className="toolbar">
              <label className="toolbar__search">
                <span className="ui-label">Search</span>
                <span className="ui-input-wrap">
                  <FiSearch className="ui-input-icon" aria-hidden="true" />
                  <input
                    className="ui-input ui-input--icon"
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Name, email, student ID, phone or course"
                  />
                </span>
              </label>
            </div>

            {status === "loading" && (
              <div className="ui-loading" role="status">
                <span className="ui-spinner" aria-hidden="true" /> Loading students…
              </div>
            )}

            {status === "error" && (
              <div className="ui-alert ui-alert--error" role="alert">
                <span>{loadError}</span>
                <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={load}>
                  Try again
                </button>
              </div>
            )}

            {status === "ready" && visible.length === 0 && (
              <p className="ui-empty">
                {students.length === 0 ? "No students yet. Add the first one." : "No students match your search."}
              </p>
            )}

            {status === "ready" && visible.length > 0 && (
              <div className="ui-table-wrap">
                <table className="ui-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Name</th>
                      <th>Student ID</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>Course</th>
                      <th>Joining</th>
                      <th>Ending</th>
                      <th>
                        <span className="ui-sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((student, index) => (
                      <tr key={student.id}>
                        <td>{index + 1}</td>
                        <td>{student.username}</td>
                        <td>{student.student_id}</td>
                        <td>{student.email}</td>
                        <td>{student.phone_no}</td>
                        <td>{student.course || "—"}</td>
                        <td>{formatDate(student.joining_date)}</td>
                        <td>{formatDate(student.ending_date)}</td>
                        <td>
                          <div className="ui-row-actions">
                            <button
                              type="button"
                              className="ui-icon-btn"
                              onClick={() => openEdit(student)}
                              aria-label={`Edit ${student.username}`}
                            >
                              <FiEdit2 />
                            </button>
                            <button
                              type="button"
                              className="ui-icon-btn ui-icon-btn--danger"
                              onClick={() => {
                                setDeleteError("");
                                setDeleteTarget(student);
                              }}
                              aria-label={`Delete ${student.username}`}
                            >
                              <FiTrash2 />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </main>

      {formOpen && (
        <Modal title={editing ? "Edit student" : "Add student"} onClose={closeForm} size="lg">
          <form onSubmit={handleSubmit} noValidate>
            {formError && (
              <div className="ui-alert ui-alert--error" role="alert">
                {formError}
              </div>
            )}

            <div className="ui-form-grid">
              <TextField
                label="Name"
                name="username"
                value={form.username}
                onChange={handleChange}
                error={errors.username}
                autoComplete="off"
                required
              />
              <TextField
                label="Student ID"
                name="student_id"
                value={form.student_id}
                onChange={handleChange}
                error={errors.student_id}
                autoComplete="off"
                required
              />
              <TextField
                label="Email"
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                error={errors.email}
                autoComplete="off"
                required
              />
              <TextField
                label="Phone"
                name="phone_no"
                type="tel"
                value={form.phone_no}
                onChange={handleChange}
                error={errors.phone_no}
                autoComplete="off"
                required
              />
              <TextField
                label="Course"
                name="course"
                value={form.course}
                onChange={handleChange}
                error={errors.course}
                autoComplete="off"
              />
              <span aria-hidden="true" />
              <TextField
                label="Joining date"
                name="joining_date"
                type="date"
                value={form.joining_date}
                onChange={handleChange}
                error={errors.joining_date}
              />
              <TextField
                label="Ending date"
                name="ending_date"
                type="date"
                value={form.ending_date}
                onChange={handleChange}
                error={errors.ending_date}
              />
              <TextField
                label={editing ? "New password" : "Password"}
                name="password"
                type="password"
                value={form.password}
                onChange={handleChange}
                error={errors.password}
                autoComplete="new-password"
                hint={editing ? "Leave blank to keep the current password." : PASSWORD_HINT}
                required={!editing}
              />
              <TextField
                label="Confirm password"
                name="confirm_password"
                type="password"
                value={form.confirm_password}
                onChange={handleChange}
                error={errors.confirm_password}
                autoComplete="new-password"
                required={!editing}
              />
            </div>

            <div className="ui-modal__actions">
              <button type="button" className="ui-btn ui-btn--secondary" onClick={closeForm} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="ui-btn ui-btn--primary" disabled={saving}>
                {saving ? "Saving…" : editing ? "Save changes" : "Add student"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <Modal title="Delete student?" onClose={() => !deleting && setDeleteTarget(null)}>
          {deleteError && (
            <div className="ui-alert ui-alert--error" role="alert">
              {deleteError}
            </div>
          )}
          <p className="ui-muted">
            <strong>{deleteTarget.username}</strong> ({deleteTarget.student_id}) will lose access. Their past
            attendance records are kept.
          </p>
          <div className="ui-modal__actions">
            <button
              type="button"
              className="ui-btn ui-btn--secondary"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Cancel
            </button>
            <button type="button" className="ui-btn ui-btn--danger" onClick={confirmDelete} disabled={deleting}>
              {deleting ? "Deleting…" : "Delete"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}