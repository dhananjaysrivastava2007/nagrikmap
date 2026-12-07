import { useEffect, useState } from "react";
import { Bell, Search, Clock, AlertTriangle } from "lucide-react";
import { fetchComplaints, fetchNotifications, getReporterId } from "../api";
import { CATEGORIES, STATUS_COLORS, formatSlaCountdown } from "../constants";
import { TEXT, catLabel, statusLabel } from "../i18n";

export default function MyComplaints({ lang, onSelectComplaint, onNotificationsSeen }) {
  const t = TEXT[lang];
  const [ticketInput, setTicketInput] = useState("");
  const [trackedTickets, setTrackedTickets] = useState(() => {
    const saved = JSON.parse(localStorage.getItem("nagrik_tickets") || "[]");
    return saved.length ? saved : ["LKO-1001", "LKO-1004", "LKO-1013"];
  });
  const [items, setItems] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  async function loadData(tickets = trackedTickets) {
    setLoading(true);
    setLoadError("");
    try {
      const reporterId = getReporterId();
      const [allRes, notifRes] = await Promise.all([
        fetchComplaints(),
        fetchNotifications(reporterId, tickets),
      ]);
      const mine = (allRes.complaints || []).filter(
        (c) => c.reporter_id === reporterId || tickets.includes(c.ticket_code)
      );
      setItems(mine);
      setNotifications(notifRes.notifications || []);
      onNotificationsSeen?.(notifRes.notifications?.length || 0);
    } catch (err) {
      setLoadError(err.message || "Could not load reports right now.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function handleAddTicket(e) {
    e.preventDefault();
    const code = ticketInput.trim().toUpperCase();
    if (!code) return;
    const next = trackedTickets.includes(code) ? trackedTickets : [code, ...trackedTickets];
    setTrackedTickets(next);
    localStorage.setItem("nagrik_tickets", JSON.stringify(next));
    setTicketInput("");
    loadData(next);
  }

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-civic-navy">{t.myReportsHeading}</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{t.myReportsSub}</p>
        </div>

        <form onSubmit={handleAddTicket} className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={ticketInput}
              onChange={(e) => setTicketInput(e.target.value)}
              placeholder={t.ticketLookup}
              className="pl-8 pr-3 py-1.5 text-xs border border-civic-border rounded-md bg-white w-52 focus:outline-none focus:border-civic-navy"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-1.5 rounded-md bg-civic-navy text-white text-xs font-semibold hover:bg-slate-800"
          >
            {t.trackBtn}
          </button>
        </form>
      </div>

      {/* Notifications Timeline */}
      {loadError && (
        <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {loadError}
        </div>
      )}
      <section className="bg-white border border-civic-border rounded-lg p-4">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-3">
          <Bell className="w-4 h-4 text-civic-saffron" />
          {t.notificationsTitle}
        </h2>
        {notifications.length === 0 ? (
          <p className="text-xs text-slate-500">No status updates recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
            {notifications.map((n) => (
              <div key={n.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-civic-navy">{n.ticket_code}</span>
                    <span className="text-slate-500">{n.ward}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium capitalize">
                      {statusLabel(n.new_status, lang)}
                    </span>
                  </div>
                  <p className="text-slate-700 mt-1">{n.note}</p>
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                  {new Date(n.created_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Tracked Complaints List */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3 responsive-grid-collapse">
        {loading && items.length === 0 ? (
          <div className="text-xs text-slate-500">Loading reports...</div>
        ) : items.length === 0 ? (
          <div className="text-xs text-slate-500">No tracked reports yet.</div>
        ) : (
          items.map((c) => {
            const sc = STATUS_COLORS[c.status] || STATUS_COLORS.pending;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectComplaint(c)}
                className="text-left bg-white border border-civic-border hover:border-civic-navy rounded-lg p-3.5 transition-colors space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-civic-navy">
                      {c.ticket_code}
                    </span>
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${sc.bg} ${sc.text} ${sc.border}`}>
                      {statusLabel(c.status, lang)}
                    </span>
                    {c.is_escalated && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-700 text-white inline-flex items-center gap-0.5">
                        <AlertTriangle className="w-2.5 h-2.5" />
                        {t.escalated}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500">{c.ward}</span>
                </div>

                <div className="text-sm font-semibold text-slate-900 line-clamp-1">{c.title}</div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  <span>
                    {catLabel(c.category, CATEGORIES, lang)} · {c.department}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3" />
                    {formatSlaCountdown(c.sla_remaining_seconds, c.status === "solved", lang)}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </section>
    </div>
  );
}
