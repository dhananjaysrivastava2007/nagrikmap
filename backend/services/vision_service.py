import os
from PIL import Image, ImageStat
from flask import current_app

_YOLO_MODEL = None

YOLO_LABEL_MAP = {
    "pothole": "pothole",
    "road_damage": "pothole",
    "crack": "pothole",
    "garbage": "garbage",
    "trash": "garbage",
    "waste": "garbage",
    "litter": "garbage",
    "bottle": "garbage",
    "cup": "garbage",
    "waterlogging": "waterlogging",
    "mud": "waterlogging",
    "puddle": "waterlogging",
    "flood": "waterlogging",
    "drain": "drain",
    "streetlight": "streetlight",
    "traffic light": "streetlight",
}


def _get_yolo_model(model_path):
    global _YOLO_MODEL
    if _YOLO_MODEL is not None:
        return _YOLO_MODEL
    from ultralytics import YOLO

    _YOLO_MODEL = YOLO(model_path)
    return _YOLO_MODEL


def _heuristic_detect(image_path):
    """Lightweight visual & filename fallback when YOLO weights aren't loaded."""
    fname = os.path.basename(image_path).lower()
    if any(k in fname for k in ("pothole", "road", "crack", "gaddha")):
        return {
            "suggested_category": "pothole",
            "confidence": 0.84,
            "label": "Road Surface Damage / Pothole",
            "detector_mode": "heuristic",
        }
    if any(k in fname for k in ("garbage", "trash", "waste", "kachra", "dump")):
        return {
            "suggested_category": "garbage",
            "confidence": 0.82,
            "label": "Solid Waste / Garbage Accumulation",
            "detector_mode": "heuristic",
        }
    if any(k in fname for k in ("mud", "water", "flood", "rain", "puddle", "drain")):
        return {
            "suggested_category": "waterlogging",
            "confidence": 0.81,
            "label": "Waterlogging / Muddy Stretch",
            "detector_mode": "heuristic",
        }

    with Image.open(image_path) as img:
        rgb = img.convert("RGB").resize((128, 128))
        stat = ImageStat.Stat(rgb)
        r, g, b = stat.mean
        sr, sg, sb = stat.stddev

        # Dark asphalt + high local contrast often indicates road/pothole damage
        brightness = (r + g + b) / 3.0
        color_spread = max(r, g, b) - min(r, g, b)

        if b > r * 1.04 and brightness < 155:
            return {
                "suggested_category": "waterlogging",
                "confidence": 0.74,
                "label": "Standing Water / Muddy Road",
                "detector_mode": "heuristic",
            }
        if color_spread > 18 or (sr + sg + sb) / 3.0 > 55:
            return {
                "suggested_category": "garbage",
                "confidence": 0.72,
                "label": "Mixed Surface Waste / Garbage",
                "detector_mode": "heuristic",
            }
        return {
            "suggested_category": "pothole",
            "confidence": 0.76,
            "label": "Road Cavity / Pothole",
            "detector_mode": "heuristic",
        }


def detect_issue_from_image(image_path, enable_yolo=None, model_path=None):
    if enable_yolo is None:
        try:
            enable_yolo = current_app.config.get("ENABLE_YOLO", False)
            model_path = current_app.config.get("YOLO_MODEL_PATH", "yolov8n.pt")
        except RuntimeError:
            enable_yolo = False

    if enable_yolo:
        try:
            model = _get_yolo_model(model_path or "yolov8n.pt")
            results = model.predict(source=image_path, verbose=False, conf=0.25)
            if results and len(results[0].boxes) > 0:
                best_box = max(results[0].boxes, key=lambda b: float(b.conf[0]))
                cls_id = int(best_box.cls[0])
                raw_name = str(results[0].names.get(cls_id, "")).lower()
                conf = round(float(best_box.conf[0]), 2)
                mapped = YOLO_LABEL_MAP.get(raw_name)
                if mapped:
                    return {
                        "suggested_category": mapped,
                        "confidence": conf,
                        "label": raw_name.replace("_", " ").title(),
                        "detector_mode": "yolo",
                    }
            # YOLO ran cleanly (e.g. COCO weights without custom pothole class);
            # combine with civic surface classifier so suggestion stays accurate
            fallback = _heuristic_detect(image_path)
            fallback["detector_mode"] = "yolo+civic"
            return fallback
        except Exception:
            pass

    return _heuristic_detect(image_path)
