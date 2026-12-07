import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { FiLogOut, FiMenu, FiX } from "react-icons/fi";
import { clearSession, getSession, homePathFor, SESSION_EVENT } from "../auth/api";
import Modal from "./Modal";
import logo from "../assets/logo.png";

const LINKS = {
  admin: [
    { to: "/AdminDashboard", label: "Dashboard" },
    { to: "/admin/AddStudents", label: "Students" },
    { to: "/admin/ShowAttendence", label: "Records" },
    { to: "/admin/TakeRecords", label: "Scan QR" },
  ],
  student: [
    { to: "/StudentDashboard", label: "Dashboard" },
    { to: "/student/GiveAttendence", label: "Give Attendance" },
    { to: "/student/AttendenceRecords", label: "My Records" },
  ],
};

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [session, setSession] = useState(getSession);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    const sync = () => {
      const next = getSession();
      setSession(next);
      if (!next.isAuthenticated) {
        navigate("/", { replace: true });
      }
    };
    window.addEventListener(SESSION_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SESSION_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [navigate]);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const handleLogout = () => {
    setConfirmOpen(false);
    clearSession();
    navigate("/", { replace: true });
  };

  const links = LINKS[session.role] || [];
  const username = session.user?.username || "Account";
  const roleLabel = session.role === "admin" ? "Admin" : "Student";

  return (
    <>
      <header className="app-nav">
        <div className="app-nav__inner">
          <NavLink to={homePathFor(session.role)} className="app-nav__brand">
            <img src={logo} alt="" width="40" height="28" />
            <span>My Attendance</span>
          </NavLink>

          <button
            type="button"
            className="app-nav__toggle"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="primary-nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <FiX size={22} /> : <FiMenu size={22} />}
          </button>

          <nav id="primary-nav" className={`app-nav__menu${menuOpen ? " is-open" : ""}`} aria-label="Primary">
            <ul className="app-nav__links">
              {links.map((link) => (
                <li key={link.to}>
                  <NavLink to={link.to} className="app-nav__link">
                    {link.label}
                  </NavLink>
                </li>
              ))}
            </ul>

            <div className="app-nav__actions">
              <NavLink to="/auth/profile" className="app-nav__user">
                <span className="app-nav__avatar" aria-hidden="true">
                  {username.charAt(0).toUpperCase()}
                </span>
                <span className="app-nav__user-text">
                  <span className="app-nav__user-name">{username}</span>
                  <span className="app-nav__user-role">{roleLabel}</span>
                </span>
              </NavLink>
              <button type="button" className="ui-btn ui-btn--ghost" onClick={() => setConfirmOpen(true)}>
                <FiLogOut aria-hidden="true" /> Log out
              </button>
            </div>
          </nav>
        </div>
      </header>

      {menuOpen && <div className="app-nav__backdrop" onClick={() => setMenuOpen(false)} />}

      {confirmOpen && (
        <Modal title="Log out?" onClose={() => setConfirmOpen(false)}>
          <p className="ui-muted">You will need to sign in again with a new one-time code.</p>
          <div className="ui-modal__actions">
            <button type="button" className="ui-btn ui-btn--secondary" onClick={() => setConfirmOpen(false)}>
              Cancel
            </button>
            <button type="button" className="ui-btn ui-btn--danger" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}