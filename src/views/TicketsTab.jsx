import { useCallback, useEffect, useMemo, useState } from "react";
import { Camera, Download, MessageCircle, Phone, Printer, RefreshCw, Search, Send, ShieldAlert, Trash2, UserRound } from "lucide-react";
import { api } from "../lib/api.js";
import { POLL_INTERVAL_MS, STATUS_LABELS, URGENCY_LABELS } from "../lib/constants.js";
import { downloadBlob, toCsv } from "../lib/csv.js";
import { StatusChip, UrgencyChip, Replies, formatDateTime } from "../components/Chips.jsx";

const FILTERS = [
  ["active", "פתוחות"],
  ["open", "ממתינות"],
  ["in_progress", "בטיפול"],
  ["resolved", "נסגרו"],
  ["hazard", "מפגעי בטיחות"],
  ["mine", "אצלי"],
  ["all", "הכל"],
];

export default function TicketsTab({ session, yeshiva, buildings, notify }) {
  const { run, isAdmin } = session; // run יציב בין רינדורים; האובייקט session לא
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshError, setRefreshError] = useState("");
  const [filter, setFilter] = useState("active");
  const [buildingFilter, setBuildingFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [staff, setStaff] = useState([]);
  const myId = session.user?.id;

  useEffect(() => {
    run((t) => api.listStaff(t)).then(setStaff).catch(() => {});
  }, [run]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        setTickets(await run((t) => api.listTickets(t)));
        setRefreshError("");
      } catch (err) {
        if (err.code !== "unauthorized") setRefreshError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [run]
  );

  // רענון אוטומטי כשהלשונית גלויה, כדי שצוות יראה דיווחים חדשים בלי ללחוץ "רענן"
  useEffect(() => {
    load();
    const tick = () => document.visibilityState === "visible" && load(true);
    const id = setInterval(tick, POLL_INTERVAL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);

  const counts = useMemo(() => {
    const c = { open: 0, in_progress: 0, resolved: 0, hazard: 0, mine: 0 };
    tickets.forEach((t) => {
      if (c[t.status] !== undefined) c[t.status] += 1;
      if (t.hazard && t.status !== "resolved") c.hazard += 1;
      if (t.assignedTo === myId && t.status !== "resolved") c.mine += 1;
    });
    return { ...c, active: c.open + c.in_progress, all: tickets.length };
  }, [tickets, myId]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tickets.filter((t) => {
      if (filter === "hazard") {
        if (!t.hazard || t.status === "resolved") return false;
      } else if (filter === "mine") {
        if (t.assignedTo !== myId || t.status === "resolved") return false;
      } else if (filter === "active" ? t.status === "resolved" : filter !== "all" && t.status !== filter) return false;
      if (buildingFilter !== "all" && t.buildingId !== buildingFilter) return false;
      if (!q) return true;
      return [t.locationSummary, t.categoryLabel, t.subIssue, t.description, t.reporterName, t.reporterPhone]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [tickets, filter, buildingFilter, query, myId]);

  async function update(ticket, patch, successText) {
    setBusyId(ticket.id);
    try {
      const updated = await run((t) => api.updateTicket(t, ticket.id, patch));
      setTickets((prev) => prev.map((x) => (x.id === ticket.id ? updated : x)));
      if (patch.reply) setDrafts((d) => ({ ...d, [ticket.id]: "" }));
      notify("success", successText);
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(ticket) {
    if (!window.confirm(`למחוק לצמיתות את הקריאה "${ticket.locationSummary}"?`)) return;
    setBusyId(ticket.id);
    try {
      await run((t) => api.deleteTicket(t, ticket.id));
      setTickets((prev) => prev.filter((x) => x.id !== ticket.id));
      notify("success", "הקריאה נמחקה.");
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    } finally {
      setBusyId(null);
    }
  }

  function exportCsv() {
    const headers = ["תאריך", "מיקום", "מפגע", "אחראי", "זמן תגובה (דק׳)", "זמן טיפול (דק׳)", "תחום", "פירוט", "דחיפות", "סטטוס", "תיאור", "מדווח", "טלפון", "תגובה אחרונה"];
    const rows = visible.map((t) => [
      formatDateTime(t.createdAt),
      t.locationSummary,
      t.hazard ? "כן" : "",
      t.assignedName || "",
      minutesBetween(t.createdAt, t.firstResponseAt) ?? "",
      minutesBetween(t.createdAt, t.resolvedAt) ?? "",
      t.categoryLabel,
      t.subIssue,
      URGENCY_LABELS[t.urgency] || t.urgency,
      STATUS_LABELS[t.status] || t.status,
      t.description,
      t.reporterName,
      t.reporterPhone,
      t.replies?.length ? t.replies[t.replies.length - 1].text : "",
    ]);
    const blob = new Blob([toCsv(headers, rows)], { type: "text/csv;charset=utf-8" });
    downloadBlob(`${yeshiva?.id || "tickets"}-tickets-${new Date().toISOString().slice(0, 10)}.csv`, blob);
  }

  return (
    <div className="space-y-4">
      <div className="card no-print space-y-3 p-4">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="סינון לפי סטטוס">
          {FILTERS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={`tab ${filter === id ? "tab-active" : "border border-brand-100"}`}
            >
              {label} <span className="text-xs opacity-75">({counts[id]})</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-300" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="חיפוש: דירה, תקלה, מדווח, טלפון..."
              className="field pr-9"
              aria-label="חיפוש בקריאות"
            />
          </div>
          <select
            value={buildingFilter}
            onChange={(e) => setBuildingFilter(e.target.value)}
            className="field w-auto"
            aria-label="סינון לפי מתחם"
          >
            <option value="all">כל המתחמים</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => load()} className="btn btn-soft btn-sm" title="רענן">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            רענן
          </button>
          <button type="button" onClick={exportCsv} className="btn btn-soft btn-sm" disabled={!visible.length}>
            <Download className="h-4 w-4" />
            CSV
          </button>
          <button type="button" onClick={() => window.print()} className="btn btn-primary btn-sm" disabled={!visible.length}>
            <Printer className="h-4 w-4" />
            הדפס
          </button>
        </div>
        {refreshError && <p className="text-xs font-medium text-rose-700">הרענון האחרון נכשל: {refreshError}</p>}
      </div>

      <div className="print-only mb-3">
        <h1 className="font-display text-2xl font-black">קריאות תחזוקה — {yeshiva?.name}</h1>
        <p className="text-sm">
          {new Date().toLocaleDateString("he-IL")} · {visible.length} קריאות
        </p>
      </div>

      {loading && tickets.length === 0 ? (
        <div className="card p-8 text-center text-sm text-brand-500">טוען קריאות...</div>
      ) : visible.length === 0 ? (
        <div className="card p-8 text-center text-sm text-brand-500">אין קריאות התואמות לסינון.</div>
      ) : (
        <div className="space-y-3">
          {visible.map((t) => {
            const busy = busyId === t.id;
            const draft = drafts[t.id] || "";
            return (
              <article key={t.id} className="ticket-row card space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold">{t.locationSummary}</h3>
                      <StatusChip status={t.status} />
                      <UrgencyChip urgency={t.urgency} />
                      {t.hazard && <span className="chip bg-rose-600 text-white"><ShieldAlert className="h-3.5 w-3.5" />מפגע בטיחותי</span>}
                      {t.source === "scheduled" && <span className="chip bg-brand-100 text-brand-800">משימה מתוזמנת</span>}
                      {t.assignedName && <span className="chip bg-gold-100 text-brand-900"><UserRound className="h-3.5 w-3.5" />{t.assignedName}</span>}
                      {t.feedback && <span className="chip bg-emerald-100 text-emerald-800">דירוג {t.feedback.rating}/5</span>}
                    </div>
                    <div className="text-xs text-brand-500">
                      {t.categoryLabel} · {t.subIssue} · {t.reporterName}
                      {t.reporterPhone && (
                        <>
                          {" "}
                          (<a href={`tel:${t.reporterPhone}`} className="underline">{t.reporterPhone}</a>)
                        </>
                      )}{" "}
                      · {formatDateTime(t.createdAt)}
                    </div>
                  </div>

                  <div className="no-print flex flex-wrap items-center gap-1.5">
                    {t.status === "open" && (
                      <button type="button" disabled={busy} onClick={() => update(t, { status: "in_progress" }, "הקריאה הועברה לטיפול.")} className="btn btn-sm border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100">
                        העבר לטיפול
                      </button>
                    )}
                    {t.status !== "resolved" ? (
                      <button type="button" disabled={busy} onClick={() => update(t, { status: "resolved" }, "הקריאה נסגרה.")} className="btn btn-sm bg-emerald-600 text-white hover:bg-emerald-700">
                        סגירת פנייה
                      </button>
                    ) : (
                      <button type="button" disabled={busy} onClick={() => update(t, { status: "open" }, "הקריאה נפתחה מחדש.")} className="btn btn-soft btn-sm">
                        פתח מחדש
                      </button>
                    )}
                    {isAdmin && (
                      <button type="button" disabled={busy} onClick={() => remove(t)} className="btn btn-danger btn-sm" aria-label="מחק קריאה" title="מחק קריאה (ספאם / כפילות)">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="whitespace-pre-wrap rounded-xl border border-brand-100 bg-paper p-3 text-sm">{t.description}</p>
                {t.feedback?.comment && <p className="rounded-lg bg-emerald-50 p-2 text-xs text-emerald-900">משוב המדווח: {t.feedback.comment}</p>}
                {t.hasPhoto && <PhotoViewer ticketId={t.id} run={run} />}
                <Replies replies={t.replies} />
                <TicketMeta t={t} />

                <div className="no-print flex flex-wrap items-center gap-1.5">
                  {t.reporterPhone && (
                    <>
                      <a className="btn btn-soft btn-sm" href={`tel:${t.reporterPhone}`}><Phone className="h-3.5 w-3.5" />התקשר למדווח</a>
                      <a className="btn btn-soft btn-sm" target="_blank" rel="noreferrer" href={whatsappLink(t.reporterPhone, t.locationSummary)}><MessageCircle className="h-3.5 w-3.5" />וואטסאפ</a>
                    </>
                  )}
                  <select
                    className="field w-auto py-1.5 text-xs"
                    aria-label="העברה לאיש צוות"
                    disabled={busy}
                    value={t.assignedTo || ""}
                    onChange={(e) => update(t, { assign: e.target.value }, e.target.value ? "הקריאה הועברה." : "האחראי הוסר.")}
                  >
                    <option value="">ללא אחראי</option>
                    {staff.map((m) => (
                      <option key={m.id} value={m.id}>{m.id === myId ? `${m.name} (אני)` : m.name}</option>
                    ))}
                  </select>
                  <button type="button" disabled={busy} onClick={() => update(t, { hazard: !t.hazard }, t.hazard ? "סימון המפגע הוסר." : "הקריאה סומנה כמפגע בטיחותי.")} className={`btn btn-sm ${t.hazard ? "btn-danger" : "btn-soft"}`}>
                    <ShieldAlert className="h-3.5 w-3.5" />{t.hazard ? "בטל סימון מפגע" : "סמן כמפגע"}
                  </button>
                </div>

                <div className="no-print flex items-center gap-2">
                  <input
                    type="text"
                    value={draft}
                    maxLength={1000}
                    onChange={(e) => setDrafts((d) => ({ ...d, [t.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && draft.trim() && !busy) {
                        e.preventDefault();
                        update(t, { reply: draft.trim() }, "התגובה נשלחה.");
                      }
                    }}
                    placeholder="כתוב תגובה או עדכון לתלמיד..."
                    className="field"
                    aria-label="תגובה לקריאה"
                  />
                  <button
                    type="button"
                    disabled={busy || !draft.trim()}
                    onClick={() => update(t, { reply: draft.trim() }, "התגובה נשלחה.")}
                    className="btn btn-primary shrink-0 px-3"
                    aria-label="שלח תגובה"
                    title="שלח תגובה"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

const minutesBetween = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)) : null);

export const fmtMinutes = (m) => {
  if (m == null) return "—";
  if (m < 60) return `${m} דק׳`;
  if (m < 60 * 48) return `${Math.round((m / 60) * 10) / 10} שע׳`;
  return `${Math.round((m / 1440) * 10) / 10} ימים`;
};

function whatsappLink(phone, location) {
  const d = String(phone).replace(/\D/g, "");
  const intl = d.startsWith("972") ? d : `972${d.replace(/^0/, "")}`;
  return `https://wa.me/${intl}?text=${encodeURIComponent(`שלום, לגבי הדיווח שלך על תקלה (${location})`)}`;
}

const HISTORY_LABELS = { "status:open": "נפתחה מחדש", "status:in_progress": "עברה לטיפול", "status:resolved": "נסגרה", "hazard:on": "סומנה כמפגע", "hazard:off": "סימון המפגע הוסר", "assign:none": "הוסר אחראי" };
const historyText = (h) => HISTORY_LABELS[h.action] || (h.action.startsWith("assign:") ? `הועברה ל${h.action.slice(7)}` : h.action);

function TicketMeta({ t }) {
  const bits = [];
  const fr = minutesBetween(t.createdAt, t.firstResponseAt);
  const hd = minutesBetween(t.createdAt, t.resolvedAt);
  if (fr != null) bits.push(`זמן תגובה: ${fmtMinutes(fr)}`);
  if (hd != null) bits.push(`זמן טיפול: ${fmtMinutes(hd)}`);
  const hist = t.history || [];
  if (!bits.length && !hist.length) return null;
  return (
    <details className="text-xs text-brand-600">
      <summary className="cursor-pointer font-semibold">{bits.join(" · ") || "היסטוריית טיפול"}</summary>
      <ul className="mt-1 space-y-0.5 pr-4">
        {hist.map((h, i) => (
          <li key={i}>{formatDateTime(h.at)} · {h.by}: {historyText(h)}</li>
        ))}
      </ul>
    </details>
  );
}

function PhotoViewer({ ticketId, run }) {
  const [src, setSrc] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function load() {
    setBusy(true);
    setErr("");
    try {
      setSrc(await run((t) => api.getPhoto(t, ticketId)));
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (src) return <img src={src} alt="תמונה מצורפת לדיווח" className="max-h-72 rounded-xl border border-brand-100" />;
  return (
    <div className="no-print">
      <button type="button" className="btn btn-soft btn-sm" disabled={busy} onClick={load}><Camera className="h-3.5 w-3.5" />{busy ? "טוען..." : "הצג תמונה"}</button>
      {err && <span className="mr-2 text-xs text-rose-700">{err}</span>}
    </div>
  );
}
