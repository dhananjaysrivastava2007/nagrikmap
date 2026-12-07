import { useEffect, useState } from "react";
import { Award, Clock, AlertTriangle, CheckCircle2 } from "lucide-react";
import { fetchTransparency } from "../api";
import { TEXT } from "../i18n";

export default function TransparencyBoard({ lang }) {
  const t = TEXT[lang];
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchTransparency()
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  if (loading && !data) {
    return <div className="max-w-6xl mx-auto px-4 py-8 text-sm text-slate-500">Loading transparency metrics...</div>;
  }

  const summary = data?.summary || {};
  const wards = data?.wards || [];
  const departments = data?.departments || [];

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      <div>
        <h1 className="text-lg sm:text-xl font-bold text-civic-navy">{t.boardHeading}</h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{t.boardSub}</p>
      </div>

      {/* City-wide KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-civic-border rounded-lg p-3.5">
          <div className="text-xs text-slate-500">{t.totalIssues}</div>
          <div className="text-2xl font-bold text-civic-navy tabular-nums mt-1">{summary.total ?? 0}</div>
        </div>
        <div className="bg-white border border-civic-border rounded-lg p-3.5">
          <div className="text-xs text-slate-500 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            {t.solvedRate}
          </div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {summary.solved_pct ?? 0}%
          </div>
        </div>
        <div className="bg-white border border-civic-border rounded-lg p-3.5">
          <div className="text-xs text-slate-500 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-slate-600" />
            {t.avgTime}
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {summary.avg_resolution_hours ?? 0}h
          </div>
        </div>
        <div className="bg-white border border-civic-border rounded-lg p-3.5">
          <div className="text-xs text-slate-500 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
            {t.activeEscalated}
          </div>
          <div className="text-2xl font-bold text-red-700 tabular-nums mt-1">
            {summary.escalated ?? 0}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 responsive-grid-collapse">
        {/* Ward Accountability Table */}
        <div className="lg:col-span-2 bg-white border border-civic-border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-civic-border flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-civic-saffron" />
              Lucknow Ward Rankings
            </h2>
            <span className="text-[11px] text-slate-500">Ranked by % Solved</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-civic-border">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">#</th>
                  <th className="py-2.5 px-3 font-semibold">Ward</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Solved</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Avg Time</th>
                  <th className="py-2.5 px-3 font-semibold text-right">SLA Missed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {wards.map((w, idx) => (
                  <tr key={w.ward} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{w.ward}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{w.total}</td>
                    <td className="py-2.5 px-3 text-right">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-semibold tabular-nums ${
                          w.solved_pct >= 50
                            ? "bg-emerald-50 text-emerald-700"
                            : w.solved_pct > 0
                            ? "bg-amber-50 text-amber-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {w.solved_pct}%
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                      {w.avg_resolution_hours !== null ? `${w.avg_resolution_hours}h` : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {w.escalated > 0 ? (
                        <span className="text-red-700 font-bold">{w.escalated}</span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Department Load Breakdown */}
        <div className="bg-white border border-civic-border rounded-lg p-4 space-y-3 h-fit">
          <h2 className="text-sm font-bold text-slate-900">Department Workload</h2>
          <div className="space-y-3">
            {departments.map((d) => {
              const pct = d.total ? Math.round((d.solved / d.total) * 100) : 0;
              return (
                <div key={d.department} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">{d.department}</span>
                    <span className="text-slate-500 tabular-nums">
                      {d.solved}/{d.total} solved ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-civic-navy rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
