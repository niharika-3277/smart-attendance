from django.contrib import admin

from .models import OTP, Attendance, StudentProfile


@admin.register(StudentProfile)
class StudentProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "student_id", "phone_no", "course", "joining_date", "ending_date")
    search_fields = ("user__username", "user__email", "student_id", "phone_no")


@admin.register(Attendance)
class AttendanceAdmin(admin.ModelAdmin):
    list_display = ("name", "student_id", "course", "date", "clock_in", "clock_out")
    list_filter = ("date", "course")
    search_fields = ("name", "student_id", "email")


@admin.register(OTP)
class OTPAdmin(admin.ModelAdmin):
    list_display = ("user", "attempts", "created_at")