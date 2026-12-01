import { useCallback, useEffect, useState } from "react";
import { Clock, RefreshCw, ShieldAlert, Star, Timer, Wrench } from "lucide-react";
import { api } from "../lib/api.js";
import { fmtMinutes } from "./TicketsTab.jsx";

const PERIODS = [
  [7, "7 ימים"],
  [30, "30 יום"],
  [90, "90 יום"],
  [365, "שנה"],
];

export default function DashboardTab({ session, notify }) {
  const { run } = session;
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setStats(await run((t) => api.stats(t, days)));
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    } finally {
      setLoading(false);
    }
  }, [run, days, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const maxCat = Math.max(1, ...(stats?.byCategory || []).map((c) => c.count));
  const maxRoom = Math.max(1, ...(stats?.topRooms || []).map((c) => c.count));
  const maxDay = Math.max(1, ...(stats?.perDay || []).map((c) => c.count));

  return (
    <div className="space-y-4">
      <div className="card no-print flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="טווח זמן">
          {PERIODS.map(([d, label]) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={`tab ${days === d ? "tab-active" : "border border-brand-100"}`}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-soft btn-sm" onClick={load}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          רענן
        </button>
      </div>

      {!stats ? (
        <div className="card p-8 text-center text-sm text-brand-500">{loading ? "טוען מדדים..." : "אין נתונים."}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Kpi icon={Wrench} label="דיווחים בתקופה" value={stats.total} sub={`${stats.resolved} נסגרו`} />
            <Kpi icon={Clock} label="פתוחות כרגע" value={stats.open + stats.inProgress} sub={`${stats.open} ממתינות · ${stats.inProgress} בטיפול`} />
            <Kpi icon={ShieldAlert} label="מפגעי בטיחות" value={stats.openHazards} sub={`${stats.hazards} בתקופה`} hot={stats.openHazards > 0} />
            <Kpi icon={Timer} label="זמן תגובה ממוצע" value={fmtMinutes(stats.avgFirstResponseMin)} sub="עד הטיפול הראשון" />
            <Kpi icon={Timer} label="זמן טיפול ממוצע" value={fmtMinutes(stats.avgHandlingMin)} sub="עד סגירת הקריאה" />
            <Kpi icon={Star} label="שביעות רצון" value={stats.avgRating ? `${stats.avgRating}/5` : "—"} sub={`${stats.ratingCount} משובים`} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Panel title="סוגי תקלות">
              <Bars rows={stats.byCategory.map((c) => [c.label, c.count])} max={maxCat} empty="אין דיווחים." />
            </Panel>
            <Panel title="חדרים בעייתיים (הכי הרבה דיווחים)">
              <Bars rows={stats.topRooms.map((r) => [r.location, r.count, r.open ? `${r.open} פתוחות` : ""])} max={maxRoom} empty="אין דיווחים." />
            </Panel>
            <Panel title="דיווחים לפי יום">
              {stats.perDay.length === 0 ? (
                <p className="text-sm text-brand-500">אין דיווחים.</p>
              ) : (
                <div className="flex h-28 items-end gap-1" role="img" aria-label="דיווחים לפי יום">
                  {stats.perDay.map((d) => (
                    <div key={d.day} className="flex-1 rounded-t bg-brand-600" style={{ height: `${Math.max(6, (d.count / maxDay) * 100)}%` }} title={`${d.day}: ${d.count}`} />
                  ))}
                </div>
              )}
            </Panel>
            <Panel title="קריאות שנסגרו לפי איש צוות">
              <Bars rows={stats.byStaff.map((s) => [s.name, s.handled])} max={Math.max(1, ...stats.byStaff.map((s) => s.handled))} empty="עדיין אין קריאות שנסגרו." />
            </Panel>
          </div>
          <p className="text-xs text-brand-400">המדדים מתייחסים לדיווחים מהישיבה בלבד; משימות מתוזמנות לא נספרות כדיווחי תקלה.</p>
        </>
      )}
    </div>
  );
}

const Kpi = ({ icon: Icon, label, value, sub, hot }) => (
  <div className={`card space-y-1 p-4 ${hot ? "border-rose-300 bg-rose-50" : ""}`}>
    <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-500"><Icon className="h-4 w-4" />{label}</div>
    <div className="font-display text-2xl font-black text-brand-900">{value}</div>
    <div className="text-xs text-brand-500">{sub}</div>
  </div>
);

const Panel = ({ title, children }) => (
  <section className="card space-y-3 p-4">
    <h3 className="text-sm font-bold text-brand-900">{title}</h3>
    {children}
  </section>
);

function Bars({ rows, max, empty }) {
  if (!rows.length) return <p className="text-sm text-brand-500">{empty}</p>;
  return (
    <ul className="space-y-2">
      {rows.map(([label, count, note]) => (
        <li key={label}>
          <div className="flex justify-between gap-2 text-xs">
            <span className="truncate font-medium text-brand-800">{label}</span>
            <span className="shrink-0 text-brand-500">{count}{note ? ` · ${note}` : ""}</span>
          </div>
          <div className="mt-0.5 h-2 rounded-full bg-brand-50"><div className="h-2 rounded-full bg-brand-600" style={{ width: `${(count / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
