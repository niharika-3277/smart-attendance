import Navbar from "../components/Navbar";
import AttendanceView from "../components/AttendanceView";

export default function AttendenceRecords() {
  return (
    <>
      <Navbar />
      <main className="app-page">
        <div className="app-page__inner app-page__inner--wide">
          <AttendanceView title="My attendance" />
        </div>
      </main>
    </>
  );
}