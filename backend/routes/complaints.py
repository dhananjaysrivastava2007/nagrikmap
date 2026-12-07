import math
from flask import Blueprint, jsonify, request

from models import Complaint, ComplaintUpdate, db, utcnow
from services.complaint_service import ingest_complaint
from services.routing import normalize_category

complaints_bp = Blueprint("complaints", __name__, url_prefix="/api")


@complaints_bp.route("/complaints", methods=["GET"])
def list_complaints():
    query = Complaint.query

    category = request.args.get("category")
    status = request.args.get("status")
    department = request.args.get("department")
    ward = request.args.get("ward")
    reporter_id = request.args.get("reporter_id")
    search = (request.args.get("q") or "").strip().lower()
    escalated_only = request.args.get("escalated") == "true"

    if category and category != "all":
        query = query.filter(Complaint.category == normalize_category(category))
    if status and status != "all":
        query = query.filter(Complaint.status == status)
    if department and department != "all":
        query = query.filter(Complaint.department == department)
    if ward and ward != "all":
        query = query.filter(Complaint.ward == ward)
    if reporter_id:
        query = query.filter(Complaint.reporter_id == reporter_id)

    items = query.order_by(Complaint.created_at.desc()).all()

    if escalated_only:
        items = [c for c in items if c.is_escalated]
    if search:
        items = [
            c
            for c in items
            if search in (c.title or "").lower()
            or search in (c.description or "").lower()
            or search in (c.ticket_code or "").lower()
            or search in (c.ward or "").lower()
            or search in (c.address or "").lower()
        ]

    return jsonify({"complaints": [c.to_dict() for c in items], "count": len(items)})


@complaints_bp.route("/complaints/<int:complaint_id>", methods=["GET"])
def get_complaint(complaint_id):
    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return jsonify({"error": "Complaint not found"}), 404
    return jsonify({"complaint": complaint.to_dict(include_updates=True)})


@complaints_bp.route("/complaints", methods=["POST"])
def create_complaint():
    data = request.form if request.form else (request.get_json(silent=True) or {})

    try:
        lat = float(data.get("lat"))
        lng = float(data.get("lng"))
    except (TypeError, ValueError):
        return jsonify({"error": "Valid latitude and longitude are required"}), 400

    if not (math.isfinite(lat) and math.isfinite(lng) and -90 <= lat <= 90 and -180 <= lng <= 180):
        return jsonify({"error": "Coordinates out of valid range"}), 400

    payload, status_code = ingest_complaint(data, photo_file=request.files.get("photo"))
    return jsonify(payload), status_code


@complaints_bp.route("/complaints/<int:complaint_id>/upvote", methods=["POST"])
def upvote_complaint(complaint_id):
    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return jsonify({"error": "Complaint not found"}), 404
    complaint.upvotes += 1
    complaint.updated_at = utcnow()
    db.session.commit()
    return jsonify({"complaint": complaint.to_dict()})


@complaints_bp.route("/notifications", methods=["GET"])
def get_notifications():
    reporter_id = (request.args.get("reporter_id") or "").strip()
    tickets_param = (request.args.get("tickets") or "").strip()
    ticket_list = [t.strip() for t in tickets_param.split(",") if t.strip()]

    if not reporter_id and not ticket_list:
        return jsonify({"notifications": []})

    matching_complaints = Complaint.query
    if reporter_id and ticket_list:
        matching_complaints = matching_complaints.filter(
            db.or_(
                Complaint.reporter_id == reporter_id,
                Complaint.ticket_code.in_(ticket_list),
            )
        )
    elif reporter_id:
        matching_complaints = matching_complaints.filter(Complaint.reporter_id == reporter_id)
    else:
        matching_complaints = matching_complaints.filter(Complaint.ticket_code.in_(ticket_list))

    complaints = matching_complaints.all()
    if not complaints:
        return jsonify({"notifications": []})

    c_map = {c.id: c for c in complaints}
    updates = (
        ComplaintUpdate.query.filter(ComplaintUpdate.complaint_id.in_(list(c_map.keys())))
        .order_by(ComplaintUpdate.created_at.desc())
        .limit(40)
        .all()
    )

    notifications = []
    for u in updates:
        c = c_map.get(u.complaint_id)
        notifications.append(
            {
                "id": u.id,
                "complaint_id": u.complaint_id,
                "ticket_code": c.ticket_code if c else "",
                "title": c.title if c else "",
                "ward": c.ward if c else "",
                "old_status": u.old_status,
                "new_status": u.new_status,
                "note": u.note,
                "actor": u.actor,
                "created_at": u.created_at.isoformat() + "Z",
            }
        )

    return jsonify({"notifications": notifications})


@complaints_bp.route("/transparency", methods=["GET"])
def transparency_board():
    complaints = Complaint.query.all()
    wards = {}
    departments = {}

    for c in complaints:
        w = wards.setdefault(
            c.ward,
            {
                "ward": c.ward,
                "total": 0,
                "solved": 0,
                "in_progress": 0,
                "pending": 0,
                "escalated": 0,
                "resolution_hours": [],
            },
        )
        w["total"] += 1
        if c.status == "solved":
            w["solved"] += 1
            if c.resolved_at and c.created_at:
                hours = max(0.5, (c.resolved_at - c.created_at).total_seconds() / 3600.0)
                w["resolution_hours"].append(hours)
        elif c.status == "in_progress":
            w["in_progress"] += 1
        else:
            w["pending"] += 1
        if c.is_escalated:
            w["escalated"] += 1

        d = departments.setdefault(
            c.department,
            {"department": c.department, "total": 0, "solved": 0, "escalated": 0},
        )
        d["total"] += 1
        if c.status == "solved":
            d["solved"] += 1
        if c.is_escalated:
            d["escalated"] += 1

    ward_rows = []
    for w in wards.values():
        solved_pct = round((w["solved"] / w["total"]) * 100, 1) if w["total"] else 0.0
        avg_hours = (
            round(sum(w["resolution_hours"]) / len(w["resolution_hours"]), 1)
            if w["resolution_hours"]
            else None
        )
        ward_rows.append(
            {
                "ward": w["ward"],
                "total": w["total"],
                "solved": w["solved"],
                "in_progress": w["in_progress"],
                "pending": w["pending"],
                "escalated": w["escalated"],
                "solved_pct": solved_pct,
                "avg_resolution_hours": avg_hours,
            }
        )

    ward_rows.sort(
        key=lambda r: (
            -r["solved_pct"],
            r["avg_resolution_hours"] if r["avg_resolution_hours"] is not None else 9999,
            -r["total"],
        )
    )

    total_all = len(complaints)
    solved_all = sum(1 for c in complaints if c.status == "solved")
    escalated_all = sum(1 for c in complaints if c.is_escalated)
    all_res_hours = [
        max(0.5, (c.resolved_at - c.created_at).total_seconds() / 3600.0)
        for c in complaints
        if c.status == "solved" and c.resolved_at and c.created_at
    ]

    return jsonify(
        {
            "summary": {
                "total": total_all,
                "solved": solved_all,
                "active": total_all - solved_all,
                "escalated": escalated_all,
                "solved_pct": round((solved_all / total_all) * 100, 1) if total_all else 0.0,
                "avg_resolution_hours": (
                    round(sum(all_res_hours) / len(all_res_hours), 1) if all_res_hours else 0.0
                ),
            },
            "wards": ward_rows,
            "departments": sorted(departments.values(), key=lambda d: -d["total"]),
        }
    )
