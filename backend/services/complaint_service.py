import os
from models import Complaint, ComplaintUpdate, db, utcnow
from services.routing import (
    compute_sla_deadline,
    get_department,
    haversine_meters,
    nearest_ward,
    normalize_category,
    normalize_urgency,
    upgrade_urgency,
)
from services.storage_service import save_uploaded_file


def _next_ticket_code():
    latest = db.session.query(db.func.max(Complaint.id)).scalar() or 0
    return f"LKO-{1001 + latest}"


def ingest_complaint(data, photo_file=None):
    """Create or merge (<=50m) a civic complaint and return (payload, status_code)."""
    lat = float(data["lat"])
    lng = float(data["lng"])

    category = normalize_category(data.get("category"))
    urgency = normalize_urgency(data.get("urgency"))
    description = (data.get("description") or "").strip()
    title = (data.get("title") or "").strip()
    if not title:
        title = (
            (description[:72] + "...")
            if len(description) > 72
            else (description or f"{category.title()} issue reported")
        )

    ward = (data.get("ward") or "").strip() or nearest_ward(lat, lng)
    address = (data.get("address") or "").strip() or f"Near {ward}, Lucknow"
    reporter_id = (data.get("reporter_id") or "").strip() or None
    source = (data.get("source") or "citizen").strip()
    original_transcript = (data.get("original_transcript") or "").strip() or None

    ai_cat = data.get("ai_detected_category") or None
    try:
        ai_conf = float(data.get("ai_confidence")) if data.get("ai_confidence") else None
    except (TypeError, ValueError):
        ai_conf = None

    open_same_category = Complaint.query.filter(
        Complaint.category == category,
        Complaint.status.in_(["pending", "in_progress"]),
    ).all()

    nearest_existing = None
    nearest_dist = 999999.0
    for existing in open_same_category:
        dist = haversine_meters(lat, lng, existing.lat, existing.lng)
        if dist <= 50.0 and dist < nearest_dist:
            nearest_dist = dist
            nearest_existing = existing

    if nearest_existing:
        nearest_existing.upvotes += 1
        nearest_existing.duplicate_reports_count += 1
        new_urgency = upgrade_urgency(nearest_existing.urgency, urgency)
        if new_urgency != nearest_existing.urgency:
            nearest_existing.urgency = new_urgency
            nearest_existing.sla_deadline = min(
                nearest_existing.sla_deadline,
                compute_sla_deadline(utcnow(), new_urgency),
            )
        nearest_existing.updated_at = utcnow()

        actor_label = "camera-ai" if source == "camera" else source
        note = f"Merged duplicate {source} report ({int(round(nearest_dist))}m away). Priority & upvotes updated."
        db.session.add(
            ComplaintUpdate(
                complaint_id=nearest_existing.id,
                old_status=nearest_existing.status,
                new_status=nearest_existing.status,
                note=note,
                actor=actor_label,
                reporter_id=nearest_existing.reporter_id,
            )
        )
        db.session.commit()
        return (
            {
                "merged": True,
                "distance_meters": round(nearest_dist, 1),
                "message": f"Merged into existing ticket {nearest_existing.ticket_code} ({int(round(nearest_dist))}m away).",
                "complaint": nearest_existing.to_dict(include_updates=True),
            },
            200,
        )

    photo_filename = save_uploaded_file(photo_file, prefix="issue") if photo_file else None
    if not photo_filename and data.get("photo_path"):
        photo_filename = os.path.basename(str(data.get("photo_path")))

    now = utcnow()
    department = get_department(category)
    complaint = Complaint(
        ticket_code=_next_ticket_code(),
        title=title,
        description=description,
        original_transcript=original_transcript,
        category=category,
        department=department,
        urgency=urgency,
        status="pending",
        lat=lat,
        lng=lng,
        ward=ward,
        address=address,
        photo_path=photo_filename,
        ai_detected_category=ai_cat,
        ai_confidence=ai_conf,
        source=source,
        reporter_id=reporter_id,
        sla_deadline=compute_sla_deadline(now, urgency),
        created_at=now,
        updated_at=now,
    )
    db.session.add(complaint)
    db.session.flush()

    db.session.add(
        ComplaintUpdate(
            complaint_id=complaint.id,
            old_status=None,
            new_status="pending",
            note=f"Registered via {source} and auto-routed to {department} Department.",
            actor="auto-router",
            reporter_id=reporter_id,
        )
    )
    db.session.commit()

    return (
        {
            "merged": False,
            "message": f"Complaint {complaint.ticket_code} registered with {department} Department.",
            "complaint": complaint.to_dict(include_updates=True),
        },
        201,
    )
