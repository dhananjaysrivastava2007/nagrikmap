import os
import tempfile
from flask import Blueprint, jsonify, request
from werkzeug.utils import secure_filename
from services.gemini_service import classify_complaint_text
from services.vision_service import detect_issue_from_image

ai_bp = Blueprint("ai", __name__, url_prefix="/api")


@ai_bp.route("/voice/classify", methods=["POST"])
def voice_classify():
    body = request.get_json(silent=True) or {}
    transcript = (body.get("transcript") or body.get("text") or "").strip()
    if not transcript:
        return jsonify({"error": "Transcript text is required"}), 400
    result = classify_complaint_text(transcript)
    return jsonify(result)


@ai_bp.route("/vision/detect", methods=["POST"])
def vision_detect():
    image_file = request.files.get("photo") or request.files.get("image")
    if not image_file or not image_file.filename:
        return jsonify({"error": "Photo upload is required"}), 400

    safe_name = secure_filename(os.path.basename(image_file.filename)) or "upload.jpg"
    stem, suffix = os.path.splitext(safe_name)
    suffix = suffix or ".jpg"
    fd, tmp_path = tempfile.mkstemp(prefix="nagrik_detect_", suffix=suffix)
    os.close(fd)
    try:
        # Preserve sanitized filename hint alongside temp image for heuristic fallback
        hint_path = os.path.join(
            os.path.dirname(tmp_path),
            f"{stem}_{os.path.basename(tmp_path)}",
        )
        image_file.save(hint_path)
        result = detect_issue_from_image(hint_path)
        return jsonify(result)
    finally:
        for p in (tmp_path, locals().get("hint_path")):
            if p and os.path.exists(p):
                try:
                    os.remove(p)
                except OSError:
                    pass
