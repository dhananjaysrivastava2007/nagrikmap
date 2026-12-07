import os
import tempfile
from flask import Blueprint, current_app, jsonify, request

from models import Complaint, ComplaintUpdate, db, utcnow
from services.auth import issue_admin_token, require_admin
from services.complaint_service import ingest_complaint
from services.storage_service import save_uploaded_file
from services.vision_service import detect_issue_from_image

CAMERA_PRESETS = {
    "CAM-HZ-14": {
        "ward": "Hazratganj",
        "address": "Smart City Pole #14, Shah Najaf Road, Hazratganj",
        "lat": 26.8512,
        "lng": 80.9448,
        "sample_file": "seed_1_pothole.jpg",
    },
    "CAM-GN-03": {
        "ward": "Gomti Nagar",
        "address": "ITMS Camera #03, Patrakarpuram Crossing, Gomti Nagar",
        "lat": 26.8548,
        "lng": 80.9985,
        "sample_file": "seed_4_waterlogging.jpg",
    },
    "CAM-CN-07": {
        "ward": "Chinhat",
        "address": "Smart Pole #07, Faizabad Road Service Lane, Chinhat",
        "lat": 26.8762,
        "lng": 81.0310,
        "sample_file": "seed_2_garbage.jpg",
    },
}

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


@admin_bp.route("/login", methods=["POST"])
def admin_login():
    body = request.get_json(silent=True) or {}
    username = (body.get("username") or "").strip()
    password = (body.get("password") or "").strip()

    if (
        username != current_app.config["ADMIN_USERNAME"]
        or password != current_app.config["ADMIN_PASSWORD"]
    ):
        return jsonify({"error": "Invalid municipal credentials"}), 401

    token = issue_admin_token(username)
    return jsonify({"token": token, "username": username})


@admin_bp.route("/me", methods=["GET"])
@require_admin
def admin_me():
    return jsonify({"username": request.admin_user, "role": "admin"})


@admin_bp.route("/stats", methods=["GET"])
@require_admin
def admin_stats():
    complaints = Complaint.query.all()
    total = len(complaints)
    pending = sum(1 for c in complaints if c.status == "pending")
    in_progress = sum(1 for c in complaints if c.status == "in_progress")
    solved = sum(1 for c in complaints if c.status == "solved")
    escalated = sum(1 for c in complaints if c.is_escalated)

    # Heatmap intensities weigh open + escalated + upvoted spots higher
    heat_points = []
    for c in complaints:
        if c.status == "solved":
            weight = 0.25
        elif c.is_escalated:
            weight = 1.0
        else:
            weight = min(0.95, 0.45 + 0.1 * max(0, c.upvotes - 1))
        heat_points.append([c.lat, c.lng, round(weight, 2)])

    ward_counts = {}
    for c in complaints:
        entry = ward_counts.setdefault(c.ward, {"ward": c.ward, "open": 0, "solved": 0, "escalated": 0})
        if c.status == "solved":
            entry["solved"] += 1
        else:
            entry["open"] += 1
        if c.is_escalated:
            entry["escalated"] += 1

    return jsonify(
        {
            "totals": {
                "total": total,
                "pending": pending,
                "in_progress": in_progress,
                "solved": solved,
                "escalated": escalated,
            },
            "heat_points": heat_points,
            "wards": sorted(ward_counts.values(), key=lambda x: -(x["open"] + x["escalated"])),
        }
    )


@admin_bp.route("/complaints/<int:complaint_id>", methods=["PATCH"])
@require_admin
def update_complaint_status(complaint_id):
    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return jsonify({"error": "Complaint not found"}), 404

    data = request.form if request.form else (request.get_json(silent=True) or {})
    new_status = (data.get("status") or complaint.status).strip()
    if new_status not in ("pending", "in_progress", "solved"):
        return jsonify({"error": "Invalid status"}), 400

    note = (data.get("resolution_note") or data.get("note") or "").strip()
    old_status = complaint.status
    now = utcnow()

    res_photo = request.files.get("resolution_photo")
    if res_photo and res_photo.filename:
        complaint.resolution_photo_path = save_uploaded_file(
            res_photo, prefix=f"resolved_{complaint.ticket_code}"
        )

    complaint.status = new_status
    if note:
        complaint.resolution_note = note
    if new_status == "solved" and not complaint.resolved_at:
        complaint.resolved_at = now
    elif new_status != "solved":
        complaint.resolved_at = None
    complaint.updated_at = now

    update_note = note or f"Status updated from {old_status.replace('_', ' ')} to {new_status.replace('_', ' ')}."
    db.session.add(
        ComplaintUpdate(
            complaint_id=complaint.id,
            old_status=old_status,
            new_status=new_status,
            note=update_note,
            actor=request.admin_user,
            reporter_id=complaint.reporter_id,
        )
    )
    db.session.commit()

    return jsonify({"complaint": complaint.to_dict(include_updates=True)})


@admin_bp.route("/camera-scan", methods=["POST"])
@require_admin
def run_camera_scan():
    data = request.form if request.form else (request.get_json(silent=True) or {})
    cam_id = (data.get("camera_id") or "CAM-HZ-14").strip()
    preset = CAMERA_PRESETS.get(cam_id, CAMERA_PRESETS["CAM-HZ-14"])

    frame_file = request.files.get("frame")
    tmp_path = None
    photo_path_hint = None

    try:
        if frame_file and frame_file.filename:
            suffix = os.path.splitext(frame_file.filename)[1] or ".jpg"
            fd, tmp_path = tempfile.mkstemp(prefix="cam_scan_", suffix=suffix)
            os.close(fd)
            frame_file.save(tmp_path)
            frame_file.seek(0)
            detection = detect_issue_from_image(tmp_path)
        else:
            sample_path = os.path.join(current_app.config["UPLOAD_FOLDER"], preset["sample_file"])
            if not os.path.exists(sample_path):
                return jsonify({"error": f"Sample frame {preset['sample_file']} not found"}), 404
            photo_path_hint = preset["sample_file"]
            detection = detect_issue_from_image(sample_path)

        cat = detection["suggested_category"]
        conf = detection["confidence"]
        payload_data = {
            "title": f"[{cam_id}] {detection['label']} detected",
            "description": (
                f"Automated municipal camera scan ({detection['detector_mode']}, "
                f"{int(conf * 100)}% confidence) at {preset['address']}."
            ),
            "category": cat,
            "urgency": "high" if conf >= 0.8 else "medium",
            "lat": preset["lat"],
            "lng": preset["lng"],
            "ward": preset["ward"],
            "address": preset["address"],
            "source": "camera",
            "ai_detected_category": cat,
            "ai_confidence": conf,
            "photo_path": photo_path_hint,
        }
        result, status_code = ingest_complaint(payload_data, photo_file=frame_file)
        result["detection"] = detection
        result["camera_id"] = cam_id
        return jsonify(result), status_code
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass
