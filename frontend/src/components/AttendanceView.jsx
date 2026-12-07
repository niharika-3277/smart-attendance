import { isCancel } from "axios";
import { useEffect, useState } from "react";
import { FiRefreshCw, FiSearch } from "react-icons/fi";
import api, { getErrorMessage } from "../auth/api";
import { formatDate, formatTime, statusBadgeClass } from "../utils/format";

export default function AttendanceView({ admin = false, title }) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(id);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    setError("");

    api
      .get("attendance/", {
        params: {
          search: debouncedSearch || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        },
        signal: controller.signal,
      })
      .then(({ data }) => {
        setRows(Array.isArray(data) ? data : []);
        setStatus("ready");
      })
      .catch((err) => {
        if (isCancel(err)) return;
        setError(getErrorMessage(err, "Could not load attendance records."));
        setStatus("error");
      });

    return () => controller.abort();
  }, [debouncedSearch, dateFrom, dateTo, reloadKey]);

  const hasFilters = Boolean(search || dateFrom || dateTo);
  const invalidRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setDateFrom("");
    setDateTo("");
  };

  return (
    <>
      <div className="page-head">
        <h1 className="app-page__title">{title}</h1>
        <button
          type="button"
          className="ui-btn ui-btn--secondary"
          onClick={() => setReloadKey((key) => key + 1)}
          disabled={status === "loading"}
        >
          <FiRefreshCw aria-hidden="true" /> Refresh
        </button>
      </div>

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
                placeholder={admin ? "Name, student ID, email or course" : "Course"}
              />
            </span>
          </label>
          <label>
            <span className="ui-label">From</span>
            <input
              className="ui-input"
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(event) => setDateFrom(event.target.value)}
            />
          </label>
          <label>
            <span className="ui-label">To</span>
            <input
              className="ui-input"
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(event) => setDateTo(event.target.value)}
            />
          </label>
          {hasFilters && (
            <button type="button" className="ui-btn ui-btn--ghost" onClick={clearFilters}>
              Clear
            </button>
          )}
        </div>

        {invalidRange && <p className="ui-error">The start date must be on or before the end date.</p>}

        {status === "error" && (
          <div className="ui-alert ui-alert--error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="ui-btn ui-btn--secondary ui-btn--sm"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Try again
            </button>
          </div>
        )}

        {status === "loading" && (
          <div className="ui-loading" role="status">
            <span className="ui-spinner" aria-hidden="true" /> Loading records…
          </div>
        )}

        {status === "ready" && rows.length === 0 && (
          <p className="ui-empty">{hasFilters ? "No records match your filters." : "No attendance records yet."}</p>
        )}

        {status === "ready" && rows.length > 0 && (
          <>
            <p className="ui-hint">
              {rows.length} record{rows.length === 1 ? "" : "s"}
            </p>
            <div className="ui-table-wrap">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    {admin && <th>Name</th>}
                    {admin && <th>Student ID</th>}
                    <th>Course</th>
                    <th>Clock in</th>
                    <th>Clock out</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDate(row.date)}</td>
                      {admin && <td>{row.name || "—"}</td>}
                      {admin && <td>{row.student_id || "—"}</td>}
                      <td>{row.course || "—"}</td>
                      <td>{formatTime(row.clock_in)}</td>
                      <td>{formatTime(row.clock_out)}</td>
                      <td>
                        <span className={`ui-badge ${statusBadgeClass(row.status)}`}>{row.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}