import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiCamera, FiList, FiUsers } from "react-icons/fi";
import Navbar from "../components/Navbar";
import api, { getErrorMessage, getSession } from "../auth/api";
import { todayISO } from "../utils/format";

const ACTIONS = [
  {
    to: "/admin/TakeRecords",
    icon: FiCamera,
    title: "Scan QR",
    text: "Scan a student's QR code to record clock-in or clock-out.",
  },
  {
    to: "/admin/AddStudents",
    icon: FiUsers,
    title: "Students",
    text: "Add, edit or remove student accounts.",
  },
  {
    to: "/admin/ShowAttendence",
    icon: FiList,
    title: "Attendance records",
    text: "Search and filter attendance by student and date.",
  },
];

export default function AdminDashboard() {
  const username = getSession().user?.username || "Admin";
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const today = todayISO();

    Promise.all([
      api.get("add-student/"),
      api.get("attendance/", { params: { date_from: today, date_to: today } }),
    ])
      .then(([students, attendance]) => {
        if (cancelled) return;
        const rows = attendance.data;
        setStats({
          students: students.data.length,
          clockedIn: rows.length,
          completed: rows.filter((row) => row.clock_out).length,
        });
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, "Could not load today's summary."));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <Navbar />
      <main className="app-page">
        <div className="app-page__inner app-page__inner--wide stack">
          <h1 className="app-page__title">Welcome, {username}</h1>

          {error && (
            <div className="ui-alert ui-alert--error" role="alert">
              {error}
            </div>
          )}

          <div className="stat-grid">
            <div className="stat">
              <span className="stat__value">{stats ? stats.students : "—"}</span>
              <span className="stat__label">Students</span>
            </div>
            <div className="stat">
              <span className="stat__value">{stats ? stats.clockedIn : "—"}</span>
              <span className="stat__label">Clocked in today</span>
            </div>
            <div className="stat">
              <span className="stat__value">{stats ? stats.completed : "—"}</span>
              <span className="stat__label">Completed today</span>
            </div>
          </div>

          <div className="dash-grid">
            {ACTIONS.map(({ to, icon: Icon, title, text }) => (
              <Link key={to} to={to} className="dash-card">
                <span className="dash-card__icon" aria-hidden="true">
                  <Icon />
                </span>
                <span className="dash-card__title">{title}</span>
                <span className="dash-card__text">{text}</span>
              </Link>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}