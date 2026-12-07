import re

from django.contrib.auth import authenticate, get_user_model
from django.db import transaction
from rest_framework import serializers

from .models import Attendance, AttendanceAction, StudentProfile

User = get_user_model()


# --------------------------------------------------------------------------
# Shared helpers
# --------------------------------------------------------------------------
PASSWORD_RULES = (
    (r"[A-Z]", "at least one uppercase letter"),
    (r"[a-z]", "at least one lowercase letter"),
    (r"\d", "at least one number"),
    (r"[@$!%*?&]", "at least one special character (@, $, !, %, *, ?, &)"),
)


def validate_strong_password(value):
    errors = []
    if len(value) < 8:
        errors.append("Password must be at least 8 characters long.")
    for pattern, description in PASSWORD_RULES:
        if not re.search(pattern, value):
            errors.append(f"Password must contain {description}.")
    if errors:
        raise serializers.ValidationError(errors)
    return value


class NullableDateField(serializers.DateField):
    """Accepts '' or null as 'no date' (JSON forms often send empty strings)."""

    def to_internal_value(self, value):
        if value in ("", None):
            return None
        return super().to_internal_value(value)


class UniqueUserFieldsMixin:
    """Case-insensitive username/email uniqueness, ignoring the request user."""

    def _current_user(self):
        return self.context["request"].user

    def validate_username(self, value):
        value = value.strip()
        qs = User.objects.filter(username__iexact=value).exclude(pk=self._current_user().pk)
        if qs.exists():
            raise serializers.ValidationError("Username already exists.")
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        qs = User.objects.filter(email__iexact=value).exclude(pk=self._current_user().pk)
        if qs.exists():
            raise serializers.ValidationError("Email already exists.")
        return value


# --------------------------------------------------------------------------
# Authentication
# --------------------------------------------------------------------------
class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "username", "email")


class CredentialsSerializer(serializers.Serializer):
    """Step 1 of login: verifies email + password. Error text is deliberately generic."""

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        email = attrs["email"].strip()
        candidate = User.objects.filter(email__iexact=email).order_by("id").first()
        user = None
        if candidate is not None:
            user = authenticate(
                request=self.context.get("request"),
                username=candidate.username,
                password=attrs["password"],
            )
        if user is None or not user.is_active:
            raise serializers.ValidationError("Invalid email or password.")
        attrs["user"] = user
        return attrs


class VerifyOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp = serializers.RegexField(r"^\d{6}$", error_messages={"invalid": "Enter the 6-digit OTP."})


