import secrets
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone


class OTP(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="otps",
    )
    code = models.CharField(max_length=6)
    attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "OTP"
        verbose_name_plural = "OTPs"

    def __str__(self):
        return f"{self.user.email} (created {self.created_at:%Y-%m-%d %H:%M:%S})"

    @staticmethod
    def generate_code():
        """Cryptographically secure 6-digit code."""
        return f"{secrets.randbelow(900000) + 100000}"

    @property
    def is_expired(self):
        expiry = self.created_at + timedelta(seconds=settings.OTP_EXPIRY_SECONDS)
        return timezone.now() > expiry

    @property
    def attempts_exhausted(self):
        return self.attempts >= settings.OTP_MAX_ATTEMPTS


class StudentProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    student_id = models.CharField(max_length=20, unique=True)
    phone_no = models.CharField(max_length=20, unique=True)
    course = models.CharField(max_length=50, null=True, blank=True)
    joining_date = models.DateField(null=True, blank=True)
    ending_date = models.DateField(null=True, blank=True)

    def __str__(self):
        return f"{self.user.username} ({self.student_id})"

    def is_enrolled_on(self, day):
        """True if `day` falls inside the student's joining/ending window."""
        if self.joining_date and day < self.joining_date:
            return False
        if self.ending_date and day > self.ending_date:
            return False
        return True


class AttendanceAction(models.TextChoices):
    CLOCK_IN = "Clock In", "Clock In"
    CLOCK_OUT = "Clock Out", "Clock Out"


class Attendance(models.Model):
    """
    One row per student per day. Name/email/course are stored as a snapshot so
    historical records survive later profile edits or student deletion.
    """

    name = models.CharField(max_length=100, null=True, blank=True)
    email = models.EmailField(null=True, blank=True)
    student_id = models.CharField(max_length=20, null=True, blank=True, db_index=True)
    course = models.CharField(max_length=50, null=True, blank=True)
    clock_in = models.DateTimeField(null=True, blank=True)
    clock_out = models.DateTimeField(null=True, blank=True)
    date = models.DateField(null=True, blank=True, db_index=True)

    class Meta:
        ordering = ["-date", "-clock_in"]
        constraints = [
            models.UniqueConstraint(
                fields=["student_id", "date"],
                name="unique_attendance_per_student_per_day",
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.date})"

    @property
    def status(self):
        if self.clock_in and self.clock_out:
            return "Present"
        if self.clock_in:
            return "Half Day"
        return "Absent"