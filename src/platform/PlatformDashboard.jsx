import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy, ExternalLink, History, Inbox, Pencil, Phone, Plus, RefreshCw, X } from "lucide-react";
import { api } from "../lib/api.js";
import { LogoBox } from "../components/BrandMark.jsx";
import { formatDateTime } from "../components/Chips.jsx";
import YeshivaEditor from "./YeshivaEditor.jsx";
import PlatformSecurity from "./PlatformSecurity.jsx";
import PlatformHealth from "./PlatformHealth.jsx";

const ACTION_LABELS = {
  platform_login: "כניסת מפעיל",
  yeshiva_created: "נוצרה ישיבה",
  yeshiva_updated: "עודכנה ישיבה",
  admin_pin_reset: "אופס קוד מנהל",
  brand_saved: "עודכן מיתוג",
  buildings_saved: "נשמרו מתחמים",
  user_created: "נוצר משתמש",
  user_updated: "עודכן משתמש",
  user_updated_pin_reset: "אופס קוד משתמש",
  ticket_deleted: "נמחקה קריאה",
  features_saved: "עודכנו יכולות",
  totp_enabled: "הופעל אימות דו-שלבי",
  totp_disabled: "כובה אימות דו-שלבי",
};

export default function PlatformDashboard({ session, notify }) {
  const { run } = session;
  const [yeshivas, setYeshivas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // null | "new" | yeshiva
  const [created, setCreated] = useState(null); // { yeshiva, adminPin, adminName }
  const [audit, setAudit] = useState(null);
  const [requests, setRequests] = useState([]);
  const [fromRequest, setFromRequest] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setYeshivas(await run((t) => api.platformListYeshivas(t)));
      setRequests(await run((t) => api.platformListRequests(t)).catch(() => []));
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    } finally {
      setLoading(false);
    }
  }, [run, notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleAudit() {
    if (audit) return setAudit(null);
    try {
      setAudit(await run((t) => api.platformAudit(t, 100)));
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    }
  }

  const totals = useMemo(
    () => ({
      yeshivas: yeshivas.length,
      open: yeshivas.reduce((n, y) => n + y.openTickets, 0),
      progress: yeshivas.reduce((n, y) => n + y.inProgressTickets, 0),
    }),
    [yeshivas]
  );

  const urlFor = (y) => `${window.location.origin}/y/${y.id}`;
  async function copy(y) {
    try {
      await navigator.clipboard.writeText(urlFor(y));
      notify("success", "הקישור הועתק.");
    } catch {
      notify("error", "לא ניתן להעתיק אוטומטית.");
    }
  }

  async function setRequest(id, status) {
    try {
      await run((t) => api.platformSetRequest(t, id, status));
      setRequests((l) => l.map((r) => (r.id === id ? { ...r, status } : r)));
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    }
  }

  function onSaved(saved, creds) {
    setEditing(null);
    if (creds && fromRequest) {
      setRequest(fromRequest, "handled");
      setFromRequest(null);
    }
    if (creds) setCreated({ yeshiva: saved, ...creds });
    else notify("success", "הישיבה עודכנה.");
    load();
  }

  return (
    <div className="space-y-4">
      <PlatformSecurity session={session} notify={notify} />
      <div className="grid grid-cols-3 gap-3">
        <Stat label="ישיבות" value={totals.yeshivas} />
        <Stat label="קריאות פתוחות" value={totals.open} />
        <Stat label="בטיפול" value={totals.progress} />
      </div>

      {requests.some((r) => r.status === "new") && (
        <section className="card space-y-3 border-gold-300 p-4" aria-label="בקשות הצטרפות">
          <h2 className="flex items-center gap-2 text-sm font-bold text-brand-900">
            <Inbox className="h-4 w-4" />
            בקשות הצטרפות חדשות ({requests.filter((r) => r.status === "new").length})
          </h2>
          <ul className="divide-y divide-brand-100">
            {requests.filter((r) => r.status === "new").map((r) => (
              <li key={r.id} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-bold text-brand-900">{r.yeshivaName}</span>
                  {r.city && <span className="text-xs text-brand-500">{r.city}</span>}
                  <span className="mr-auto text-xs text-brand-400">{formatDateTime(r.createdAt)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-brand-700">
                  <span>{r.contactName}</span>
                  <bdi dir="ltr" className="font-mono">{r.phone}</bdi>
                  {r.email && <bdi dir="ltr" className="font-mono">{r.email}</bdi>}
                </div>
                {r.message && <p className="rounded-lg bg-paper p-2 text-sm text-brand-700">{r.message}</p>}
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => { setFromRequest(r.id); setEditing({ __new: true, name: r.yeshivaName }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                    <Plus className="h-3.5 w-3.5" />צור ישיבה מהבקשה
                  </button>
                  <a className="btn btn-soft btn-sm" href={`tel:${r.phone}`}><Phone className="h-3.5 w-3.5" />התקשר</a>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => setRequest(r.id, "handled")}><Check className="h-3.5 w-3.5" />טופל</button>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => setRequest(r.id, "dismissed")}><X className="h-3.5 w-3.5" />התעלם</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {requests.some((r) => r.status === "spam") && (
        <details className="card p-4">
          <summary className="cursor-pointer text-sm font-bold text-brand-800">
            בקשות חשודות בהסגר ({requests.filter((r) => r.status === "spam").length}). לא נמחקו, אולי יש שם בקשה אמיתית
          </summary>
          <ul className="mt-3 divide-y divide-brand-100">
            {requests.filter((r) => r.status === "spam").map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="font-semibold">{r.yeshivaName}</span>
                <span className="text-brand-600">{r.contactName}</span>
                <bdi dir="ltr" className="font-mono text-xs">{r.phone}</bdi>
                <span className="mr-auto flex gap-1.5">
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => setRequest(r.id, "new")}>זו בקשה אמיתית</button>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => setRequest(r.id, "dismissed")}>מחק</button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {created && (
        <div role="status" className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
          <div className="font-bold">הישיבה "{created.yeshiva.name}" נוצרה. רשום את הפרטים עכשיו, הקוד לא יוצג שוב:</div>
          <div>
            כתובת: <bdi dir="ltr" className="font-mono">{urlFor(created.yeshiva)}</bdi>
          </div>
          <div>
            כניסת מנהל ({created.adminName}): הקישור + <bdi dir="ltr" className="font-mono">#staff</bdi>, קוד <bdi dir="ltr" className="font-mono font-bold tracking-widest">{created.adminPin}</bdi>
          </div>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => setCreated(null)}>
            רשמתי, סגור
          </button>
        </div>
      )}

      {editing ? (
        <YeshivaEditor key={editing === "new" || editing.__new ? `new-${fromRequest || ""}` : editing.id} yeshiva={editing === "new" || editing.__new ? null : editing} initialName={editing.__new ? editing.name : ""} session={session} onSaved={onSaved} onClose={() => { setEditing(null); setFromRequest(null); }} notify={notify} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-display text-2xl font-black text-brand-900">הישיבות שלך</h1>
          <div className="flex gap-2">
            <button type="button" className="btn btn-soft btn-sm" onClick={load}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              רענן
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" />
              ישיבה חדשה
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {yeshivas.map((y) => (
          <article key={y.id} className={`card space-y-3 p-4 ${y.active ? "" : "opacity-75"}`}>
            <div className="flex items-start gap-3">
              <LogoBox logo={y.logo} name={y.name} size={52} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate font-display text-lg font-black text-brand-900">{y.name}</h2>
                  <span className={`chip ${y.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}>{y.active ? "פעילה" : "מושבתת"}</span>
                </div>
                <div dir="ltr" className="truncate text-left text-xs text-brand-400">/y/{y.id}</div>
              </div>
              <div className="flex shrink-0 gap-1" aria-hidden="true">
                <span className="h-5 w-5 rounded-full border border-brand-100" style={{ background: y.primaryColor }} />
                <span className="h-5 w-5 rounded-full border border-brand-100" style={{ background: y.accentColor }} />
              </div>
            </div>

            <dl className="grid grid-cols-4 gap-2 text-center">
              <Mini label="פתוחות" value={y.openTickets} hot={y.openTickets > 0} />
              <Mini label="בטיפול" value={y.inProgressTickets} />
              <Mini label="סה״כ" value={y.totalTickets} />
              <Mini label="צוות" value={y.staff} />
            </dl>
            <div className="text-xs text-brand-500">
              {y.lastTicketAt ? `דיווח אחרון: ${formatDateTime(y.lastTicketAt)}` : "עדיין לא התקבלו דיווחים"} · {y.buildings} מתחמים
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setEditing(y)}>
                <Pencil className="h-3.5 w-3.5" />
                עריכה
              </button>
              <a className="btn btn-soft btn-sm" href={urlFor(y)} target="_blank" rel="noreferrer">
                <ExternalLink className="h-3.5 w-3.5" />
                פתח אתר
              </a>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => copy(y)}>
                <Copy className="h-3.5 w-3.5" />
                העתק קישור
              </button>
            </div>
          </article>
        ))}
      </div>
      {!loading && yeshivas.length === 0 && <div className="card p-8 text-center text-sm text-brand-500">אין ישיבות עדיין. צור את הראשונה.</div>}

      <div>
        <button type="button" className="btn btn-soft btn-sm" onClick={toggleAudit}>
          <History className="h-4 w-4" />
          {audit ? "הסתר יומן פעולות" : "יומן פעולות"}
        </button>
        {audit && (
          <div className="card mt-2 overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-brand-100 text-brand-500">
                <tr>
                  <th className="p-2 font-semibold">זמן</th>
                  <th className="p-2 font-semibold">ישיבה</th>
                  <th className="p-2 font-semibold">מבצע</th>
                  <th className="p-2 font-semibold">פעולה</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((a, i) => (
                  <tr key={i} className="border-b border-brand-50 last:border-0">
                    <td className="whitespace-nowrap p-2">{formatDateTime(a.at)}</td>
                    <td className="p-2">{a.yeshivaId || "-"}</td>
                    <td className="p-2">{a.actor}</td>
                    <td className="p-2">{ACTION_LABELS[a.action] || a.action}</td>
                  </tr>
                ))}
                {audit.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-4 text-center text-brand-400">
                      אין פעולות.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <PlatformHealth session={session} />
      <p className="text-xs text-brand-400">לפרטיות התלמידים: מרכז הבקרה מציג מספרים בלבד, ולא את תוכן הדיווחים או פרטי המדווחים.</p>
    </div>
  );
}

const Stat = ({ label, value }) => (
  <div className="card p-4 text-center">
    <div className="font-display text-3xl font-black text-brand-900">{value}</div>
    <div className="mt-0.5 text-xs font-semibold text-brand-500">{label}</div>
  </div>
);
const Mini = ({ label, value, hot }) => (
  <div className={`rounded-lg py-1.5 ${hot ? "bg-gold-100/70" : "bg-paper"}`}>
    <dd className="text-lg font-black text-brand-900">{value}</dd>
    <dt className="text-[11px] text-brand-500">{label}</dt>
  </div>
);
