"""
Security, Password Hashing (bcrypt), JWT Auth, RBAC, and SMTP OTP Helpers (SDD 3.7.2 & 4.9.4)
"""

from __future__ import annotations
import os
import re
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from functools import wraps
import bcrypt
import jwt
from flask import g, jsonify, request

_FALLBACK_SECRET = secrets.token_hex(32)


def get_secret_key() -> str:
    return os.getenv("SECRET_KEY") or _FALLBACK_SECRET


def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


def validate_password_strength(pw: str) -> str | None:
    if len(pw) < 8:
        return "Password must be at least 8 characters."
    if not re.search(r"[A-Z]", pw):
        return "Password must include at least one uppercase letter."
    if not re.search(r"[a-z]", pw):
        return "Password must include at least one lowercase letter."
    if not re.search(r"\d", pw):
        return "Password must include at least one number."
    if not re.search(r"[^A-Za-z0-9]", pw):
        return "Password must include at least one special character."
    return None


def issue_token(user_id: int, role: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(hours=12),
    }
    return jwt.encode(payload, get_secret_key(), algorithm="HS256")


def decode_token(token: str) -> dict | None:
    try:
        return jwt.decode(token, get_secret_key(), algorithms=["HS256"])
    except jwt.PyJWTError:
        return None


def require_auth(allowed_roles: list[str] | None = None):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            auth_header = request.headers.get("Authorization", "")
            if not auth_header.startswith("Bearer "):
                return jsonify({"error": "Authentication required"}), 401
            token = auth_header[7:].strip()
            claims = decode_token(token)
            if not claims:
                return jsonify({"error": "Invalid or expired session token"}), 401
            if allowed_roles and claims.get("role") not in allowed_roles:
                return jsonify({"error": "Forbidden: insufficient role privileges"}), 403
            g.current_user = claims
            return fn(*args, **kwargs)
        return wrapper
    return decorator


def send_email_otp(recipient: str, otp_code: str, purpose: str = "REGISTRATION") -> bool:
    smtp_user = os.getenv("SMTP_USER", "")
    smtp_pass = os.getenv("SMTP_PASSWORD", "")
    if not smtp_user or not smtp_pass:
        # Local development fallback when SMTP credentials are not yet configured
        return False

    msg = EmailMessage()
    msg["Subject"] = f"AI GPA Predictor - Your Verification Code ({purpose})"
    msg["From"] = os.getenv("SMTP_FROM", smtp_user)
    msg["To"] = recipient
    msg.set_content(
        f"Your one-time verification code is: {otp_code}\n\n"
        f"This code expires in 5 minutes (SDD Security Policy)."
    )
    host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    port = int(os.getenv("SMTP_PORT", "587"))
    with smtplib.SMTP(host, port, timeout=10) as server:
        server.starttls()
        server.login(smtp_user, smtp_pass)
        server.send_message(msg)
    return True
