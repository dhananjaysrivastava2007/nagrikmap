import os
import uuid
import requests
from flask import current_app
from werkzeug.utils import secure_filename

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}
MIME_BY_EXT = {
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
}


def save_uploaded_file(file_storage, prefix="issue"):
    """Save to Supabase Storage when configured, otherwise to local /uploads."""
    if not file_storage or not file_storage.filename:
        return None

    ext = (
        file_storage.filename.rsplit(".", 1)[-1].lower()
        if "." in file_storage.filename
        else "jpg"
    )
    if ext not in ALLOWED_EXTENSIONS:
        ext = "jpg"

    filename = secure_filename(f"{prefix}_{uuid.uuid4().hex[:10]}.{ext}")
    supabase_url = current_app.config.get("SUPABASE_URL", "").rstrip("/")
    supabase_key = current_app.config.get("SUPABASE_KEY", "")
    bucket = current_app.config.get("SUPABASE_BUCKET", "nagrik-uploads")

    if supabase_url and supabase_key:
        raw_bytes = file_storage.read()
        file_storage.seek(0)
        try:
            resp = requests.post(
                f"{supabase_url}/storage/v1/object/{bucket}/{filename}",
                headers={
                    "Authorization": f"Bearer {supabase_key}",
                    "apikey": supabase_key,
                    "Content-Type": MIME_BY_EXT.get(ext, "image/jpeg"),
                    "x-upsert": "true",
                },
                data=raw_bytes,
                timeout=15,
            )
            if resp.ok:
                return f"{supabase_url}/storage/v1/object/public/{bucket}/{filename}"
        except Exception:
            pass

    upload_dir = current_app.config["UPLOAD_FOLDER"]
    os.makedirs(upload_dir, exist_ok=True)
    file_storage.save(os.path.join(upload_dir, filename))
    return filename
