import { Link } from "react-router-dom";
import { FiClock, FiList } from "react-icons/fi";
import Navbar from "../components/Navbar";
import { getSession } from "../auth/api";
import useTodayAttendance from "../hooks/useTodayAttendance";
import { formatTime } from "../utils/format";

export default function StudentDashboard() {
  const username = getSession().user?.username || "Student";
  const { record, loading, error } = useTodayAttendance();

  let statusText = "Not clocked in yet";
  let badge = "ui-badge--neutral";
  if (loading) {
    statusText = "Checking…";
  } else if (record?.clock_out) {
    statusText = `Completed: in ${formatTime(record.clock_in)}, out ${formatTime(record.clock_out)}`;
    badge = "ui-badge--success";
  } else if (record?.clock_in) {
    statusText = `Clocked in at ${formatTime(record.clock_in)}`;
    badge = "ui-badge--warning";
  }

  return (
    <>
      <Navbar />
      <main className="app-page">
        <div className="app-page__inner stack">
          <h1 className="app-page__title">Welcome, {username}</h1>

          {error && (
            <div className="ui-alert ui-alert--error" role="alert">
              {error}
            </div>
          )}

          <section className="ui-card">
            <p className="ui-label">Today</p>
            <span className={`ui-badge ${badge}`}>{statusText}</span>
          </section>

          <div className="dash-grid">
            <Link to="/student/GiveAttendence" className="dash-card">
              <span className="dash-card__icon" aria-hidden="true">
                <FiClock />
              </span>
              <span className="dash-card__title">Give attendance</span>
              <span className="dash-card__text">Generate your QR code to clock in or out.</span>
            </Link>
            <Link to="/student/AttendenceRecords" className="dash-card">
              <span className="dash-card__icon" aria-hidden="true">
                <FiList />
              </span>
              <span className="dash-card__title">My attendance</span>
              <span className="dash-card__text">See your past attendance records.</span>
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}