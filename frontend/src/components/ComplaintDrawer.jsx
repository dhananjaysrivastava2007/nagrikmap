import { useEffect, useState } from "react";
import { X, ThumbsUp, Clock, Building2, MapPin, AlertTriangle, CheckCircle2 } from "lucide-react";
import { apiUrl, fetchComplaintDetail, upvoteComplaint } from "../api";
import { CATEGORIES, STATUS_COLORS, formatSlaCountdown } from "../constants";
import { TEXT, catLabel, statusLabel } from "../i18n";

export default function ComplaintDrawer({ complaint, lang, onClose, onUpdated }) {
  const [detail, setDetail] = useState(complaint);
  const [upvoting, setUpvoting] = useState(false);
  const t = TEXT[lang];

  useEffect(() => {
    setDetail(complaint);
    if (!complaint?.id) return;
    fetchComplaintDetail(complaint.id)
      .then((res) => {
        if (res.complaint) setDetail(res.complaint);
      })
      .catch(() => {});
  }, [complaint?.id, complaint?.status, complaint?.upvotes, complaint?.updated_at]);

  if (!detail) return null;

  const sc = STATUS_COLORS[detail.status] || STATUS_COLORS.pending;

  async function handleUpvote() {
    if (upvoting) return;
    setUpvoting(true);
    try {
      const res = await upvoteComplaint(detail.id);
      if (res.complaint) {
        setDetail((prev) => ({ ...prev, ...res.complaint }));
        onUpdated?.(res.complaint);
      }
    } finally {
      setUpvoting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[700] flex justify-end bg-slate-900/40" onClick={onClose}>
      <aside
        className="w-full max-w-md bg-white h-full overflow-y-auto shadow-xl border-l border-civic-border flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-white border-b border-civic-border px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-civic-navy">
              {detail.ticket_code}
            </span>
            <span className={`text-xs font-semibold px-2 py-0.5 rounded border ${sc.bg} ${sc.text} ${sc.border}`}>
              {statusLabel(detail.status, lang)}
            </span>
            {detail.is_escalated && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-red-700 text-white inline-flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                {t.escalated}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 flex-1">
          <div>
            <div className="text-xs font-medium text-civic-saffron mb-1">
              {catLabel(detail.category, CATEGORIES, lang)}
              {detail.source === "camera" && (
                <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-800 text-white text-[10px]">
                  Camera AI
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-slate-900 leading-snug">{detail.title}</h2>
            {detail.description && (
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{detail.description}</p>
            )}
            {detail.original_transcript && (
              <div className="mt-2 p-2.5 rounded-md bg-amber-50/70 border border-amber-200 text-xs text-slate-700">
                <span className="font-semibold text-amber-900">Hindi Voice Transcript: </span>
                {detail.original_transcript}
              </div>
            )}
          </div>

          {detail.photo_url && (
            <div
              className={
                detail.resolution_photo_url
                  ? "grid grid-cols-1 sm:grid-cols-2 gap-2 responsive-grid-collapse"
                  : "space-y-2"
              }
            >
              <div className="rounded-md overflow-hidden border border-civic-border bg-slate-100">
                {detail.resolution_photo_url && (
                  <div className="px-2.5 py-1 text-[11px] font-semibold bg-slate-200 text-slate-800">
                    Before (Reported)
                  </div>
                )}
                <img
                  src={apiUrl(detail.photo_url)}
                  alt={detail.title}
                  className="w-full h-44 object-cover"
                />
              </div>
              {detail.resolution_photo_url && (
                <div className="rounded-md overflow-hidden border border-emerald-200 bg-emerald-50">
                  <div className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    After (Verified)
                  </div>
                  <img
                    src={apiUrl(detail.resolution_photo_url)}
                    alt="Resolution verification"
                    className="w-full h-44 object-cover"
                  />
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 rounded-md border border-civic-border bg-slate-50">
              <div className="text-slate-500 flex items-center gap-1 mb-0.5">
                <MapPin className="w-3.5 h-3.5" />
                {t.ward}
              </div>
              <div className="font-semibold text-slate-900">{detail.ward}</div>
              <div className="text-[11px] text-slate-500 truncate">{detail.address}</div>
            </div>
            <div className="p-2.5 rounded-md border border-civic-border bg-slate-50">
              <div className="text-slate-500 flex items-center gap-1 mb-0.5">
                <Building2 className="w-3.5 h-3.5" />
                {t.department}
              </div>
              <div className="font-semibold text-slate-900">{detail.department}</div>
              <div className="text-[11px] text-slate-500 capitalize">{detail.urgency} priority</div>
            </div>
            <div className="p-2.5 rounded-md border border-civic-border bg-slate-50 col-span-2 flex items-center justify-between">
              <div>
                <div className="text-slate-500 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {t.slaRemaining}
                </div>
                <div
                  className={`font-semibold tabular-nums mt-0.5 ${
                    detail.is_escalated ? "text-red-700" : "text-slate-900"
                  }`}
                >
                  {formatSlaCountdown(detail.sla_remaining_seconds, detail.status === "solved", lang)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleUpvote}
                disabled={upvoting}
                className="px-3 py-1.5 rounded-md border border-civic-navy text-civic-navy hover:bg-civic-navy hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>{t.sameIssue}</span>
                <span className="tabular-nums font-bold">({detail.upvotes})</span>
              </button>
            </div>
          </div>

          {detail.resolution_note && (
            <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              <div className="font-semibold mb-0.5">Municipal Officer Note</div>
              <div>{detail.resolution_note}</div>
            </div>
          )}

          {Array.isArray(detail.updates) && detail.updates.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Activity Log
              </h3>
              <ol className="space-y-2 border-l-2 border-slate-200 pl-3">
                {detail.updates.map((u) => (
                  <li key={u.id} className="text-xs">
                    <div className="font-semibold text-slate-800">{u.note}</div>
                    <div className="text-[11px] text-slate-400">
                      {u.actor} · {new Date(u.created_at).toLocaleString()}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
