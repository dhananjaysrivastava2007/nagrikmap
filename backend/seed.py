import os
import random
from datetime import timedelta
from PIL import Image, ImageDraw

from app import create_app
from models import Complaint, ComplaintUpdate, db, utcnow
from services.routing import compute_sla_deadline, get_department

# 30 realistic Lucknow ward complaints for demo & heatmap density
SEED_COMPLAINTS = [
    ("Deep pothole near Sahara Ganj Mall gate", "Two-wheelers skidding daily near the main crossing.", "pothole", "high", "pending", 26.8512, 80.9448, "Hazratganj", "Shah Najaf Road, Hazratganj", 4, 30, None, None),
    ("Overflowing garbage vat behind Novelty Cinema", "Waste not lifted for 3 days, stray cattle blocking lane.", "garbage", "high", "in_progress", 26.8491, 80.9412, "Hazratganj", "Lalbagh Road, Hazratganj", 3, 18, None, None),
    ("Broken streetlight near Sikandar Bagh chauraha", "Entire stretch turns dark after 7 PM.", "streetlight", "medium", "solved", 26.8538, 80.9541, "Hazratganj", "Ashok Marg, Hazratganj", 1, 52, 16, "Replaced 90W LED fixture and checked pole timer."),
    ("Waterlogging outside Patrakarpuram crossing", "Knee-deep rainwater stagnant near vegetable market.", "waterlogging", "high", "pending", 26.8548, 80.9985, "Gomti Nagar", "Patrakarpuram Road, Gomti Nagar", 6, 28, None, None),
    ("Open storm drain near Vibhuti Khand", "Slab missing on footpath drain, risky for pedestrians.", "drain", "high", "in_progress", 26.8621, 81.0085, "Gomti Nagar", "Vibhuti Khand, Gomti Nagar", 2, 14, None, None),
    ("Pothole patch repaired near Lohia Park Gate 2", "Road caved in near speed breaker.", "pothole", "medium", "solved", 26.8588, 80.9794, "Gomti Nagar", "Vipin Khand, Gomti Nagar", 2, 65, 22, "Cold-mix asphalt patchwork completed and levelled."),
    ("Garbage dump beside Husariya underpass", "Construction debris and household waste mixed on service lane.", "garbage", "medium", "solved", 26.8452, 81.0054, "Gomti Nagar", "Husariya Crossing, Gomti Nagar", 1, 80, 19, "Cleared via JCB loader and tipper van."),
    ("Choked sewer line in Vishal Khand 3", "Dirty water backing up into residential lane.", "drain", "high", "solved", 26.8519, 80.9912, "Gomti Nagar", "Vishal Khand 3, Gomti Nagar", 3, 44, 11, "Jetting machine deployed; line desilted."),
    ("Severe waterlogging near Alambagh Bus Stand", "Buses splashing muddy water on commuters.", "waterlogging", "high", "pending", 26.8142, 80.8965, "Alambagh", "Kanpur Road, Alambagh", 5, 34, None, None),
    ("Dark stretch near Singar Nagar metro exit", "Four consecutive streetlights non-functional.", "streetlight", "high", "in_progress", 26.8091, 80.8924, "Alambagh", "Singar Nagar, Alambagh", 2, 20, None, None),
    ("Garbage collection missed in Chander Nagar", "Corner bin overflowing onto the main gali.", "garbage", "medium", "pending", 26.8185, 80.9032, "Alambagh", "Chander Nagar, Alambagh", 1, 40, None, None),
    ("Road crater outside Munshi Pulia metro", "Traffic bottleneck during morning office hours.", "pothole", "high", "in_progress", 26.8856, 81.0005, "Indira Nagar", "Faizabad Road, Indira Nagar", 4, 16, None, None),
    ("Blocked nali near Bhootnath Market", "Foul smell and stagnant water near shops.", "drain", "medium", "solved", 26.8768, 80.9854, "Indira Nagar", "Bhootnath Market Road, Indira Nagar", 2, 95, 26, "Drain covers lifted and silt removed."),
    ("Pothole cluster in Sector 14 Indira Nagar", "Multiple deep pits near primary school gate.", "pothole", "high", "pending", 26.8834, 80.9915, "Indira Nagar", "Sector 14, Indira Nagar", 3, 27, None, None),
    ("Streetlight flickering near Kendriya Vidyalaya Aliganj", "Pole wiring exposed and light off since Tuesday.", "streetlight", "medium", "pending", 26.8938, 80.9408, "Aliganj", "Sector H, Aliganj", 1, 82, None, None),
    ("Uncollected garbage near Purania crossing", "Plastic waste clogging roadside kerb.", "garbage", "low", "solved", 26.8891, 80.9355, "Aliganj", "Purania Chauraha, Aliganj", 1, 140, 48, "Morning sweepers cleared corner dump."),
    ("Waterlogging near Kapoorthala Chauraha", "Slow drainage after evening rain.", "waterlogging", "medium", "in_progress", 26.8812, 80.9465, "Aliganj", "Kapoorthala Road, Aliganj", 2, 30, None, None),
    ("Broken culvert near Gol Market Mahanagar", "Concrete slab cracked, heavy vehicles jolting.", "pothole", "high", "pending", 26.8749, 80.9554, "Mahanagar", "Gol Market, Mahanagar", 2, 12, None, None),
    ("Overflowing garbage point behind IT Chauraha", "Morning waste cart missed pickup.", "garbage", "medium", "solved", 26.8705, 80.9422, "Mahanagar", "IT Crossing, Mahanagar", 1, 60, 14, "Sanitation van cleared and disinfected spot."),
    ("Open drain near Nishatganj bridge approach", "Mud and silt piled on edge of road.", "drain", "medium", "pending", 26.8672, 80.9581, "Mahanagar", "Nishatganj Road, Mahanagar", 1, 50, None, None),
    ("Muddy road stretch in Rajajipuram E-Block", "Pipeline leak turned entire lane muddy.", "waterlogging", "high", "pending", 26.8471, 80.8758, "Rajajipuram", "E-Block Market, Rajajipuram", 4, 38, None, None),
    ("Pothole near Talkatora Road railway crossing", "Heavy trucks damaged asphalt edge.", "pothole", "medium", "pending", 26.8421, 80.8842, "Rajajipuram", "Talkatora Road, Rajajipuram", 2, 90, None, None),
    ("Choked market drain in Aminabad", "Water spilling near Mohan Market entrance.", "drain", "high", "in_progress", 26.8478, 80.9284, "Aminabad", "Mohan Market, Aminabad", 3, 19, None, None),
    ("Garbage heap near Jhandewalan Park", "Evening market waste left uncollected.", "garbage", "medium", "solved", 26.8495, 80.9255, "Aminabad", "Aminabad Park Road", 2, 72, 20, "Night shift sanitation team cleared area."),
    ("Streetlight outage near Rumi Darwaza lane", "Tourists and commuters facing dark alley.", "streetlight", "medium", "solved", 26.8645, 80.9102, "Chowk", "Rumi Darwaza Road, Chowk", 1, 55, 18, "Installed new LED luminaire and tested."),
    ("Waterlogging near Medical College crossing", "Hospital approach road has stagnant water.", "waterlogging", "high", "in_progress", 26.8682, 80.9168, "Chowk", "KGMU Crossing, Chowk", 5, 10, None, None),
    ("Deep pothole on Sitapur Road service lane", "Dangerous for morning cyclists near Engineering College.", "pothole", "medium", "pending", 26.9175, 80.9432, "Jankipuram", "Sector F, Jankipuram", 2, 25, None, None),
    ("Garbage dumping near Tedhi Pulia ring road", "Open plot turning into unofficial dump.", "garbage", "high", "pending", 26.8988, 80.9615, "Vikas Nagar", "Tedhi Pulia, Vikas Nagar", 3, 29, None, None),
    ("Streetlight pole damaged near Bangla Bazar", "Pole tilted and light off near Ashiyana crossing.", "streetlight", "low", "in_progress", 26.7882, 80.9038, "Ashiyana", "Sector M, Ashiyana", 1, 45, None, None),
    ("Mud and waterlogging near Kamta Chauraha", "Service road submerged near Chinhat turn.", "waterlogging", "high", "pending", 26.8749, 81.0342, "Chinhat", "Kamta Crossing, Chinhat", 4, 31, None, None),
]