# --------------------------------------------------------------------------
# Student management (admin)
# --------------------------------------------------------------------------
class StudentSerializer(serializers.ModelSerializer):
    """Reads/writes a User together with its StudentProfile as one flat object."""

    email = serializers.EmailField(max_length=254)
    student_id = serializers.CharField(source="profile.student_id", max_length=20)
    phone_no = serializers.CharField(source="profile.phone_no", max_length=20)
    course = serializers.CharField(
        source="profile.course", max_length=50, required=False, allow_blank=True, allow_null=True
    )
    joining_date = NullableDateField(source="profile.joining_date", required=False, allow_null=True)
    ending_date = NullableDateField(source="profile.ending_date", required=False, allow_null=True)
    password = serializers.CharField(
        write_only=True, required=False, allow_blank=True, trim_whitespace=False
    )
    confirm_password = serializers.CharField(
        write_only=True, required=False, allow_blank=True, trim_whitespace=False
    )

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "password",
            "confirm_password",
            "student_id",
            "phone_no",
            "course",
            "joining_date",
            "ending_date",
        )

    # ---- field validation --------------------------------------------------
    def validate_email(self, value):
        value = value.strip().lower()
        qs = User.objects.filter(email__iexact=value)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Email already exists.")
        return value

    def validate_student_id(self, value):
        value = value.strip()
        qs = StudentProfile.objects.filter(student_id=value)
        if self.instance is not None:
            qs = qs.exclude(user_id=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Student ID already exists.")
        return value

    def validate_phone_no(self, value):
        value = value.strip()
        qs = StudentProfile.objects.filter(phone_no=value)
        if self.instance is not None:
            qs = qs.exclude(user_id=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Phone number already exists.")
        return value

    def _profile_date(self, profile_data, key):
        if key in profile_data:
            return profile_data[key]
        existing = getattr(self.instance, "profile", None) if self.instance else None
        return getattr(existing, key, None)

    # ---- object validation -------------------------------------------------
    def validate(self, attrs):
        password = attrs.get("password") or ""
        confirm = attrs.pop("confirm_password", "") or ""

        if self.instance is None and not password:
            raise serializers.ValidationError({"password": "Password is required."})

        if password:
            if password != confirm:
                raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
            try:
                validate_strong_password(password)
            except serializers.ValidationError as exc:
                raise serializers.ValidationError({"password": exc.detail})
        else:
            attrs.pop("password", None)

        profile_data = attrs.get("profile", {})
        joining = self._profile_date(profile_data, "joining_date")
        ending = self._profile_date(profile_data, "ending_date")
        if joining and ending and ending < joining:
            raise serializers.ValidationError(
                {"ending_date": "Ending date cannot be before the joining date."}
            )
        return attrs

    # ---- persistence -------------------------------------------------------
    @transaction.atomic
    def create(self, validated_data):
        profile_data = validated_data.pop("profile", {})
        password = validated_data.pop("password")
        user = User.objects.create_user(password=password, **validated_data)
        StudentProfile.objects.create(user=user, **profile_data)
        return user

    @transaction.atomic
    def update(self, instance, validated_data):
        profile_data = validated_data.pop("profile", {})
        password = validated_data.pop("password", None)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()

        profile = instance.profile
        for attr, value in profile_data.items():
            setattr(profile, attr, value)
        profile.save()
        return instance


# --------------------------------------------------------------------------
# Profiles
# --------------------------------------------------------------------------
class StudentProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = StudentProfile
        fields = ("id", "username", "email", "student_id", "phone_no", "course")


class StudentFullProfileSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="user.username", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = StudentProfile
        fields = (
            "id",
            "name",
            "username",
            "email",
            "student_id",
            "phone_no",
            "course",
            "joining_date",
            "ending_date",
        )


class AdminProfileSerializer(UniqueUserFieldsMixin, serializers.ModelSerializer):
    email = serializers.EmailField(required=False)

    class Meta:
        model = User
        fields = ("username", "email", "first_name", "last_name")


class StudentProfileUpdateSerializer(UniqueUserFieldsMixin, serializers.Serializer):
    username = serializers.CharField(max_length=150, required=False)
    email = serializers.EmailField(required=False)
    phone_no = serializers.CharField(max_length=20, required=False)

    def validate_phone_no(self, value):
        value = value.strip()
        qs = StudentProfile.objects.filter(phone_no=value).exclude(user=self._current_user())
        if qs.exists():
            raise serializers.ValidationError("Phone number already exists.")
        return value

    @transaction.atomic
    def update(self, profile, validated_data):
        user = profile.user
        for field in ("username", "email"):
            if field in validated_data:
                setattr(user, field, validated_data[field])
        user.save()
        if "phone_no" in validated_data:
            profile.phone_no = validated_data["phone_no"]
            profile.save(update_fields=["phone_no"])
        return profile


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_old_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Old password is incorrect.")
        return value

    def validate_new_password(self, value):
        return validate_strong_password(value)

    def validate(self, attrs):
        if attrs["old_password"] == attrs["new_password"]:
            raise serializers.ValidationError(
                {"new_password": "New password must be different from the old password."}
            )
        return attrs


# --------------------------------------------------------------------------
# Attendance
# --------------------------------------------------------------------------
class GenerateQRSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=AttendanceAction.values)
    latitude = serializers.FloatField(min_value=-90, max_value=90)
    longitude = serializers.FloatField(min_value=-180, max_value=180)


class ScanQRSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=4096)


class AttendanceSerializer(serializers.ModelSerializer):
    status = serializers.ReadOnlyField()

    class Meta:
        model = Attendance
        fields = (
            "id",
            "name",
            "email",
            "student_id",
            "course",
            "clock_in",
            "clock_out",
            "date",
            "status",
        )
        read_only_fields = fields