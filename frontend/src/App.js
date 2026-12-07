import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import "./styles/app.css";
import ProtectedRoute, { PublicOnlyRoute } from "./components/ProtectedRoute";
import Login from "./auth/Login";
import Profile from "./auth/profile";
import AdminDashboard from "./admin/AdminDashboard";
import TakeRecords from "./admin/TakeRecords";
import AddStudents from "./admin/AddStudents";
import ShowAttendence from "./admin/ShowAttendence";
import StudentDashboard from "./student/StudentDashboard";
import GiveAttendence from "./student/GiveAttendence";
import AttendenceRecords from "./student/AttendenceRecords";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <PublicOnlyRoute>
              <Login />
            </PublicOnlyRoute>
          }
        />

        <Route element={<ProtectedRoute role="admin" />}>
          <Route path="/AdminDashboard" element={<AdminDashboard />} />
          <Route path="/admin/TakeRecords" element={<TakeRecords />} />
          <Route path="/admin/AddStudents" element={<AddStudents />} />
          <Route path="/admin/ShowAttendence" element={<ShowAttendence />} />
        </Route>

        <Route element={<ProtectedRoute role="student" />}>
          <Route path="/StudentDashboard" element={<StudentDashboard />} />
          <Route path="/student/GiveAttendence" element={<GiveAttendence />} />
          <Route path="/student/AttendenceRecords" element={<AttendenceRecords />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route path="/auth/profile" element={<Profile />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}