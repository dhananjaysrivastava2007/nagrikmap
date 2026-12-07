import { MapPin, PlusCircle, ClipboardList, BarChart3 } from "lucide-react";
import { TEXT } from "../i18n";

export default function Header({ activeTab, onTabChange, lang, onLangToggle, unreadCount }) {
  const t = TEXT[lang];

  const navItems = [
    { id: "map", label: t.navMap, icon: MapPin },
    { id: "report", label: t.navReport, icon: PlusCircle },
    { id: "mine", label: t.navMine, icon: ClipboardList, badge: unreadCount },
    { id: "board", label: t.navBoard, icon: BarChart3 },
  ];

  return (
    <>
      <header className="sticky top-0 z-[500] bg-white border-b border-civic-border">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onTabChange("map")}
            className="flex items-center gap-2.5 text-left min-w-0"
          >
            <span className="w-8 h-8 rounded-md bg-civic-navy text-white flex items-center justify-center shrink-0">
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z" />
                <circle cx="12" cy="11" r="2.2" fill="currentColor" stroke="none" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block text-sm sm:text-base font-bold text-civic-navy leading-tight truncate">
                {t.brandTitle}
              </span>
              <span className="hidden sm:block text-[11px] text-slate-500 leading-tight truncate">
                {t.brandSub}
              </span>
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    active
                      ? "bg-civic-navy text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.badge > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] bg-civic-saffron text-white tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-md border border-civic-border bg-slate-50 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => onLangToggle("en")}
                className={`px-2 py-1 rounded transition-colors ${
                  lang === "en" ? "bg-white text-civic-navy shadow-sm" : "text-slate-500"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onLangToggle("hi")}
                className={`px-2 py-1 rounded transition-colors ${
                  lang === "hi" ? "bg-white text-civic-navy shadow-sm" : "text-slate-500"
                }`}
              >
                हिं
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile bottom tab bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-[500] bg-white border-t border-civic-border flex items-center justify-around h-14 px-1"
        aria-label="Mobile Navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`relative flex flex-col items-center justify-center flex-1 py-1 text-[10px] font-medium ${
                active ? "text-civic-navy font-semibold" : "text-slate-500"
              }`}
            >
              <Icon className={`w-4 h-4 mb-0.5 ${active ? "text-civic-saffron" : ""}`} />
              <span className="truncate max-w-[66px]">{item.label}</span>
              {item.badge > 0 && (
                <span className="absolute top-1 right-3 w-2 h-2 rounded-full bg-civic-saffron" />
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
}
