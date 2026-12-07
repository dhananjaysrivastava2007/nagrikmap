import json
import re
import requests
from flask import current_app
from services.routing import get_department, normalize_category, normalize_urgency

GEMINI_ENDPOINT = (
    "https://generativelanguage.googleapis.com/v1beta/models/"
    "gemini-2.5-flash:generateContent"
)

SYSTEM_PROMPT = """You are a civic complaint triage assistant for an Indian municipal corporation (Lucknow).
Given a citizen complaint in Hindi (Devanagari), Hinglish, or English, extract:
1. category: one of ["pothole", "garbage", "waterlogging", "streetlight", "drain", "other"]
2. urgency: one of ["low", "medium", "high"]
3. summary_en: a crisp 1-sentence English summary (max 18 words) suitable for a municipal work ticket.

Return ONLY valid JSON with keys: category, urgency, summary_en."""


def _fallback_classify(text):
    lower = (text or "").lower()

    # Weighted keyword scoring so generic words like "road"/"sadak" don't shadow
    # specific defect terms like "paani" (waterlogging) or "kachra" (garbage).
    rules = [
        (
            "pothole",
            [
                ("gaddha", 3), ("gaddhe", 3), ("pothole", 3), ("खड्डा", 3),
                ("गड्ढा", 3), ("गड्ढे", 3), ("crater", 3), ("broken road", 3),
                ("tuta", 2), ("tooti", 2), ("डामर", 2), ("sadak", 1), ("road", 1), ("सड़क", 1),
            ],
        ),
        (
            "garbage",
            [
                ("kachra", 3), ("kuda", 3), ("kooda", 3), ("garbage", 3), ("trash", 3),
                ("waste", 3), ("dump", 3), ("कचरा", 3), ("कूड़ा", 3), ("गंदगी", 3),
                ("safai", 2), ("smell", 2), ("badboo", 2), ("सफाई", 2), ("बदबू", 2),
            ],
        ),
        (
            "waterlogging",
            [
                ("paani", 3), ("pani", 3), ("waterlog", 3), ("keechad", 3), ("kichad", 3),
                ("जलभराव", 3), ("कीचड़", 3), ("पानी", 3), ("flood", 3), ("bharav", 2),
                ("mud", 2), ("water", 2), ("बारिश", 2), ("तालाब", 2),
            ],
        ),
        (
            "drain",
            [
                ("nali", 3), ("naali", 3), ("naala", 3), ("nala", 3), ("drain", 3),
                ("sewer", 3), ("gutter", 3), ("नाली", 3), ("नाला", 3), ("सीवर", 3),
                ("गटर", 3), ("चोक", 2), ("overflow", 2),
            ],
        ),
        (
            "streetlight",
            [
                ("streetlight", 3), ("स्ट्रीट लाइट", 3), ("bulb", 3), ("बल्ब", 3),
                ("light", 2), ("bijli", 2), ("pole", 2), ("andhera", 2), ("lamp", 2),
                ("लाइट", 2), ("बिजली", 2), ("अंधेरा", 2), ("खंभा", 2), ("dark", 1),
            ],
        ),
    ]

    chosen_cat = "other"
    best_score = 0
    for cat, weighted_kws in rules:
        score = sum(w for kw, w in weighted_kws if kw in lower)
        if score > best_score:
            best_score = score
            chosen_cat = cat

    high_terms = [
        "accident", "urgent", "turant", "bahut", "dangerous", "school", "hospital",
        "blocked", "overflow", "electric", "current", "tar", "गंभीर", "तुरंत",
        "दुर्घटना", "बहुत", "खतरनाक", "स्कूल", "अस्पताल", "बंद", "करंट",
    ]
    low_terms = ["chota", "thoda", "minor", "slow", "हल्का", "छोटा", "थोड़ा"]

    if any(t in lower for t in high_terms):
        urgency = "high"
    elif any(t in lower for t in low_terms):
        urgency = "low"
    else:
        urgency = "medium"

    summary_map = {
        "pothole": "Road surface damage / pothole reported by citizen requiring patchwork.",
        "garbage": "Uncollected garbage pile reported in locality needing sanitation pickup.",
        "waterlogging": "Waterlogging and mud accumulation obstructing local movement.",
        "drain": "Blocked or overflowing roadside drain reported for desilting.",
        "streetlight": "Non-functional streetlight causing dark stretch at night.",
        "other": "General civic maintenance issue reported by citizen.",
    }

    snippet = (text or "").strip()
    if len(snippet) > 90:
        snippet = snippet[:87] + "..."

    summary = summary_map[chosen_cat]
    if snippet and all(ord(c) < 128 for c in snippet) and len(snippet.split()) >= 4:
        summary = snippet

    return {
        "category": chosen_cat,
        "urgency": urgency,
        "summary_en": summary,
        "department": get_department(chosen_cat),
        "source": "local-fallback",
    }


def classify_complaint_text(text):
    cleaned = (text or "").strip()
    if not cleaned:
        return {
            "category": "other",
            "urgency": "medium",
            "summary_en": "Civic issue reported without text description.",
            "department": "General",
            "source": "local-fallback",
        }

    api_key = current_app.config.get("GEMINI_API_KEY", "")
    if not api_key:
        return _fallback_classify(cleaned)

    try:
        resp = requests.post(
            f"{GEMINI_ENDPOINT}?key={api_key}",
            json={
                "contents": [
                    {
                        "role": "user",
                        "parts": [
                            {"text": f"{SYSTEM_PROMPT}\n\nComplaint text:\n{cleaned}"}
                        ],
                    }
                ],
                "generationConfig": {
                    "temperature": 0.1,
                    "responseMimeType": "application/json",
                },
            },
            timeout=10,
        )
        resp.raise_for_status()
        payload = resp.json()
        raw_text = (
            payload.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text", "")
        )
        match = re.search(r"\{.*\}", raw_text, re.DOTALL)
        parsed = json.loads(match.group(0) if match else raw_text)
        cat = normalize_category(parsed.get("category"))
        urg = normalize_urgency(parsed.get("urgency"))
        summary = (parsed.get("summary_en") or "").strip() or _fallback_classify(cleaned)["summary_en"]

        return {
            "category": cat,
            "urgency": urg,
            "summary_en": summary[:160],
            "department": get_department(cat),
            "source": "gemini",
        }
    except Exception:
        return _fallback_classify(cleaned)