HINDI_SAMPLES = {
    0: "सहारा गंज मॉल के बाहर सड़क पर बहुत गहरा गड्ढा है, रोज़ बाइक फिसल रही है।",
    3: "पत्रकारपुरम चौराहे के पास घुटनों तक पानी भरा है, निकलना मुश्किल हो गया है।",
    8: "आलमबाग बस अड्डे के सामने कीचड़ और पानी जमा है, बहुत जाम लग रहा है।",
    20: "राजाजीपुरम ई-ब्लॉक में पाइप लीकेज से पूरी सड़क पर कीचड़ हो गया है।",
}


def _generate_sample_image(filepath, category, resolved=False):
    img = Image.new("RGB", (640, 420), (226, 232, 240))
    draw = ImageDraw.Draw(img)

    if resolved:
        # Clean paved road / swept corner illustration
        draw.rectangle([0, 0, 640, 140], fill=(186, 210, 235))
        draw.rectangle([0, 140, 640, 420], fill=(75, 85, 99))
        draw.rectangle([300, 170, 340, 230], fill=(248, 250, 252))
        draw.rectangle([300, 270, 340, 340], fill=(248, 250, 252))
        draw.rectangle([20, 20, 230, 58], fill=(22, 163, 74))
        draw.text((34, 32), "RESOLVED / VERIFIED", fill=(255, 255, 255))
    elif category == "pothole":
        draw.rectangle([0, 0, 640, 120], fill=(203, 213, 225))
        draw.rectangle([0, 120, 640, 420], fill=(64, 68, 75))
        draw.ellipse([180, 210, 460, 345], fill=(38, 35, 32), outline=(120, 113, 108), width=6)
        draw.ellipse([220, 235, 415, 320], fill=(82, 72, 62))
        draw.rectangle([20, 20, 215, 56], fill=(185, 28, 28))
        draw.text((32, 32), "POTHOLE EVIDENCE", fill=(255, 255, 255))
    elif category == "garbage":
        draw.rectangle([0, 0, 640, 160], fill=(219, 226, 234))
        draw.rectangle([0, 160, 640, 420], fill=(120, 118, 110))
        colors = [(180, 83, 9), (22, 101, 52), (59, 130, 246), (202, 138, 4), (107, 114, 128)]
        rng = random.Random(42)
        for i in range(28):
            x = rng.randint(120, 470)
            y = rng.randint(215, 355)
            r = rng.randint(18, 42)
            draw.ellipse([x, y, x + r, y + r * 0.75], fill=colors[i % len(colors)])
        draw.rectangle([20, 20, 220, 56], fill=(180, 83, 9))
        draw.text((32, 32), "WASTE ACCUMULATION", fill=(255, 255, 255))
    elif category == "waterlogging":
        draw.rectangle([0, 0, 640, 150], fill=(186, 198, 212))
        draw.rectangle([0, 150, 640, 420], fill=(90, 96, 104))
        draw.ellipse([60, 195, 580, 395], fill=(71, 112, 145), outline=(148, 163, 184), width=4)
        draw.ellipse([140, 240, 500, 360], fill=(92, 128, 158))
        draw.rectangle([20, 20, 235, 56], fill=(29, 78, 216))
        draw.text((32, 32), "WATERLOGGING / MUD", fill=(255, 255, 255))
    elif category == "drain":
        draw.rectangle([0, 0, 640, 180], fill=(203, 213, 225))
        draw.rectangle([0, 180, 640, 420], fill=(100, 105, 112))
        draw.rectangle([130, 230, 510, 360], fill=(39, 39, 42), outline=(161, 161, 170), width=5)
        for x in range(155, 495, 35):
            draw.line([x, 235, x, 355], fill=(113, 113, 122), width=6)
        draw.rectangle([20, 20, 215, 56], fill=(180, 83, 9))
        draw.text((32, 32), "BLOCKED DRAIN", fill=(255, 255, 255))
    else:
        draw.rectangle([0, 0, 640, 420], fill=(30, 41, 59))
        draw.rectangle([308, 90, 326, 420], fill=(100, 116, 139))
        draw.line([317, 105, 410, 105], fill=(148, 163, 184), width=8)
        draw.ellipse([392, 105, 428, 128], fill=(71, 85, 105))
        draw.rectangle([20, 20, 225, 56], fill=(71, 85, 105))
        draw.text((32, 32), "STREETLIGHT OUTAGE", fill=(255, 255, 255))

    img.save(filepath, format="JPEG", quality=85)


