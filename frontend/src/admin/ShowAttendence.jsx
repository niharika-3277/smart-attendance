import Navbar from "../components/Navbar";
import AttendanceView from "../components/AttendanceView";

export default function ShowAttendence() {
  return (
    <>
      <Navbar />
      <main className="app-page">
        <div className="app-page__inner app-page__inner--wide">
          <AttendanceView admin title="Attendance records" />
        </div>
      </main>
    </>
  );
}