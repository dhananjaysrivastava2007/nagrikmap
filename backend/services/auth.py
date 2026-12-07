from functools import wraps
from flask import current_app, jsonify, request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer


def _serializer():
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt="nagrik-admin")


def issue_admin_token(username):
    return _serializer().dumps({"u": username, "role": "admin"})


def verify_admin_token(token, max_age=60 * 60 * 12):
    if not token:
        return None
    try:
        data = _serializer().loads(token, max_age=max_age)
        return data
    except (BadSignature, SignatureExpired):
        return None


def require_admin(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        token = ""
        if auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
        payload = verify_admin_token(token)
        if not payload:
            return jsonify({"error": "Admin authentication required"}), 401
        request.admin_user = payload.get("u", "admin")
        return fn(*args, **kwargs)

    return wrapper
