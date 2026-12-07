from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _format_media_url(path_or_url):
    if not path_or_url:
        return None
    if str(path_or_url).startswith(("http://", "https://")):
        return path_or_url
    return f"/uploads/{path_or_url}"


class Complaint(db.Model):
    __tablename__ = "complaints"

    id = db.Column(db.Integer, primary_key=True)
    ticket_code = db.Column(db.String(24), unique=True, nullable=False, index=True)
    title = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text, nullable=False, default="")
    original_transcript = db.Column(db.Text, nullable=True)

    category = db.Column(db.String(32), nullable=False, index=True)
    department = db.Column(db.String(32), nullable=False, index=True)
    urgency = db.Column(db.String(16), nullable=False, default="medium")
    status = db.Column(db.String(20), nullable=False, default="pending", index=True)

    lat = db.Column(db.Float, nullable=False)
    lng = db.Column(db.Float, nullable=False)
    ward = db.Column(db.String(80), nullable=False, default="Hazratganj", index=True)
    address = db.Column(db.String(200), nullable=False, default="")

    photo_path = db.Column(db.String(255), nullable=True)
    resolution_photo_path = db.Column(db.String(255), nullable=True)
    resolution_note = db.Column(db.Text, nullable=True)

    upvotes = db.Column(db.Integer, nullable=False, default=1)
    duplicate_reports_count = db.Column(db.Integer, nullable=False, default=0)

    ai_detected_category = db.Column(db.String(32), nullable=True)
    ai_confidence = db.Column(db.Float, nullable=True)
    source = db.Column(db.String(24), nullable=False, default="citizen")
    reporter_id = db.Column(db.String(64), nullable=True, index=True)

    sla_deadline = db.Column(db.DateTime, nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)
    resolved_at = db.Column(db.DateTime, nullable=True)

    updates = db.relationship(
        "ComplaintUpdate",
        backref="complaint",
        lazy="dynamic",
        cascade="all, delete-orphan",
        order_by="ComplaintUpdate.created_at.desc()",
    )

    @property
    def is_escalated(self):
        if self.status == "solved":
            return False
        return utcnow() > self.sla_deadline

    def to_dict(self, include_updates=False):
        now = utcnow()
        remaining_seconds = int((self.sla_deadline - now).total_seconds())
        data = {
            "id": self.id,
            "ticket_code": self.ticket_code,
            "title": self.title,
            "description": self.description,
            "original_transcript": self.original_transcript,
            "category": self.category,
            "department": self.department,
            "urgency": self.urgency,
            "status": self.status,
            "lat": self.lat,
            "lng": self.lng,
            "ward": self.ward,
            "address": self.address,
            "photo_url": _format_media_url(self.photo_path),
            "resolution_photo_url": _format_media_url(self.resolution_photo_path),
            "resolution_note": self.resolution_note,
            "upvotes": self.upvotes,
            "duplicate_reports_count": self.duplicate_reports_count,
            "ai_detected_category": self.ai_detected_category,
            "ai_confidence": self.ai_confidence,
            "source": self.source,
            "reporter_id": self.reporter_id,
            "sla_deadline": self.sla_deadline.isoformat() + "Z",
            "is_escalated": self.is_escalated,
            "sla_remaining_seconds": remaining_seconds,
            "created_at": self.created_at.isoformat() + "Z",
            "updated_at": self.updated_at.isoformat() + "Z",
            "resolved_at": self.resolved_at.isoformat() + "Z" if self.resolved_at else None,
        }
        if include_updates:
            data["updates"] = [u.to_dict() for u in self.updates.all()]
        return data


class ComplaintUpdate(db.Model):
    __tablename__ = "complaint_updates"

    id = db.Column(db.Integer, primary_key=True)
    complaint_id = db.Column(
        db.Integer, db.ForeignKey("complaints.id"), nullable=False, index=True
    )
    old_status = db.Column(db.String(20), nullable=True)
    new_status = db.Column(db.String(20), nullable=False)
    note = db.Column(db.Text, nullable=True)
    actor = db.Column(db.String(64), nullable=False, default="system")
    reporter_id = db.Column(db.String(64), nullable=True, index=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "complaint_id": self.complaint_id,
            "old_status": self.old_status,
            "new_status": self.new_status,
            "note": self.note,
            "actor": self.actor,
            "created_at": self.created_at.isoformat() + "Z",
        }
