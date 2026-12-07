import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { Flame, Search, AlertTriangle, RefreshCw } from "lucide-react";
import { CATEGORIES, LUCKNOW_CENTER, STATUS_COLORS } from "../constants";
import { TEXT, catLabel, statusLabel } from "../i18n";

// leaflet.heat attaches itself to global window.L
if (typeof window !== "undefined") {
  window.L = L;
}
import "leaflet.heat";

export default function MapView({ complaints, lang, loading, onSelectComplaint, onRefresh }) {
  const mapElRef = useRef(null);
  const mapRef = useRef(null);
  const markersLayerRef = useRef(null);
  const heatLayerRef = useRef(null);

  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [escalatedOnly, setEscalatedOnly] = useState(false);
  const [showHeat, setShowHeat] = useState(false);
  const [search, setSearch] = useState("");

  const t = TEXT[lang];

  const filtered = useMemo(() => {
    return complaints.filter((c) => {
      if (category !== "all" && c.category !== category) return false;
      if (status !== "all" && c.status !== status) return false;
      if (escalatedOnly && !c.is_escalated) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${c.ticket_code} ${c.title} ${c.ward} ${c.address}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [complaints, category, status, escalatedOnly, search]);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: LUCKNOW_CENTER,
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (heatLayerRef.current) {
      map.removeLayer(heatLayerRef.current);
      heatLayerRef.current = null;
    }

    if (showHeat && typeof L.heatLayer === "function") {
      const points = filtered.map((c) => {
        const w = c.status === "solved" ? 0.25 : c.is_escalated ? 1.0 : Math.min(0.95, 0.45 + 0.1 * (c.upvotes - 1));
        return [c.lat, c.lng, w];
      });
      heatLayerRef.current = L.heatLayer(points, {
        radius: 26,
        blur: 18,
        maxZoom: 16,
      }).addTo(map);
    }

    filtered.forEach((c) => {
      const color = (STATUS_COLORS[c.status] || STATUS_COLORS.pending).pin;
      const radius = Math.min(13, 7 + Math.floor((c.upvotes - 1) / 2));

      const marker = L.circleMarker([c.lat, c.lng], {
        radius,
        color: c.is_escalated ? "#7F1D1D" : "#FFFFFF",
        weight: c.is_escalated ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.92,
      });

      marker.bindTooltip(
        `<div style="font-size:12px;">
          <strong>${c.ticket_code}</strong> · ${c.ward}<br/>
          <span>${c.title}</span>
        </div>`,
        { direction: "top" }
      );

      marker.on("click", () => onSelectComplaint(c));
      marker.addTo(layer);
    });
  }, [filtered, showHeat, onSelectComplaint]);

  const counts = {
    pending: complaints.filter((c) => c.status === "pending").length,
    in_progress: complaints.filter((c) => c.status === "in_progress").length,
    solved: complaints.filter((c) => c.status === "solved").length,
    escalated: complaints.filter((c) => c.is_escalated).length,
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 space-y-3">
      {/* Compact filter & summary bar */}
      <div className="bg-white border border-civic-border rounded-lg p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-50 text-red-700 font-semibold tabular-nums">
              <span className="w-2 h-2 rounded-full bg-red-600" />
              {t.statusPending}: {counts.pending}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 font-semibold tabular-nums">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              {t.statusInProgress}: {counts.in_progress}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 font-semibold tabular-nums">
              <span className="w-2 h-2 rounded-full bg-emerald-600" />
              {t.statusSolved}: {counts.solved}
            </span>
            {counts.escalated > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-700 text-white font-semibold tabular-nums">
                <AlertTriangle className="w-3 h-3" />
                {t.escalated}: {counts.escalated}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHeat((v) => !v)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                showHeat
                  ? "bg-civic-saffron text-white border-civic-saffron"
                  : "bg-white text-slate-700 border-civic-border hover:bg-slate-50"
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              {showHeat ? t.heatmapOn : t.heatmapOff}
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="p-1.5 rounded-md border border-civic-border text-slate-600 hover:bg-slate-50"
              title="Refresh map"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-civic-border rounded-md focus:outline-none focus:border-civic-navy"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-civic-border rounded-md bg-white focus:outline-none focus:border-civic-navy"
          >
            <option value="all">{t.all} Categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {catLabel(cat.id, CATEGORIES, lang)}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-civic-border rounded-md bg-white focus:outline-none focus:border-civic-navy"
          >
            <option value="all">{t.all} Statuses</option>
            <option value="pending">{statusLabel("pending", lang)}</option>
            <option value="in_progress">{statusLabel("in_progress", lang)}</option>
            <option value="solved">{statusLabel("solved", lang)}</option>
          </select>

          <label className="flex items-center gap-2 px-2.5 py-1.5 text-xs border border-civic-border rounded-md bg-slate-50 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={escalatedOnly}
              onChange={(e) => setEscalatedOnly(e.target.checked)}
              className="rounded border-slate-300 text-red-700"
            />
            <span className="font-medium text-slate-700">{t.escalatedOnly}</span>
          </label>
        </div>
      </div>

      {/* Main Leaflet Map */}
      <div className="bg-white border border-civic-border rounded-lg overflow-hidden">
        <div ref={mapElRef} className="w-full h-[58vh] min-h-[380px]" />
        <div className="px-3 py-2 border-t border-civic-border bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <span>
            Showing <strong className="text-slate-900 tabular-nums">{filtered.length}</strong> of{" "}
            <span className="tabular-nums">{complaints.length}</span> Lucknow ward grievances. Click any pin for photo &amp; SLA details.
          </span>
          <span>Dark border = SLA Escalated · Larger pin = Multiple citizen reports</span>
        </div>
      </div>
    </div>
  );
}
