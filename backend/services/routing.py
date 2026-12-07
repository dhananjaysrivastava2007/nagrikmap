import math
from datetime import timedelta

CATEGORY_TO_DEPARTMENT = {
    "pothole": "Roads",
    "garbage": "Sanitation",
    "waterlogging": "Water",
    "drain": "Water",
    "streetlight": "Electricity",
    "other": "General",
}

SLA_HOURS_BY_URGENCY = {
    "high": 24,
    "medium": 72,
    "low": 24 * 7,
}

URGENCY_RANK = {"low": 1, "medium": 2, "high": 3}

# Major Lucknow Municipal Corporation (LMC) ward centers for quick ward snapping
LUCKNOW_WARDS = [
    ("Hazratganj", 26.8505, 80.9462),
    ("Gomti Nagar", 26.8542, 81.0007),
    ("Alambagh", 26.8147, 80.8975),
    ("Indira Nagar", 26.8821, 80.9942),
    ("Aliganj", 26.8935, 80.9416),
    ("Mahanagar", 26.8752, 80.9532),
    ("Rajajipuram", 26.8467, 80.8768),
    ("Aminabad", 26.8482, 80.9277),
    ("Chowk", 26.8639, 80.9082),
    ("Jankipuram", 26.9182, 80.9424),
    ("Vikas Nagar", 26.8992, 80.9612),
    ("Ashiyana", 26.7875, 80.9041),
    ("Chinhat", 26.8744, 81.0366),
    ("Charbagh", 26.8318, 80.9218),
    ("Gomti Nagar Ext", 26.8275, 81.0155),
]


def normalize_category(raw):
    value = (raw or "other").strip().lower()
    aliases = {
        "mud": "waterlogging",
        "waterlogging/mud": "waterlogging",
        "water_logging": "waterlogging",
        "flooding": "waterlogging",
        "road": "pothole",
        "roads": "pothole",
        "trash": "garbage",
        "waste": "garbage",
        "light": "streetlight",
        "street_light": "streetlight",
        "drainage": "drain",
        "sewer": "drain",
    }
    value = aliases.get(value, value)
    if value not in CATEGORY_TO_DEPARTMENT:
        return "other"
    return value


def normalize_urgency(raw):
    value = (raw or "medium").strip().lower()
    if value not in SLA_HOURS_BY_URGENCY:
        return "medium"
    return value


def get_department(category):
    return CATEGORY_TO_DEPARTMENT.get(normalize_category(category), "General")


def compute_sla_deadline(created_at, urgency):
    hours = SLA_HOURS_BY_URGENCY.get(normalize_urgency(urgency), 72)
    return created_at + timedelta(hours=hours)


def haversine_meters(lat1, lng1, lat2, lng2):
    """Great-circle distance in metres between two WGS84 points."""
    r = 6371000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def nearest_ward(lat, lng):
    best_name = "Hazratganj"
    best_dist = float("inf")
    for name, w_lat, w_lng in LUCKNOW_WARDS:
        dist = haversine_meters(lat, lng, w_lat, w_lng)
        if dist < best_dist:
            best_dist = dist
            best_name = name
    return best_name


def upgrade_urgency(current, incoming):
    if URGENCY_RANK.get(incoming, 2) > URGENCY_RANK.get(current, 2):
        return incoming
    return current
