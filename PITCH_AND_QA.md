# Nagrik Map — Judge Pitch & Q&A Cheat-Sheet

## 30-Second Opening Hook (Track: Spatial Web & Smart Civic Infrastructure)
> "Our track asks for **GIS dashboards, urban waste routing, and citizen grievance telemetry** for tier-2/tier-3 smart cities. **Nagrik Map** combines all three into one closed-loop municipal system for Lucknow: citizens report via Hindi voice or photo, AI classifies and merges duplicates within 50 metres, SLA timers enforce accountability, and municipal officers get a GIS heatmap plus a **Shortest Dispatch Route Optimizer** for waste trucks and field crews."

---

## 2-Minute Live Demo Flow
1. **GIS Dashboard & Heatmap (`/`):**
   - Show 30+ live Lucknow ward pins stored in **Supabase Postgres** (Red = Pending, Amber = In Progress, Green = Solved, dark-red border = SLA Escalated).
   - Toggle **Heatmap** (`leaflet.heat`) to highlight high-severity clusters.
   - Click an `ESCALATED` pin to show evidence photo, department, and overdue SLA countdown.
2. **Citizen Grievance Telemetry — Hindi Voice + Photo Detection (`Report Issue`):**
   - Toggle UI to **हिं** (Hindi) for bilingual accessibility.
   - Upload a road/waste photo → YOLO / visual detector suggests issue category + confidence.
   - Speak or paste Hindi (*"गोमती नगर में मुख्य सड़क पर गहरा गड्ढा है"*) → click **Auto-Fill with AI** → extracts `category`, `urgency (24h SLA)`, and English summary.
3. **50m Duplicate Merge:**
   - Submit near an existing open pin (within 50m) → shows *"Merged into existing ticket LKO-XXXX"* and increments upvote priority instead of flooding the officer queue.
4. **Officer Control Room (`/admin`) — Urban Waste Routing + CCTV AI:**
   - Open `/admin` (login `ward_admin` / `lucknow@2026`).
   - Filter by `Sanitation` (or `All`) and click **Optimize Shortest Route** → draws the shortest road-following TSP route (`#1 → #2 → #3...`) from the ward depot with `% shorter` distance savings and a 1-click **Open in Google Maps** link for the waste truck / field crew.
   - Click **Run CCTV Frame Scan** on `CAM-CN-07` → demonstrates proactive Camera AI detection posting directly into the same deduplication pipeline.
   - Update a ticket to **Solved** with a resolution note/photo → switch back to **My Reports** to show the citizen notification and Before/After photo comparison.
5. **Public Ward Accountability (`Transparency`):**
   - Show Lucknow wards ranked by `% Solved` and average resolution time.

---

## Tough Judge Questions & Crisp Answers

**Q1: How does duplicate merging work so you don't merge unrelated issues across the street?**
- We query only **open** (`pending` or `in_progress`) complaints of the **exact same category** and compute great-circle distance using the **Haversine formula**. If distance ≤ 50 metres, it merges into the nearest open ticket, increments `upvotes`, upgrades urgency if higher (`low` → `medium` → `high`), and shortens the SLA deadline if needed. Once a ticket is `solved`, a new issue at the same spot opens a fresh ticket.

**Q2: Won't the Camera AI module spam the database by detecting the same pothole every 5 seconds?**
- No — `camera_module.py` and `/api/admin/camera-scan` pass every detected frame through the exact same `ingest_complaint()` pipeline. After the first detection creates a ticket at the camera's fixed coordinates, subsequent frames within 50m merge into the open ticket instead of creating duplicates.

**Q3: What happens in low-connectivity areas or if the Gemini API rate-limits during a surge?**
- The Hindi voice classifier (`/api/voice/classify`) runs Gemini 2.5 Flash JSON mode when `GEMINI_API_KEY` is configured and automatically falls back to a deterministic Hindi/Devanagari + Hinglish keyword classifier if the key is missing or the network drops—zero user-facing crashes.

**Q4: How do you prevent fake or manipulated resolutions by ward staff?**
- Officers in `/admin` can upload a **Resolution Verification Photo** (`resolution_photo`), which renders side-by-side (**Before vs After**) on the public pin drawer, and every state change is appended to an immutable `complaint_updates` audit trail.

**Q5: Why use both SQLite support and Supabase Postgres?**
- Because SQLAlchemy abstracts the ORM, local offline field testing runs zero-config on SQLite, while production deployment connects directly to **Supabase Postgres** (via `DATABASE_URL`) and **Supabase Storage** (`nagrik-uploads` bucket) with zero code changes.

**Q6: How is the Admin Portal secured from citizens?**
- The Officer Console lives on a separate route (`/admin`), protected by HMAC-signed timed bearer tokens (`itsdangerous.URLSafeTimedSerializer`) verified on every `/api/admin/*` API call (`@require_admin`).

**Q7: How did you get access to municipal CCTV cameras?**
- We do **not** claim live government CCTV access right now. In the prototype, `/admin` and `camera_module.py` run on simulated junction frames / sample video (`ENABLE_CAMERA_MODULE=false` by default). The module uses a standard OpenCV RTSP/HTTP adapter, so once a Smart City SPV or Nagar Nigam grants a read-only feed URL, it plugs in with zero core code changes—and until then, the platform runs 100% independently on citizen reports.
- **Zero hardware & privacy-safe:** It reuses existing ITMS/traffic poles, samples only 1 frame every 5–10 seconds for road/garbage defects (no facial recognition or number-plate tracking), and stores only defect frames.

---

## Render + Netlify Deployment Steps (5 Minutes)
1. Push this repository to GitHub (`.gitignore` already excludes `.env`, `.venv`, `node_modules`, and `yolov8n.pt`, while keeping `backend/uploads/seed_*.jpg`).
2. **Backend on Render:**
   - New **Blueprint** (auto-reads `render.yaml`) or New **Web Service** (`rootDir: backend`, `pip install -r requirements.txt`, `gunicorn app:app --bind 0.0.0.0:$PORT --workers 2 --timeout 120`).
   - Add env vars: `DATABASE_URL` (your Supabase URL), `SUPABASE_URL`, `SUPABASE_KEY` (from Supabase API Keys), `ADMIN_PASSWORD`, and optional `GEMINI_API_KEY`.
3. **Frontend on Netlify:**
   - Import repo (`base: frontend`, `command: npm run build`, `publish: dist` — configured in `frontend/netlify.toml`).
   - Add env var `VITE_API_URL=https://<your-render-service>.onrender.com` and deploy.
