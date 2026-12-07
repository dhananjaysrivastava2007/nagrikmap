import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Camera, Mic, MicOff, Sparkles, Crosshair, CheckCircle2, GitMerge } from "lucide-react";
import {
  classifyVoiceText,
  createComplaint,
  detectPhotoIssue,
  getReporterId,
} from "../api";
import { CATEGORIES, LUCKNOW_CENTER, LUCKNOW_WARDS } from "../constants";
import { TEXT, catLabel } from "../i18n";

export default function ReportForm({ lang, onSubmitted }) {
  const t = TEXT[lang];
  const miniMapElRef = useRef(null);
  const miniMapRef = useRef(null);
  const pinMarkerRef = useRef(null);
  const recognitionRef = useRef(null);
  const photoInputRef = useRef(null);

  function snapNearestWard(targetLat, targetLng) {
    let best = LUCKNOW_WARDS[0].name;
    let bestDist = Infinity;
    for (const w of LUCKNOW_WARDS) {
      const d = (w.lat - targetLat) ** 2 + (w.lng - targetLng) ** 2;
      if (d < bestDist) {
        bestDist = d;
        best = w.name;
      }
    }
    setWard(best);
  }

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [transcript, setTranscript] = useState("");
  const [category, setCategory] = useState("pothole");
  const [urgency, setUrgency] = useState("medium");
  const [ward, setWard] = useState("Hazratganj");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState(LUCKNOW_CENTER[0]);
  const [lng, setLng] = useState(LUCKNOW_CENTER[1]);

  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [visionHint, setVisionHint] = useState(null);
  const [detecting, setDetecting] = useState(false);

  const [listening, setListening] = useState(false);
  const [classifying, setClassifying] = useState(false);
  const [aiSource, setAiSource] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const speechSupported =
    typeof window !== "undefined" &&
    ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);

  useEffect(() => {
    if (!miniMapElRef.current || miniMapRef.current) return;
    const map = L.map(miniMapElRef.current, {
      center: [lat, lng],
      zoom: 13,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
    }).addTo(map);

    const marker = L.circleMarker([lat, lng], {
      radius: 9,
      color: "#13294B",
      weight: 3,
      fillColor: "#C2410C",
      fillOpacity: 0.95,
    }).addTo(map);

    map.on("click", (e) => {
      const nextLat = Number(e.latlng.lat.toFixed(6));
      const nextLng = Number(e.latlng.lng.toFixed(6));
      setLat(nextLat);
      setLng(nextLng);
      snapNearestWard(nextLat, nextLng);
    });

    miniMapRef.current = map;
    pinMarkerRef.current = marker;

    return () => {
      map.remove();
      miniMapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (pinMarkerRef.current && miniMapRef.current) {
      pinMarkerRef.current.setLatLng([lat, lng]);
    }
  }, [lat, lng]);

  function handleWardSelect(wardName) {
    setWard(wardName);
    const match = LUCKNOW_WARDS.find((w) => w.name === wardName);
    if (match) {
      setLat(match.lat);
      setLng(match.lng);
      if (miniMapRef.current) {
        miniMapRef.current.setView([match.lat, match.lng], 14);
      }
    }
  }

  function handleUseGps() {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setLat(nextLat);
        setLng(nextLng);
        snapNearestWard(nextLat, nextLng);
        if (miniMapRef.current) {
          miniMapRef.current.setView([nextLat, nextLng], 15);
        }
      },
      () => {
        setError("Could not read GPS location. Tap directly on the map instead.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async function handlePhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setVisionHint(null);
    setDetecting(true);
    try {
      const data = await detectPhotoIssue(file);
      setVisionHint(data);
    } catch {
      // Ignore detection failure so manual selection always works
    } finally {
      setDetecting(false);
    }
  }

  function toggleVoiceMic() {
    if (!speechSupported) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = "hi-IN";
    rec.interimResults = true;
    rec.continuous = false;

    rec.onresult = (event) => {
      let combined = "";
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript + " ";
      }
      setTranscript(combined.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function handleClassifyVoice() {
    const textToAnalyze = transcript.trim() || description.trim();
    if (!textToAnalyze) return;
    setClassifying(true);
    setError("");
    try {
      const res = await classifyVoiceText(textToAnalyze);
      if (res.category) setCategory(res.category);
      if (res.urgency) setUrgency(res.urgency);
      if (res.summary_en) {
        setTitle(res.summary_en);
        if (!description.trim()) setDescription(res.summary_en);
      }
      setAiSource(res.source || "ai");
    } catch (err) {
      setError(err.message);
    } finally {
      setClassifying(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setResult(null);

    if (!title.trim() && !description.trim() && !transcript.trim()) {
      setError("Please add a short title, description, or Hindi voice transcript.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("title", title.trim() || description.trim().slice(0, 72));
      fd.append("description", description.trim() || transcript.trim());
      if (transcript.trim()) fd.append("original_transcript", transcript.trim());
      fd.append("category", category);
      fd.append("urgency", urgency);
      fd.append("ward", ward);
      fd.append("address", address.trim() || `Near ${ward}, Lucknow`);
      fd.append("lat", String(lat));
      fd.append("lng", String(lng));
      fd.append("reporter_id", getReporterId());
      fd.append("source", transcript.trim() ? "voice" : "citizen");

      if (visionHint) {
        fd.append("ai_detected_category", visionHint.suggested_category);
        fd.append("ai_confidence", String(visionHint.confidence));
      }
      if (photoFile) {
        fd.append("photo", photoFile);
      }

      const res = await createComplaint(fd);
      setResult(res);

      // Persist ticket locally for My Reports tracking
      if (res.complaint?.ticket_code) {
        const saved = JSON.parse(localStorage.getItem("nagrik_tickets") || "[]");
        if (!saved.includes(res.complaint.ticket_code)) {
          localStorage.setItem("nagrik_tickets", JSON.stringify([res.complaint.ticket_code, ...saved]));
        }
      }

      onSubmitted?.(res.complaint);
      setTitle("");
      setDescription("");
      setTranscript("");
      setAddress("");
      setPhotoFile(null);
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setPhotoPreview("");
      if (photoInputRef.current) photoInputRef.current.value = "";
      setVisionHint(null);
    } catch (err) {
      setError(err.message || "Failed to submit complaint");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-5">
      <div className="mb-4">
        <h1 className="text-lg sm:text-xl font-bold text-civic-navy">{t.reportHeading}</h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{t.reportSub}</p>
      </div>

      {result && (
        <div
          className={`mb-4 p-3.5 rounded-lg border flex items-start gap-2.5 text-sm ${
            result.merged
              ? "bg-amber-50 border-amber-300 text-amber-950"
              : "bg-emerald-50 border-emerald-300 text-emerald-950"
          }`}
        >
          {result.merged ? (
            <GitMerge className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="font-bold">{result.message}</div>
            <div className="text-xs mt-0.5 opacity-85">
              Department: <strong>{result.complaint?.department}</strong> · Ticket:{" "}
              <span className="font-mono font-semibold">{result.complaint?.ticket_code}</span> · Upvotes:{" "}
              <strong>{result.complaint?.upvotes}</strong>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Hindi Voice + AI Classification Card */}
        <div className="bg-white border border-civic-border rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Mic className="w-4 h-4 text-civic-saffron" />
              {t.voiceTitle}
            </h2>
            <div className="flex items-center gap-2">
              {speechSupported && (
                <button
                  type="button"
                  onClick={toggleVoiceMic}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 ${
                    listening
                      ? "bg-red-600 text-white"
                      : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                  }`}
                >
                  {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {listening ? t.voiceStop : t.voiceStart}
                </button>
              )}
              <button
                type="button"
                onClick={handleClassifyVoice}
                disabled={classifying || (!transcript.trim() && !description.trim())}
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-civic-navy text-white hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {classifying ? "Analyzing..." : t.voiceAnalyze}
              </button>
            </div>
          </div>

          <textarea
            rows={2}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="उदाहरण: हमारे मोहल्ले गोमती नगर में मुख्य सड़क पर बहुत बड़ा गड्ढा है..."
            className="w-full px-3 py-2 text-sm border border-civic-border rounded-md focus:outline-none focus:border-civic-navy"
          />
          {!speechSupported && (
            <p className="text-[11px] text-slate-500">{t.voiceUnsupported}</p>
          )}
          {aiSource && (
            <p className="text-[11px] text-emerald-700 font-medium">
              Auto-classified ({aiSource}): Category &amp; Urgency updated below.
            </p>
          )}
        </div>

        {/* Photo Upload & Vision Detection + Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 responsive-grid-collapse">
          <div className="bg-white border border-civic-border rounded-lg p-4 space-y-3">
            <label className="block text-sm font-bold text-slate-900">{t.photoLabel}</label>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-lg p-4 cursor-pointer hover:border-civic-navy bg-slate-50 text-center">
              <Camera className="w-6 h-6 text-slate-500 mb-1.5" />
              <span className="text-xs text-slate-600">{t.photoHint}</span>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
              />
            </label>

            {photoPreview && (
              <img
                src={photoPreview}
                alt="Preview"
                className="w-full h-40 object-cover rounded-md border border-civic-border"
              />
            )}

            {detecting && (
              <div className="text-xs text-slate-500">Scanning photo for civic issue...</div>
            )}

            {visionHint && (
              <div className="p-2.5 rounded-md bg-slate-50 border border-civic-border flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">
                    Detected: {catLabel(visionHint.suggested_category, CATEGORIES, lang)}
                  </span>
                  <span className="ml-1.5 text-slate-500 tabular-nums">
                    ({Math.round(visionHint.confidence * 100)}% · {visionHint.detector_mode})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCategory(visionHint.suggested_category)}
                  className="px-2.5 py-1 rounded bg-civic-navy text-white font-semibold shrink-0"
                >
                  Apply
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.titleLabel}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.titlePlaceholder}
                className="w-full px-3 py-2 text-sm border border-civic-border rounded-md focus:outline-none focus:border-civic-navy"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.descLabel}
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.descPlaceholder}
                className="w-full px-3 py-2 text-sm border border-civic-border rounded-md focus:outline-none focus:border-civic-navy"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-civic-border rounded-md bg-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {catLabel(c.id, CATEGORIES, lang)} ({c.department})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.urgency}
                </label>
                <select
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-civic-border rounded-md bg-white"
                >
                  <option value="low">{t.urgencyLow}</option>
                  <option value="medium">{t.urgencyMedium}</option>
                  <option value="high">{t.urgencyHigh}</option>
                </select>
              </div>
            </div>
          </div>

          {/* Location Picker */}
          <div className="bg-white border border-civic-border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-bold text-slate-900">{t.locationLabel}</label>
              <button
                type="button"
                onClick={handleUseGps}
                className="px-2.5 py-1.5 rounded-md border border-civic-border text-xs font-semibold text-civic-navy hover:bg-slate-50 inline-flex items-center gap-1"
              >
                <Crosshair className="w-3.5 h-3.5" />
                {t.useGps}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.ward}
                </label>
                <select
                  value={ward}
                  onChange={(e) => handleWardSelect(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-civic-border rounded-md bg-white"
                >
                  {LUCKNOW_WARDS.map((w) => (
                    <option key={w.name} value={w.name}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Landmark / Street
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Near crossing / gate"
                  className="w-full px-2.5 py-2 text-xs border border-civic-border rounded-md"
                />
              </div>
            </div>

            <div
              ref={miniMapElRef}
              className="w-full h-56 rounded-md border border-civic-border overflow-hidden"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
              <span>Tap map to move pin</span>
              <span>
                {lat}, {lng}
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-md bg-civic-navy text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting ? t.submitting : t.submitComplaint}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
