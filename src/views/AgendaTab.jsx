import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, RefreshCw, ShieldAlert } from "lucide-react";
import { api } from "../lib/api.js";
import { UrgencyChip, formatDateTime } from "../components/Chips.jsx";

const ORDER = { high: 0, medium: 1, low: 2 };
const dayLabel = (iso, i) => {
  const d = new Date(`${iso}T12:00:00`);
  const name = d.toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "numeric" });
  return i === 0 ? `מחר · ${name}` : name;
};

// "היום שאחרי": מה מחכה לצוות מחר: קריאות פתוחות (מפגעים ראשונים) + משימות מתוזמנות לשבוע הקרוב.
export default function AgendaTab({ session, notify }) {
  const { run, user } = session;
  const [agenda, setAgenda] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, t] = await Promise.all([run((tk) => api.agenda(tk, null, 7)), run((tk) => api.listTickets(tk))]);
      setAgenda(a);
      setTickets(t);
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    } finally {
      setLoading(false);
    }
  }, [run, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const mine = useMemo(
    () =>
      tickets
        .filter((t) => t.status !== "resolved" && (!t.assignedTo || t.assignedTo === user?.id))
        .sort((a, b) => Number(b.hazard) - Number(a.hazard) || ORDER[a.urgency] - ORDER[b.urgency] || new Date(a.createdAt) - new Date(b.createdAt)),
    [tickets, user]
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-black text-brand-900">היערכות ליום העבודה</h2>
        <button type="button" className="btn btn-soft btn-sm" onClick={load}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          רענן
        </button>
      </div>

      <section className="card space-y-2 p-4">
        <h3 className="text-sm font-bold text-brand-900">קריאות פתוחות שלי ושל כולם ({mine.length})</h3>
        {mine.length === 0 ? (
          <p className="text-sm text-brand-500">אין קריאות פתוחות. כל הכבוד.</p>
        ) : (
          <ul className="divide-y divide-brand-100">
            {mine.slice(0, 40).map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                {t.hazard && <ShieldAlert className="h-4 w-4 text-rose-600" aria-label="מפגע בטיחותי" />}
                <span className="font-semibold">{t.locationSummary}</span>
                <span className="text-brand-600">{t.categoryLabel}</span>
                <UrgencyChip urgency={t.urgency} />
                {t.assignedTo ? <span className="chip bg-gold-100 text-brand-900">אצלי</span> : <span className="chip bg-slate-100 text-slate-700">ללא אחראי</span>}
                <span className="mr-auto text-xs text-brand-400">{formatDateTime(t.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-brand-900"><CalendarClock className="h-4 w-4" />משימות מתוזמנות לשבוע הקרוב</h3>
        {agenda.map((d, i) => (
          <div key={d.date} className="card p-3">
            <div className="mb-1 text-xs font-bold text-brand-600">{dayLabel(d.date, i)}</div>
            {d.tasks.length === 0 ? (
              <p className="text-xs text-brand-400">אין משימות מתוזמנות.</p>
            ) : (
              <ul className="space-y-1">
                {d.tasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold">{t.title}</span>
                    {t.location && <span className="text-brand-600">· {t.location}</span>}
                    {t.assignedName && <span className="chip bg-gold-100 text-brand-900">{t.assignedName}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
