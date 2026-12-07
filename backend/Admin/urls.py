from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AddStudentsView,
    AttendanceList,
    ChangePasswordView,
    CurrentStudentProfile,
    GenerateQRView,
    ProfileView,
    RecordAttendanceView,
    SendOTPView,
    UpdateProfileView,
    VerifyOTPView,
)

router = DefaultRouter()
router.register(r"add-student", AddStudentsView, basename="add_student")

urlpatterns = [
    # Auth (password -> OTP -> JWT)
    path("send-otp/", SendOTPView.as_view(), name="send_otp"),
    path("verify-otp/", VerifyOTPView.as_view(), name="verify_otp"),

    # Attendance
    path("generate-qr/", GenerateQRView.as_view(), name="generate_qr"),
    path("record-attendance/", RecordAttendanceView.as_view(), name="record_attendance"),
    path("attendance/", AttendanceList.as_view(), name="attendance_list"),

    # Profile
    path("student-profile/me/", CurrentStudentProfile.as_view(), name="current_student_profile"),
    path("profile/", ProfileView.as_view(), name="profile"),
    path("profile/update/", UpdateProfileView.as_view(), name="update_profile"),
    path("profile/change-password/", ChangePasswordView.as_view(), name="change_password"),

    # Admin student CRUD
    path("", include(router.urls)),
]