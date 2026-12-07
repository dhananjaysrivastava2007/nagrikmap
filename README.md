# Nagrik Map — Smart Civic Grievance Portal (Lucknow Demo)

A mobile-first spatial civic grievance platform built for tier-2/tier-3 Indian municipalities. Citizens report potholes, garbage, waterlogging, choked drains, and broken streetlights using GPS pins, site photos, or Hindi voice input. Complaints are auto-routed by department, deduplicated within 50 metres, tracked with urgency-based SLA timers, and ranked publicly by ward performance.

## Folder Structure

```text
nagrik-map/
├── backend/
│   ├── app.py                   # Flask app entrypoint & /uploads static serving
│   ├── config.py                # Environment & feature flags
│   ├── models.py                # SQLAlchemy models (Complaint, ComplaintUpdate)
│   ├── seed.py                  # Seeds 30 Lucknow ward complaints + sample photos
│   ├── camera_module.py         # Optional standalone CCTV/video frame detector
│   ├── requirements.txt
│   ├── .env.example
│   ├── routes/
│   │   ├── complaints.py        # CRUD, 50m Haversine merge, transparency, notifications
│   │   ├── ai.py                # Gemini Hindi voice classification + photo auto-detect
│   │   └── admin.py             # Protected officer auth, heatmap points, status updates
│   ├── services/
│   │   ├── auth.py              # Signed token auth
│   │   ├── routing.py           # Department routing, SLA deadlines, Lucknow wards
│   │   ├── gemini_service.py    # Gemini 2.5 Flash JSON classifier + offline fallback
│   │   └── vision_service.py    # YOLO (optional) + lightweight visual fallback
│   └── uploads/                 # Local evidence & resolution photos
└── frontend/
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── api.js
        ├── constants.js
        ├── i18n.js              # English + Hindi UI copy
        └── components/
            ├── Header.jsx
            ├── MapView.jsx
            ├── ComplaintDrawer.jsx
            ├── ReportForm.jsx
            ├── MyComplaints.jsx
            ├── TransparencyBoard.jsx
            └── AdminDashboard.jsx
```

## Quick Setup

### 1. Backend (Flask + SQLite)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python seed.py
python app.py
```

- Runs on `http://127.0.0.1:5000`.
- Add your `GEMINI_API_KEY` in `backend/.env` for live Gemini Hindi classification. If left blank or offline, the backend automatically uses the local Hindi/Hinglish rule classifier so demos never crash.
- Default officer credentials (configurable in `.env`): `ward_admin` / `lucknow@2026`.

### 2. Frontend (React + Vite + Tailwind + Leaflet)

```powershell
cd frontend
npm install
npm run dev
```

- Runs on `http://127.0.0.1:5173` (proxies `/api` and `/uploads` to Flask on port `5000`).

### 3. Optional Camera AI Module

`camera_module.py` is disabled by default (`ENABLE_CAMERA_MODULE=false`). To test it with a local video or frame against the running backend:

```powershell
cd backend
.\.venv\Scripts\python.exe camera_module.py --source .\uploads\seed_1_pothole.jpg --force
```

To enable pretrained YOLO inference (`ultralytics`), install `pip install -r requirements-yolo.txt`, then set `ENABLE_YOLO=true` and `YOLO_MODEL_PATH=<your_weights.pt>` in `.env`.

### 4. Optional Supabase Cloud Upgrade (Postgres + Storage)

By default, the backend uses local SQLite (`nagrik.db`) and local `uploads/`. To switch to Supabase without changing code:
1. Create a Supabase project and a public Storage bucket named `nagrik-uploads`.
2. In `backend/.env`, set `DATABASE_URL` (Supabase Postgres connection string), `SUPABASE_URL`, and `SUPABASE_KEY`.
3. Run `python seed.py` once to create tables and seed Lucknow data into Postgres.

## 2-Minute Demo Script (For Judges)

1. **Live Map (0:00 – 0:25):** Open `Live Map` showing 30 seeded Lucknow complaints across Hazratganj, Gomti Nagar, Alambagh, and Indira Nagar. Toggle **Heatmap** to highlight hotspots and click an **ESCALATED** red-bordered pin to show SLA deadline tracking and evidence photo.
2. **Hindi Voice + Photo Detection (0:25 – 0:55):** Switch UI to **हिं** (Hindi) and open `Report Issue`. Upload a road/waste photo to show instant issue suggestion, then speak or paste a Hindi complaint (*"गोमती नगर में मुख्य सड़क पर गहरा गड्ढा है"*) and click **Auto-Fill with AI** to auto-extract category, urgency (`24h SLA`), and English summary.
3. **50m Duplicate Merge (0:55 – 1:15):** Submit a report near an existing open pin (within 50m) to demonstrate automatic merge—instead of creating spam tickets, the system increments the existing ticket's upvote count and priority.
4. **Officer Action & Citizen Notification (1:15 – 1:40):** Open the separate Officer Portal at `http://localhost:5173/admin`, log in (`ward_admin` / `lucknow@2026`), update a ticket to `Solved` with a resolution note/photo, then return to `My Reports` to show the live status update feed.
5. **Ward Accountability (1:40 – 2:00):** Open `Transparency` to show Lucknow wards ranked by % resolved and average turnaround time, proving end-to-end civic accountability.