def seed_database(reset=True):
    app = create_app()
    with app.app_context():
        if reset:
            db.drop_all()
            db.create_all()
        elif Complaint.query.count() > 0:
            print("Database already populated; skipping seed.")
            return

        upload_dir = app.config["UPLOAD_FOLDER"]
        os.makedirs(upload_dir, exist_ok=True)

        now = utcnow()
        for idx, item in enumerate(SEED_COMPLAINTS):
            (
                title,
                desc,
                category,
                urgency,
                status,
                lat,
                lng,
                ward,
                address,
                upvotes,
                age_hours,
                res_hours,
                res_note,
            ) = item

            created_at = now - timedelta(hours=age_hours)
            sla_deadline = compute_sla_deadline(created_at, urgency)
            resolved_at = created_at + timedelta(hours=res_hours) if status == "solved" and res_hours else None
            updated_at = resolved_at or (created_at + timedelta(hours=2))

            img_name = f"seed_{idx + 1}_{category}.jpg"
            _generate_sample_image(os.path.join(upload_dir, img_name), category, resolved=False)

            res_img_name = None
            if status == "solved":
                res_img_name = f"seed_{idx + 1}_resolved.jpg"
                _generate_sample_image(os.path.join(upload_dir, res_img_name), category, resolved=True)

            dept = get_department(category)
            ticket_code = f"LKO-{1001 + idx}"
            complaint = Complaint(
                ticket_code=ticket_code,
                title=title,
                description=desc,
                original_transcript=HINDI_SAMPLES.get(idx),
                category=category,
                department=dept,
                urgency=urgency,
                status=status,
                lat=lat,
                lng=lng,
                ward=ward,
                address=address,
                photo_path=img_name,
                resolution_photo_path=res_img_name,
                resolution_note=res_note,
                upvotes=upvotes,
                duplicate_reports_count=max(0, upvotes - 1),
                ai_detected_category=category if category in ("pothole", "garbage", "waterlogging") else None,
                ai_confidence=0.86 if category in ("pothole", "garbage", "waterlogging") else None,
                source="voice" if idx in HINDI_SAMPLES else "citizen",
                reporter_id="demo-citizen" if idx in (0, 3, 12) else None,
                sla_deadline=sla_deadline,
                created_at=created_at,
                updated_at=updated_at,
                resolved_at=resolved_at,
            )
            db.session.add(complaint)
            db.session.flush()

            db.session.add(
                ComplaintUpdate(
                    complaint_id=complaint.id,
                    old_status=None,
                    new_status="pending",
                    note=f"Registered and auto-routed to {dept} Department.",
                    actor="auto-router",
                    reporter_id=complaint.reporter_id,
                    created_at=created_at,
                )
            )
            if status in ("in_progress", "solved"):
                db.session.add(
                    ComplaintUpdate(
                        complaint_id=complaint.id,
                        old_status="pending",
                        new_status="in_progress",
                        note="Assigned to ward field engineer for inspection.",
                        actor="ward_admin",
                        reporter_id=complaint.reporter_id,
                        created_at=created_at + timedelta(hours=3),
                    )
                )
            if status == "solved":
                db.session.add(
                    ComplaintUpdate(
                        complaint_id=complaint.id,
                        old_status="in_progress",
                        new_status="solved",
                        note=res_note or "Issue resolved and verified on site.",
                        actor="ward_admin",
                        reporter_id=complaint.reporter_id,
                        created_at=resolved_at,
                    )
                )

        db.session.commit()
        print(f"Seeded {len(SEED_COMPLAINTS)} Lucknow civic complaints successfully.")


if __name__ == "__main__":
    seed_database(reset=True)
