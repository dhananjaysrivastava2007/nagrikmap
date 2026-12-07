import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, ArrowLeft } from "lucide-react";
import { fetchComplaints, fetchNotifications, getReporterId } from "./api";
import Header from "./components/Header";
import MapView from "./components/MapView";
import ReportForm from "./components/ReportForm";
import MyComplaints from "./components/MyComplaints";
import TransparencyBoard from "./components/TransparencyBoard";
import AdminDashboard from "./components/AdminDashboard";
import ComplaintDrawer from "./components/ComplaintDrawer";

function isAdminPath() {
  if (typeof window === "undefined") return false;
  return window.location.pathname.replace(/\/+$/, "") === "/admin";
}

export default function App() {
  const [adminMode, setAdminMode] = useState(isAdminPath);
  const [activeTab, setActiveTab] = useState("map");
  const [lang, setLang] = useState("en");
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const onPop = () => setAdminMode(isAdminPath());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function navigateTo(path) {
    if (window.location.pathname !== path) {
      window.history.pushState({}, "", path);
    }
    setAdminMode(path.replace(/\/+$/, "") === "/admin");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchComplaints();
      setComplaints(res.complaints || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadComplaints();
    const saved = JSON.parse(localStorage.getItem("nagrik_tickets") || "[]");
    const tickets = saved.length ? saved : ["LKO-1001", "LKO-1004", "LKO-1013"];
    fetchNotifications(getReporterId(), tickets)
      .then((res) => setUnreadCount((res.notifications || []).length))
      .catch(() => {});
  }, [loadComplaints]);

  function handleComplaintMutated(updated) {
    if (!updated) {
      loadComplaints();
      return;
    }
    setComplaints((prev) => {
      const idx = prev.findIndex((c) => c.id === updated.id);
      if (idx === -1) return [updated, ...prev];
      const next = [...prev];
      next[idx] = { ...next[idx], ...updated };
      return next;
    });
    setSelected((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
  }

  if (adminMode) {
    return (
      <div className="min-h-screen flex flex-col bg-civic-surface">
        <header className="sticky top-0 z-[500] bg-civic-navy text-white border-b border-slate-800">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-md bg-white/10 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
              </span>
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-bold leading-tight truncate">
                  Nagrik Map · Municipal Control Room
                </div>
                <div className="hidden sm:block text-[11px] text-slate-300 leading-tight truncate">
                  Lucknow Municipal Corporation — Internal Ward Operations
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="inline-flex rounded-md border border-white/20 bg-white/10 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`px-2 py-1 rounded ${lang === "en" ? "bg-white text-civic-navy" : "text-slate-200"}`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang("hi")}
                  className={`px-2 py-1 rounded ${lang === "hi" ? "bg-white text-civic-navy" : "text-slate-200"}`}
                >
                  हिं
                </button>
              </div>
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo("/");
                }}
                className="px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Citizen Portal</span>
              </a>
            </div>
          </div>
        </header>

        <main className="flex-1">
          <AdminDashboard
            lang={lang}
            complaints={complaints}
            onUpdated={handleComplaintMutated}
            onSelectComplaint={setSelected}
          />
        </main>

        <ComplaintDrawer
          complaint={selected}
          lang={lang}
          onClose={() => setSelected(null)}
          onUpdated={handleComplaintMutated}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col pb-16 md:pb-0">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        lang={lang}
        onLangToggle={setLang}
        unreadCount={unreadCount}
      />

      <main className="flex-1">
        {activeTab === "map" && (
          <MapView
            complaints={complaints}
            lang={lang}
            loading={loading}
            onSelectComplaint={setSelected}
            onRefresh={loadComplaints}
          />
        )}

        {activeTab === "report" && (
          <ReportForm
            lang={lang}
            onSubmitted={(c) => {
              handleComplaintMutated(c);
            }}
          />
        )}

        {activeTab === "mine" && (
          <MyComplaints
            lang={lang}
            onSelectComplaint={setSelected}
            onNotificationsSeen={(count) => setUnreadCount(count)}
          />
        )}

        {activeTab === "board" && <TransparencyBoard lang={lang} />}
      </main>

      <footer className="border-t border-civic-border bg-white py-3 px-4 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>Nagrik Map · Lucknow Smart Civic Infrastructure</span>
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              navigateTo("/admin");
            }}
            className="text-slate-600 hover:text-civic-navy font-medium inline-flex items-center gap-1"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Municipal Officer Portal
          </a>
        </div>
      </footer>

      <ComplaintDrawer
        complaint={selected}
        lang={lang}
        onClose={() => setSelected(null)}
        onUpdated={handleComplaintMutated}
      />
    </div>
  );
}
