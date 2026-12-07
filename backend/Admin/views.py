import hmac
import logging
from math import atan2, cos, radians, sin, sqrt

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core import signing
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.db.models import F, Q
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import permissions, status, viewsets
from rest_framework.generics import ListAPIView
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import OTP, Attendance, AttendanceAction, StudentProfile
from .serializers import (
    AdminProfileSerializer,
    AttendanceSerializer,
    ChangePasswordSerializer,
    CredentialsSerializer,
    GenerateQRSerializer,
    ScanQRSerializer,
    StudentFullProfileSerializer,
    StudentProfileSerializer,
    StudentProfileUpdateSerializer,
    StudentSerializer,
    UserSerializer,
    VerifyOTPSerializer,
)

logger = logging.getLogger(__name__)
User = get_user_model()

QR_SALT = "attendance.qr.v1"


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------
def get_role(user):
    return "admin" if user.is_staff else "student"


def _first_message(errors, key=None):
    """Flatten a DRF error structure into one human-readable string."""
    if isinstance(errors, dict):
        for field, value in errors.items():
            message = _first_message(value, None if field == "non_field_errors" else field)
            if message:
                return message
        return None
    if isinstance(errors, (list, tuple)):
        for value in errors:
            message = _first_message(value, key)
            if message:
                return message
        return None
    return f"{key}: {errors}" if key else str(errors)


def error_response(serializer, http_status=status.HTTP_400_BAD_REQUEST):
    return Response(
        {
            "error": _first_message(serializer.errors) or "Invalid request.",
            "errors": serializer.errors,
        },
        status=http_status,
    )


def build_login_payload(user):
    refresh = RefreshToken.for_user(user)
    return {
        "user": UserSerializer(user).data,
        "access": str(refresh.access_token),
        "refresh": str(refresh),
        "role": get_role(user),
    }


def haversine_m(lat1, lon1, lat2, lon2):
    radius = 6371000  # metres
    d_lat = radians(lat2 - lat1)
    d_lon = radians(lon2 - lon1)
    a = sin(d_lat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(d_lon / 2) ** 2
    return radius * 2 * atan2(sqrt(a), sqrt(1 - a))


def check_transition(record, action):
    """Return an error message if `action` is not allowed given today's record."""
    if action == AttendanceAction.CLOCK_IN:
        if record is not None:
            return "You have already clocked in today."
    else:
        if record is None or not record.clock_in:
            return "You must clock in before clocking out."
        if record.clock_out:
            return "You have already clocked out today."
    return None


def parse_date_param(raw):
    try:
        return parse_date(raw) if raw else None
    except ValueError:
        return None


class IsStudent(permissions.BasePermission):
    """Authenticated non-staff user that has a StudentProfile."""

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and not user.is_staff
            and hasattr(user, "profile")
        )


