import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Lock, LogOut, AlertTriangle, Upload, Video } from "lucide-react";
import {
  adminLogin,
  adminUpdateComplaint,
  fetchAdminStats,
  getAdminToken,
  runAdminCameraScan,
  setAdminToken,
} from "../api";
import { CATEGORIES, DEPARTMENTS, LUCKNOW_CENTER, LUCKNOW_WARDS, STATUS_COLORS } from "../constants";
import { TEXT, catLabel, statusLabel } from "../i18n";

if (typeof window !== "undefined") {
  window.L = L;
}
import "leaflet.heat";

export default function AdminDashboard({ lang, complaints, onUpdated, onSelectComplaint }) {
  const t = TEXT[lang];
  const [token, setToken] = useState(getAdminToken());
  const [username, setUsername] = useState("ward_admin");
  const [password, setPassword] = useState("lucknow@2026");
  const [authError, setAuthError] = useState("");
  const [stats, setStats] = useState(null);

  const [wardFilter, setWardFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [catFilter, setCatFilter] = useState("all");

  const [editingId, setEditingId] = useState(null);
  const [nextStatus, setNextStatus] = useState("in_progress");
  const [resNote, setResNote] = useState("");
  const [resPhoto, setResPhoto] = useState(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");

  const [cameraId, setCameraId] = useState("CAM-CN-07");
  const [cameraFrame, setCameraFrame] = useState(null);
  const [scanningCam, setScanningCam] = useState(false);
  const [camResult, setCamResult] = useState(null);

  const heatMapElRef = useRef(null);
  const heatMapRef = useRef(null);
  const heatLayerRef = useRef(null);

  async function loadStats() {
    try {
      const res = await fetchAdminStats();
      setStats(res);
    } catch (err) {
      if (err.status === 401) {
        setAdminToken("");
        setToken("");
      }
    }
  }

  useEffect(() => {
    if (token) {
      loadStats();
    }
  }, [token, complaints.length]);

  useEffect(() => {
    if (!token || !heatMapElRef.current || heatMapRef.current) return;
    const map = L.map(heatMapElRef.current, {
      center: LUCKNOW_CENTER,
      zoom: 12,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
    }).addTo(map);
    heatMapRef.current = map;

    return () => {
      map.remove();
      heatMapRef.current = null;
      heatLayerRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    const map = heatMapRef.current;
    if (!map || !stats?.heat_points || typeof L.heatLayer !== "function") return;
    if (heatLayerRef.current) {
      map.removeLayer(heatLayerRef.current);
    }
    heatLayerRef.current = L.heatLayer(stats.heat_points, {
      radius: 28,
      blur: 18,
      maxZoom: 16,
    }).addTo(map);
  }, [stats]);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError("");
    try {
      const res = await adminLogin(username, password);
      setAdminToken(res.token);
      setToken(res.token);
    } catch (err) {
      setAuthError(err.message || "Login failed");
    }
  }

  function handleLogout() {
    setAdminToken("");
    setToken("");
    setStats(null);
  }

  function startEdit(c) {
    setEditingId(c.id);
    setNextStatus(c.status);
    setResNote(c.resolution_note || "");
    setResPhoto(null);
  }

  async function handleSaveUpdate(id) {
    setSaving(true);
    setActionError("");
    try {
      const fd = new FormData();
      fd.append("status", nextStatus);
      if (resNote.trim()) fd.append("resolution_note", resNote.trim());
      if (resPhoto) fd.append("resolution_photo", resPhoto);
      const res = await adminUpdateComplaint(id, fd);
      setEditingId(null);
      onUpdated?.(res.complaint);
      loadStats();
    } catch (err) {
      setActionError(err.message || "Could not update complaint");
    } finally {
      setSaving(false);
    }
  }

  async function handleCameraScan() {
    setScanningCam(true);
    setCamResult(null);
    try {
      const res = await runAdminCameraScan(cameraId, cameraFrame);
      setCamResult(res);
      if (res.complaint) {
        onUpdated?.(res.complaint);
        loadStats();
      }
    } catch (err) {
      setCamResult({ error: err.message });
    } finally {
      setScanningCam(false);
    }
  }

  if (!token) {
    return (
      <div className="max-w-md mx-auto px-4 py-10">
        <div className="bg-white border border-civic-border rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-md bg-civic-navy text-white flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </span>
            <div>
              <h1 className="text-base font-bold text-civic-navy">{t.adminHeading}</h1>
              <p className="text-xs text-slate-500">Lucknow Municipal Corporation</p>
            </div>
          </div>
          <p className="text-xs text-slate-600">{t.adminSub}</p>

          {authError && (
            <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">
              {authError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-civic-border rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-civic-border rounded-md"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-md bg-civic-navy text-white text-sm font-semibold hover:bg-slate-800"
            >
              {t.loginBtn}
            </button>
          </form>

          <div className="text-[11px] text-slate-500 bg-slate-50 border border-civic-border rounded p-2.5 font-mono">
            Demo officer login: ward_admin / lucknow@2026
          </div>
        </div>
      </div>
    );
  }

  const filtered = complaints.filter((c) => {
    if (wardFilter !== "all" && c.ward !== wardFilter) return false;
    if (deptFilter !== "all" && c.department !== deptFilter) return false;
    if (statusFilter !== "all" && c.status !== statusFilter) return false;
    if (catFilter !== "all" && c.category !== catFilter) return false;
    return true;
  });

  const totals = stats?.totals || {
    total: complaints.length,
    pending: complaints.filter((c) => c.status === "pending").length,
    in_progress: complaints.filter((c) => c.status === "in_progress").length,
    solved: complaints.filter((c) => c.status === "solved").length,
    escalated: complaints.filter((c) => c.is_escalated).length,
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-civic-navy">{t.adminHeading}</h1>
          <p className="text-xs text-slate-500">Ward heatmap, SLA escalations and ticket resolution</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="px-3 py-1.5 rounded-md border border-civic-border bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          {t.logoutBtn}
        </button>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="bg-white border border-civic-border rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Total</div>
          <div className="text-xl font-bold text-civic-navy tabular-nums">{totals.total}</div>
        </div>
        <div className="bg-white border border-civic-border rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Pending</div>
          <div className="text-xl font-bold text-red-600 tabular-nums">{totals.pending}</div>
        </div>
        <div className="bg-white border border-civic-border rounded-lg p-3">
          <div className="text-[11px] text-slate-500">In Progress</div>
          <div className="text-xl font-bold text-amber-600 tabular-nums">{totals.in_progress}</div>
        </div>
        <div className="bg-white border border-civic-border rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Solved</div>
          <div className="text-xl font-bold text-emerald-700 tabular-nums">{totals.solved}</div>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 col-span-2 sm:col-span-1">
          <div className="text-[11px] text-red-700 font-semibold">Escalated (SLA)</div>
          <div className="text-xl font-bold text-red-800 tabular-nums">{totals.escalated}</div>
        </div>
      </div>

      {/* Ward Heatmap */}
      <div className="bg-white border border-civic-border rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 border-b border-civic-border flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Ward-wise Grievance Density Heatmap
          </h2>
          <span className="text-[11px] text-slate-500">Weighted by SLA breach &amp; upvotes</span>
        </div>
        <div ref={heatMapElRef} className="w-full h-64" />
      </div>

      {/* Optional Municipal CCTV AI Monitor */}
      <div className="bg-white border border-civic-border rounded-lg p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Video className="w-4 h-4 text-civic-navy" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Municipal CCTV Feed Simulation (RTSP Camera AI)
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">
            Demo frames now · plugs into municipal RTSP streams via camera_module.py
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-center responsive-grid-collapse">
          <select
            value={cameraId}
            onChange={(e) => setCameraId(e.target.value)}
            className="px-2.5 py-2 text-xs border border-civic-border rounded-md bg-white"
          >
            <option value="CAM-CN-07">CAM-CN-07 · Chinhat Faizabad Road (Garbage)</option>
            <option value="CAM-HZ-14">CAM-HZ-14 · Hazratganj Shah Najaf Rd (Pothole)</option>
            <option value="CAM-GN-03">CAM-GN-03 · Gomti Nagar Patrakarpuram (Waterlogging)</option>
          </select>

          <label className="px-2.5 py-2 rounded-md border border-civic-border bg-slate-50 text-xs text-slate-700 cursor-pointer truncate inline-flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {cameraFrame ? cameraFrame.name : "Optional: Upload custom street frame"}
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setCameraFrame(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>

          <button
            type="button"
            disabled={scanningCam}
            onClick={handleCameraScan}
            className="px-3 py-2 rounded-md bg-civic-navy text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60"
          >
            {scanningCam ? "Running YOLO Frame Scan..." : "Run CCTV Frame Scan"}
          </button>
        </div>

        {camResult && (
          <div
            className={`p-2.5 rounded-md border text-xs ${
              camResult.error
                ? "bg-red-50 border-red-200 text-red-700"
                : camResult.merged
                ? "bg-amber-50 border-amber-200 text-amber-900"
                : "bg-emerald-50 border-emerald-200 text-emerald-900"
            }`}
          >
            {camResult.error ? (
              camResult.error
            ) : (
              <div>
                <strong>{camResult.camera_id}</strong> detected{" "}
                <strong className="uppercase">{camResult.detection?.suggested_category}</strong> (
                {Math.round((camResult.detection?.confidence || 0) * 100)}% ·{" "}
                {camResult.detection?.detector_mode}) — {camResult.message}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filters & Queue */}
      <div className="bg-white border border-civic-border rounded-lg p-3 space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <select
            value={wardFilter}
            onChange={(e) => setWardFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-civic-border rounded-md bg-white"
          >
            <option value="all">All Wards</option>
            {LUCKNOW_WARDS.map((w) => (
              <option key={w.name} value={w.name}>
                {w.name}
              </option>
            ))}
          </select>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-civic-border rounded-md bg-white"
          >
            <option value="all">All Departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-civic-border rounded-md bg-white"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {catLabel(c.id, CATEGORIES, lang)}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-civic-border rounded-md bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="solved">Solved</option>
          </select>
        </div>

        {actionError && (
          <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {actionError}
          </div>
        )}

        <div className="divide-y divide-slate-100">
          {filtered.map((c) => {
            const sc = STATUS_COLORS[c.status] || STATUS_COLORS.pending;
            const isEditing = editingId === c.id;
            return (
              <div key={c.id} className="py-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onSelectComplaint(c)}
                        className="font-mono font-bold text-civic-navy hover:underline"
                      >
                        {c.ticket_code}
                      </button>
                      <span className={`px-2 py-0.5 rounded border font-semibold ${sc.bg} ${sc.text} ${sc.border}`}>
                        {statusLabel(c.status, lang)}
                      </span>
                      {c.is_escalated && (
                        <span className="px-1.5 py-0.5 rounded bg-red-700 text-white text-[10px] font-bold inline-flex items-center gap-0.5">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          ESCALATED
                        </span>
                      )}
                      <span className="text-slate-500">
                        {c.ward} · {c.department} · {c.upvotes} upvotes
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-1">{c.title}</div>
                  </div>

                  <button
                    type="button"
                    onClick={() => (isEditing ? setEditingId(null) : startEdit(c))}
                    className="px-3 py-1.5 rounded-md border border-civic-navy text-civic-navy text-xs font-semibold hover:bg-civic-navy hover:text-white transition-colors"
                  >
                    {isEditing ? "Cancel" : "Action / Update"}
                  </button>
                </div>

                {isEditing && (
                  <div className="p-3 rounded-md bg-slate-50 border border-civic-border grid grid-cols-1 md:grid-cols-4 gap-2.5 items-end responsive-grid-collapse">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        New Status
                      </label>
                      <select
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-civic-border rounded-md bg-white"
                      >
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="solved">Solved</option>
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Officer Action / Resolution Note
                      </label>
                      <input
                        type="text"
                        value={resNote}
                        onChange={(e) => setResNote(e.target.value)}
                        placeholder="e.g., Patchwork completed by Zone-3 team"
                        className="w-full px-2.5 py-1.5 text-xs border border-civic-border rounded-md bg-white"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="flex-1 px-2.5 py-1.5 rounded-md border border-civic-border bg-white text-xs text-slate-700 cursor-pointer truncate inline-flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{resPhoto ? resPhoto.name : "Proof Photo"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => setResPhoto(e.target.files?.[0] || null)}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSaveUpdate(c.id)}
                        className="px-3 py-1.5 rounded-md bg-civic-navy text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 shrink-0"
                      >
                        {saving ? "Saving..." : t.updateStatus}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
