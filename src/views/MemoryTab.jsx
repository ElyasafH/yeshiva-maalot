import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { api } from "../lib/api.js";
import { StatusChip, Replies, formatDateTime } from "../components/Chips.jsx";

// זיכרון ארגוני: כל ההיסטוריה של כל חדר, ולפי סוג תקלה, כדי לזהות תקלות חוזרות.
export default function MemoryTab({ session, notify }) {
  const { run } = session;
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [room, setRoom] = useState(null);
  const [category, setCategory] = useState(null);
  const [tickets, setTickets] = useState([]);

  const load = useCallback(
    async (location = null, cat = null) => {
      setLoading(true);
      try {
        const res = await run((t) => api.memory(t, location, cat));
        setRooms(res.rooms || []);
        setTickets(res.tickets || []);
      } catch (err) {
        if (err.code !== "unauthorized") notify("error", err.message);
      } finally {
        setLoading(false);
      }
    },
    [run, notify]
  );

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rooms.filter((r) => r.location.toLowerCase().includes(s)) : rooms;
  }, [rooms, q]);

  function open(r) {
    setRoom(r);
    setCategory(null);
    load(r.location, null);
  }
  function pickCategory(label) {
    const next = category === label ? null : label;
    setCategory(next);
    load(room.location, next);
  }

  if (room) {
    return (
      <div className="space-y-3">
        <button type="button" className="btn btn-soft btn-sm" onClick={() => { setRoom(null); setCategory(null); load(); }}>
          <ArrowRight className="h-4 w-4" />
          כל החדרים
        </button>
        <div className="card space-y-2 p-4">
          <h2 className="font-display text-lg font-black text-brand-900">{room.location}</h2>
          <div className="text-xs text-brand-500">{room.total} דיווחים · {room.open} פתוחים · אחרון: {formatDateTime(room.lastAt)}</div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="סינון לפי סוג תקלה">
            {room.categories.map((c) => (
              <button key={c.label} type="button" aria-pressed={category === c.label} onClick={() => pickCategory(c.label)} className={`tab ${category === c.label ? "tab-active" : "border border-brand-100"}`}>
                {c.label} <span className="text-xs opacity-75">({c.count})</span>
              </button>
            ))}
          </div>
        </div>
        {loading && tickets.length === 0 ? (
          <div className="card p-6 text-center text-sm text-brand-500">טוען...</div>
        ) : (
          tickets.map((t) => (
            <article key={t.id} className="card space-y-1.5 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip status={t.status} />
                <span className="text-sm font-semibold">{t.categoryLabel} · {t.subIssue}</span>
                <span className="mr-auto text-xs text-brand-400">{formatDateTime(t.createdAt)}</span>
              </div>
              <p className="whitespace-pre-wrap text-sm">{t.description}</p>
              {t.handledBy && <div className="text-xs text-brand-500">טופל על ידי {t.handledBy}</div>}
              <Replies replies={t.replies} />
            </article>
          ))
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-300" />
        <input type="search" className="field pr-9" placeholder="חיפוש חדר או דירה..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="חיפוש חדר" />
      </div>
      {loading && rooms.length === 0 ? (
        <div className="card p-6 text-center text-sm text-brand-500">טוען...</div>
      ) : filtered.length === 0 ? (
        <div className="card p-6 text-center text-sm text-brand-500">אין חדרים להצגה.</div>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {filtered.map((r) => (
            <li key={r.location}>
              <button type="button" onClick={() => open(r)} className="card w-full space-y-1 p-3 text-right transition hover:border-brand-300">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-brand-900">{r.location}</span>
                  <span className={`chip ${r.total >= 4 ? "bg-rose-100 text-rose-800" : "bg-brand-100 text-brand-800"}`}>{r.total} דיווחים</span>
                </div>
                <div className="text-xs text-brand-500">{r.categories.slice(0, 3).map((c) => `${c.label} (${c.count})`).join(" · ")}</div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
