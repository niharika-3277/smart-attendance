# Smart Attendance

QR and GPS based attendance system for interns. Students generate a signed QR code after a server-side location check, and the admin scans it to record clock-in and clock-out.

## Features

- Email OTP two-factor login (password, then 6-digit code)
- Role-based access: admin and student
- Admin student management (add, edit, delete, search)
- GPS-fenced, signed and short-lived QR codes for clock-in and clock-out
- One attendance record per student per day
- Attendance records with server-side search and date filters
- Profile editing and password change

## Tech stack

- Frontend: React, React Router, Axios, html5-qrcode, qrcode.react
- Backend: Django, Django REST Framework, SimpleJWT
- Database: SQLite (development)

## How it works

1. The student logs in with email, password and an emailed OTP.
2. The student taps Clock in. The browser sends the GPS position and the server checks it against the allowed location.
3. If the check passes, the server returns a signed, short-lived token that is shown as a QR code.
4. The admin scans the QR. The server verifies the signature and expiry, then records the clock-in or clock-out.

## Setup

### Backend

    cd backend
    pip install -r requirement.txt
    copy .env.example .env
    python manage.py migrate
    python manage.py createsuperuser
    python manage.py runserver

Fill in `DJANGO_SECRET_KEY` and the geofence values (`ALLOWED_LAT`, `ALLOWED_LON`, `ALLOWED_RADIUS`) in `backend/.env`. If the email settings are left blank, OTP emails are printed in the server terminal.

### Frontend

    cd frontend
    npm install
    npm start

Create `frontend/.env` with `REACT_APP_API_BASE=http://127.0.0.1:8000`.

## Limitations

- GPS can be spoofed with mock-location apps.
- Camera and GPS need HTTPS (or localhost) on phones.
- SQLite is for development only.

## Future work

- CSV export, absent list and dashboard charts
- Late arrival rules and hours worked
- Automated tests