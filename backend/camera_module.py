"""
Optional standalone Camera AI module for Nagrik Map.

Disabled by default (ENABLE_CAMERA_MODULE=false). When enabled, samples frames
from a local video file or municipal CCTV stream, detects civic defects
(pothole, garbage, waterlogging), and posts complaints to the Nagrik Map API.
"""

import argparse
import os
import tempfile
import time
import requests

from config import Config
from services.vision_service import detect_issue_from_image

DETECTABLE_CLASSES = {"pothole", "garbage", "waterlogging"}


def post_camera_complaint(api_url, frame_path, detection, lat, lng, ward, address):
    cat = detection["suggested_category"]
    conf = detection["confidence"]
    payload = {
        "title": f"[Camera Feed] {detection['label']} detected",
        "description": (
            f"Automatically detected via municipal camera feed "
            f"({detection['detector_mode']}, confidence {int(conf * 100)}%)."
        ),
        "category": cat,
        "urgency": "high" if conf >= 0.8 else "medium",
        "lat": str(lat),
        "lng": str(lng),
        "ward": ward,
        "address": address,
        "source": "camera",
        "ai_detected_category": cat,
        "ai_confidence": str(conf),
    }
    with open(frame_path, "rb") as fh:
        resp = requests.post(
            f"{api_url.rstrip('/')}/api/complaints",
            data=payload,
            files={"photo": (os.path.basename(frame_path), fh, "image/jpeg")},
            timeout=15,
        )
    resp.raise_for_status()
    return resp.json()


def run_camera_loop(source, api_url, lat, lng, ward, address, interval, max_posts):
    if not Config.ENABLE_CAMERA_MODULE:
        print(
            "Camera module is disabled (ENABLE_CAMERA_MODULE=false). "
            "Set ENABLE_CAMERA_MODULE=true in .env or pass --force to test."
        )
        return

    try:
        import cv2
    except ImportError:
        cv2 = None

    posted = 0
    if cv2 is None or source.lower().endswith((".jpg", ".jpeg", ".png")):
        if not os.path.exists(source):
            raise FileNotFoundError(f"Source not found: {source}")
        detection = detect_issue_from_image(
            source, enable_yolo=Config.ENABLE_YOLO, model_path=Config.YOLO_MODEL_PATH
        )
        print("Detection:", detection)
        if detection["suggested_category"] in DETECTABLE_CLASSES:
            res = post_camera_complaint(api_url, source, detection, lat, lng, ward, address)
            print("Posted:", res.get("message"))
        return

    cap = cv2.VideoCapture(source)
    if not cap.isOpened():
        raise RuntimeError(f"Could not open video/stream source: {source}")

    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    frame_step = max(1, int(fps * interval))
    frame_idx = 0

    try:
        while posted < max_posts:
            ok, frame = cap.read()
            if not ok:
                break

            if frame_idx % frame_step == 0:
                fd, tmp_frame = tempfile.mkstemp(prefix="cam_frame_", suffix=".jpg")
                os.close(fd)
                try:
                    cv2.imwrite(tmp_frame, frame)
                    detection = detect_issue_from_image(
                        tmp_frame,
                        enable_yolo=Config.ENABLE_YOLO,
                        model_path=Config.YOLO_MODEL_PATH,
                    )
                    print(f"[frame {frame_idx}] {detection}")
                    if detection["suggested_category"] in DETECTABLE_CLASSES:
                        res = post_camera_complaint(
                            api_url, tmp_frame, detection, lat, lng, ward, address
                        )
                        print("-> API:", res.get("message"))
                        posted += 1
                finally:
                    if os.path.exists(tmp_frame):
                        os.remove(tmp_frame)
                time.sleep(0.5)

            frame_idx += 1
    finally:
        cap.release()


def main():
    parser = argparse.ArgumentParser(description="Nagrik Map Camera AI Feed Worker")
    parser.add_argument("--source", required=True, help="Video file, image, or RTSP URL")
    parser.add_argument("--api-url", default="http://127.0.0.1:5000")
    parser.add_argument("--lat", type=float, default=26.8512)
    parser.add_argument("--lng", type=float, default=80.9448)
    parser.add_argument("--ward", default="Hazratganj")
    parser.add_argument("--address", default="Smart City CCTV Pole #14, Hazratganj")
    parser.add_argument("--interval", type=int, default=5, help="Sample every N seconds")
    parser.add_argument("--max-posts", type=int, default=3)
    parser.add_argument("--force", action="store_true", help="Run even if env flag is false")
    args = parser.parse_args()

    if args.force:
        Config.ENABLE_CAMERA_MODULE = True

    run_camera_loop(
        source=args.source,
        api_url=args.api_url,
        lat=args.lat,
        lng=args.lng,
        ward=args.ward,
        address=args.address,
        interval=args.interval,
        max_posts=args.max_posts,
    )


if __name__ == "__main__":
    main()
