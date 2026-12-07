import os
import ssl
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse
from dotenv import load_dotenv

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))


def _as_bool(value, default=False):
    if value is None:
        return default
    return str(value).strip().lower() in ("1", "true", "yes", "on")


def _can_import(mod_name):
    try:
        __import__(mod_name)
        return True
    except Exception:
        return False


def _resolve_db_uri():
    raw = os.getenv("DATABASE_URL", "").strip()
    if not raw:
        return f"sqlite:///{os.path.join(BASE_DIR, 'nagrik.db')}"

    if raw.startswith("postgres://"):
        raw = "postgresql://" + raw[len("postgres://") :]

    if raw.startswith("postgresql://"):
        if _can_import("psycopg"):
            return "postgresql+psycopg://" + raw[len("postgresql://") :]
        if _can_import("pg8000"):
            parsed = urlparse("postgresql+pg8000://" + raw[len("postgresql://") :])
            qs = [(k, v) for k, v in parse_qsl(parsed.query) if k.lower() != "sslmode"]
            return urlunparse(parsed._replace(query=urlencode(qs)))
        return raw

    if raw.startswith("sqlite:///") and not raw.startswith("sqlite:////"):
        rel = raw[len("sqlite:///") :]
        if not os.path.isabs(rel):
            return f"sqlite:///{os.path.join(BASE_DIR, rel)}"
    return raw


def _resolve_engine_options(db_uri):
    opts = {"pool_pre_ping": True}
    if db_uri.startswith("postgresql+pg8000://") and "localhost" not in db_uri and "127.0.0.1" not in db_uri:
        opts["connect_args"] = {"ssl_context": ssl.create_default_context()}
    elif db_uri.startswith("postgresql+psycopg://") and ":6543/" in db_uri:
        # Supabase Transaction Pooler (PgBouncer) requires disabling prepared statements
        opts["connect_args"] = {"prepare_threshold": None}
    return opts


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "nagrik-lko-dev-secret")
    SQLALCHEMY_DATABASE_URI = _resolve_db_uri()
    SQLALCHEMY_ENGINE_OPTIONS = _resolve_engine_options(SQLALCHEMY_DATABASE_URI)
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads")
    MAX_CONTENT_LENGTH = 10 * 1024 * 1024  # 10 MB max upload

    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
    ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "ward_admin")
    ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "lucknow@2026")

    # Optional Supabase Storage (leave blank to store images locally in /uploads)
    SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
    SUPABASE_KEY = os.getenv("SUPABASE_KEY", "").strip()
    SUPABASE_BUCKET = os.getenv("SUPABASE_BUCKET", "nagrik-uploads").strip() or "nagrik-uploads"

    ENABLE_YOLO = _as_bool(os.getenv("ENABLE_YOLO"), default=False)
    YOLO_MODEL_PATH = os.getenv("YOLO_MODEL_PATH", "yolov8n.pt")
    ENABLE_CAMERA_MODULE = _as_bool(os.getenv("ENABLE_CAMERA_MODULE"), default=False)