# --------------------------------------------------------------------------
# Two-factor login (password -> email OTP -> JWT)
# --------------------------------------------------------------------------
class SendOTPView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []  # a stale/expired token must not block login
    throttle_scope = "otp-send"

    def post(self, request):
        serializer = CredentialsSerializer(data=request.data, context={"request": request})
        if not serializer.is_valid():
            return error_response(serializer)

        user = serializer.validated_data["user"]
        OTP.objects.filter(user=user).delete()
        otp = OTP.objects.create(user=user, code=OTP.generate_code())

        minutes = max(settings.OTP_EXPIRY_SECONDS // 60, 1)
        try:
            send_mail(
                subject="Your My Attendance login code",
                message=(
                    f"Your one-time password is {otp.code}.\n"
                    f"It expires in {minutes} minute(s). "
                    "If you did not try to sign in, you can ignore this email."
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=False,
            )
        except Exception:
            logger.exception("Failed to send OTP email to user id=%s", user.pk)
            otp.delete()
            return Response(
                {"error": "Could not send the OTP email. Please try again later."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {"message": "OTP sent successfully.", "expires_in": settings.OTP_EXPIRY_SECONDS}
        )


class VerifyOTPView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = "otp-verify"

    def post(self, request):
        serializer = VerifyOTPSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(serializer)

        email = serializer.validated_data["email"]
        code = serializer.validated_data["otp"]

        user = User.objects.filter(email__iexact=email, is_active=True).order_by("id").first()
        otp = OTP.objects.filter(user=user).first() if user else None  # newest first

        if otp is None:
            return Response({"error": "Invalid OTP."}, status=status.HTTP_400_BAD_REQUEST)

        if otp.is_expired:
            otp.delete()
            return Response(
                {"error": "OTP expired. Please request a new one."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if otp.attempts_exhausted:
            otp.delete()
            return Response(
                {"error": "Too many incorrect attempts. Please request a new OTP."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not hmac.compare_digest(otp.code, code):
            OTP.objects.filter(pk=otp.pk).update(attempts=F("attempts") + 1)
            return Response({"error": "Invalid OTP."}, status=status.HTTP_400_BAD_REQUEST)

        OTP.objects.filter(user=user).delete()
        return Response(build_login_payload(user))


# --------------------------------------------------------------------------
# Student management (admin only)
# --------------------------------------------------------------------------
class AddStudentsView(viewsets.ModelViewSet):
    serializer_class = StudentSerializer
    permission_classes = [permissions.IsAdminUser]

    def get_queryset(self):
        return (
            User.objects.filter(is_staff=False, is_superuser=False, profile__isnull=False)
            .select_related("profile")
            .order_by("-id")
        )


# --------------------------------------------------------------------------
# Attendance
# --------------------------------------------------------------------------
class CurrentStudentProfile(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        return Response(StudentProfileSerializer(request.user.profile).data)


class GenerateQRView(APIView):
    """
    Student step: the server verifies GPS + state, then returns a signed,
    short-lived token that the frontend renders as a QR code.
    """

    permission_classes = [IsStudent]

    def post(self, request):
        serializer = GenerateQRSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(serializer)

        data = serializer.validated_data
        profile = request.user.profile

        distance = haversine_m(
            data["latitude"], data["longitude"], settings.ALLOWED_LAT, settings.ALLOWED_LON
        )
        if distance > settings.ALLOWED_RADIUS:
            return Response(
                {
                    "error": (
                        f"You are outside the allowed area "
                        f"({distance:.0f} m away, limit {settings.ALLOWED_RADIUS:.0f} m)."
                    ),
                    "distance_m": round(distance),
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        today = timezone.localdate()
        if not profile.is_enrolled_on(today):
            return Response(
                {"error": "Your enrollment is not active today."},
                status=status.HTTP_403_FORBIDDEN,
            )

        record = Attendance.objects.filter(student_id=profile.student_id, date=today).first()
        error = check_transition(record, data["action"])
        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)

        token = signing.dumps(
            {"sid": profile.student_id, "act": data["action"]},
            salt=QR_SALT,
            compress=True,
        )
        return Response(
            {
                "token": token,
                "action": data["action"],
                "expires_in": settings.QR_TOKEN_MAX_AGE_SECONDS,
                "distance_m": round(distance),
            }
        )


class RecordAttendanceView(APIView):
    """Admin step: scan the QR and record the clock-in / clock-out."""

    permission_classes = [permissions.IsAdminUser]

    def post(self, request):
        serializer = ScanQRSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(serializer)

        try:
            payload = signing.loads(
                serializer.validated_data["token"],
                salt=QR_SALT,
                max_age=settings.QR_TOKEN_MAX_AGE_SECONDS,
            )
        except signing.SignatureExpired:
            return Response(
                {"error": "This QR code has expired. Ask the student to generate a new one."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except (signing.BadSignature, ValueError):
            return Response({"error": "Invalid QR code."}, status=status.HTTP_400_BAD_REQUEST)

        student_id = payload.get("sid") if isinstance(payload, dict) else None
        action = payload.get("act") if isinstance(payload, dict) else None
        if not student_id or action not in AttendanceAction.values:
            return Response({"error": "Invalid QR code."}, status=status.HTTP_400_BAD_REQUEST)

        profile = StudentProfile.objects.select_related("user").filter(student_id=student_id).first()
        if profile is None:
            return Response({"error": "Student not found."}, status=status.HTTP_400_BAD_REQUEST)

        today = timezone.localdate()
        now = timezone.now()
        if not profile.is_enrolled_on(today):
            return Response(
                {"error": "This student's enrollment is not active today."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        name = profile.user.get_full_name() or profile.user.username

        try:
            with transaction.atomic():
                record = (
                    Attendance.objects.select_for_update()
                    .filter(student_id=profile.student_id, date=today)
                    .first()
                )
                error = check_transition(record, action)
                if error:
                    return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)

                if action == AttendanceAction.CLOCK_IN:
                    record = Attendance.objects.create(
                        student_id=profile.student_id,
                        name=name,
                        email=profile.user.email,
                        course=profile.course,
                        date=today,
                        clock_in=now,
                    )
                else:
                    record.clock_out = now
                    record.save(update_fields=["clock_out"])
        except IntegrityError:
            # Two scans raced; the unique (student_id, date) constraint caught it.
            return Response(
                {"error": "Attendance for today was already recorded."},
                status=status.HTTP_409_CONFLICT,
            )

        return Response(
            {
                "message": f"{action} recorded for {name}.",
                "action": action,
                "record": AttendanceSerializer(record).data,
            }
        )


class AttendanceList(ListAPIView):
    """
    Admins see everyone, students see only their own rows.
    Optional query params: search, date_from, date_to (YYYY-MM-DD).
    """

    serializer_class = AttendanceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        queryset = Attendance.objects.all()

        if not user.is_staff:
            profile = getattr(user, "profile", None)
            if profile is None:
                return Attendance.objects.none()
            queryset = queryset.filter(student_id=profile.student_id)

        params = self.request.query_params

        search = params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(student_id__icontains=search)
                | Q(email__icontains=search)
                | Q(course__icontains=search)
            )

        date_from = parse_date_param(params.get("date_from"))
        if date_from:
            queryset = queryset.filter(date__gte=date_from)

        date_to = parse_date_param(params.get("date_to"))
        if date_to:
            queryset = queryset.filter(date__lte=date_to)

        return queryset


# --------------------------------------------------------------------------
# Profile
# --------------------------------------------------------------------------
class ProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        if user.is_staff:
            data = AdminProfileSerializer(user, context={"request": request}).data
        else:
            profile = getattr(user, "profile", None)
            if profile is None:
                return Response({"error": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)
            data = StudentFullProfileSerializer(profile).data
        return Response({"role": get_role(user), "data": data})


class UpdateProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def put(self, request):
        user = request.user

        if user.is_staff:
            serializer = AdminProfileSerializer(
                user, data=request.data, partial=True, context={"request": request}
            )
            if not serializer.is_valid():
                return error_response(serializer)
            serializer.save()
            return Response({"message": "Admin profile updated successfully.", "data": serializer.data})

        profile = getattr(user, "profile", None)
        if profile is None:
            return Response({"error": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = StudentProfileUpdateSerializer(
            profile, data=request.data, partial=True, context={"request": request}
        )
        if not serializer.is_valid():
            return error_response(serializer)
        serializer.save()
        return Response(
            {
                "message": "Student profile updated successfully.",
                "data": StudentFullProfileSerializer(profile).data,
            }
        )

    patch = put


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        if not serializer.is_valid():
            return error_response(serializer)

        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        return Response({"message": "Password changed successfully."})