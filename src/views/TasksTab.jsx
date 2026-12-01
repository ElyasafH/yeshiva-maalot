import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "../lib/api.js";
import { CATEGORIES } from "../lib/categories.jsx";
import { URGENCY_LABELS } from "../lib/constants.js";

const DAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
const REC_LABELS = { daily: "כל יום", weekly: "בימים קבועים בשבוע", monthly: "פעם בחודש", interval: "כל כמה ימים" };

const blank = () => ({
  title: "", description: "", location: "", categoryId: "other", urgency: "medium",
  recurrence: { type: "weekly", weekdays: [0], dayOfMonth: 1, everyDays: 7 },
  startDate: new Date().toISOString().slice(0, 10), endDate: "", assignedTo: "", active: true,
});

export function describeRecurrence(r) {
  if (r.type === "daily") return "כל יום";
  if (r.type === "weekly") return `בימי ${(r.weekdays || []).slice().sort().map((d) => DAYS[d]).join(", ")}`;
  if (r.type === "monthly") return `ב-${r.dayOfMonth} לחודש`;
  return `כל ${r.everyDays} ימים`;
}

export default function TasksTab({ session, notify }) {
  const { run } = session;
  const [tasks, setTasks] = useState([]);
  const [staff, setStaff] = useState([]);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [t, s] = await Promise.all([run((tk) => api.listTasks(tk)), run((tk) => api.listStaff(tk))]);
      setTasks(t);
      setStaff(s);
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    } finally {
      setLoading(false);
    }
  }, [run, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setRec = (patch) => setForm((f) => ({ ...f, recurrence: { ...f.recurrence, ...patch } }));

  async function save(e) {
    e.preventDefault();
    if (form.title.trim().length < 2) return notify("error", "הזן שם משימה.");
    if (form.recurrence.type === "weekly" && !form.recurrence.weekdays.length) return notify("error", "בחר לפחות יום אחד בשבוע.");
    setBusy(true);
    try {
      await run((t) => api.saveTask(t, { ...form, endDate: form.endDate || null, assignedTo: form.assignedTo || null }));
      notify("success", "המשימה נשמרה. קריאות ייווצרו אוטומטית בימים הרלוונטיים.");
      setForm(null);
      await load();
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(t) {
    if (!window.confirm(`למחוק את המשימה "${t.title}"? קריאות שכבר נוצרו ממנה יישארו.`)) return;
    try {
      await run((tk) => api.deleteTask(tk, t.id));
      setTasks((l) => l.filter((x) => x.id !== t.id));
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    }
  }

  async function toggle(t) {
    try {
      await run((tk) => api.saveTask(tk, { ...t, endDate: t.endDate || null, active: !t.active }));
      await load();
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-black text-brand-900">משימות חוזרות</h2>
        {!form && (
          <button type="button" className="btn btn-primary" onClick={() => setForm(blank())}>
            <Plus className="h-4 w-4" />
            משימה חדשה
          </button>
        )}
      </div>
      <p className="text-sm text-brand-600">למשל: בדיקת דוד שמש כל יום ראשון, ניקוי מסננים פעם בחודש. ביום המתאים נפתחת קריאה אוטומטית ומופיעה ברשימת הקריאות.</p>

      {form && (
        <form onSubmit={save} className="card space-y-4 p-4">
          <h3 className="font-bold text-brand-900">{form.id ? "עריכת משימה" : "משימה חדשה"}</h3>
          <div>
            <label className="label" htmlFor="t-title">שם המשימה *</label>
            <input id="t-title" className="field" maxLength={80} value={form.title} onChange={(e) => set({ title: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="t-loc">מיקום (חופשי)</label>
              <input id="t-loc" className="field" maxLength={120} value={form.location} onChange={(e) => set({ location: e.target.value })} placeholder="למשל: גג בניין ראשי" />
            </div>
            <div>
              <label className="label" htmlFor="t-cat">תחום</label>
              <select id="t-cat" className="field" value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="t-urg">דחיפות</label>
              <select id="t-urg" className="field" value={form.urgency} onChange={(e) => set({ urgency: e.target.value })}>
                {Object.entries(URGENCY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="t-asg">אחראי</label>
              <select id="t-asg" className="field" value={form.assignedTo || ""} onChange={(e) => set({ assignedTo: e.target.value })}>
                <option value="">ללא אחראי</option>
                {staff.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="t-desc">פירוט (אופציונלי)</label>
            <textarea id="t-desc" rows={2} className="field" maxLength={500} value={form.description} onChange={(e) => set({ description: e.target.value })} />
          </div>

          <fieldset className="space-y-3 rounded-xl border border-brand-100 p-3">
            <legend className="px-1 text-sm font-bold">תדירות</legend>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(REC_LABELS).map(([k, v]) => (
                <button key={k} type="button" aria-pressed={form.recurrence.type === k} onClick={() => setRec({ type: k })} className={`tab ${form.recurrence.type === k ? "tab-active" : "border border-brand-100"}`}>{v}</button>
              ))}
            </div>
            {form.recurrence.type === "weekly" && (
              <div className="flex gap-1.5" role="group" aria-label="ימים בשבוע">
                {DAYS.map((d, i) => {
                  const on = form.recurrence.weekdays.includes(i);
                  return (
                    <button key={i} type="button" aria-pressed={on} onClick={() => setRec({ weekdays: on ? form.recurrence.weekdays.filter((x) => x !== i) : [...form.recurrence.weekdays, i] })} className={`h-10 w-10 rounded-full border text-sm font-bold ${on ? "border-brand-700 bg-brand-700 text-white" : "border-brand-100 bg-white"}`}>{d}</button>
                  );
                })}
              </div>
            )}
            {form.recurrence.type === "monthly" && (
              <div><label className="label" htmlFor="t-dom">יום בחודש (1–31; בחודש קצר יותר: היום האחרון)</label><input id="t-dom" type="number" min={1} max={31} className="field w-28" value={form.recurrence.dayOfMonth} onChange={(e) => setRec({ dayOfMonth: Number(e.target.value) })} /></div>
            )}
            {form.recurrence.type === "interval" && (
              <div><label className="label" htmlFor="t-ev">כל כמה ימים</label><input id="t-ev" type="number" min={1} max={365} className="field w-28" value={form.recurrence.everyDays} onChange={(e) => setRec({ everyDays: Number(e.target.value) })} /></div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label" htmlFor="t-sd">מתחיל בתאריך</label><input id="t-sd" type="date" className="field" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} /></div>
              <div><label className="label" htmlFor="t-ed">מסתיים (אופציונלי)</label><input id="t-ed" type="date" className="field" value={form.endDate || ""} onChange={(e) => set({ endDate: e.target.value })} /></div>
            </div>
          </fieldset>

          <div className="flex gap-2">
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "שומר..." : "שמור משימה"}</button>
            <button type="button" className="btn btn-soft" onClick={() => setForm(null)}>ביטול</button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="card p-6 text-center text-sm text-brand-500">טוען...</div>
      ) : tasks.length === 0 && !form ? (
        <div className="card p-8 text-center text-sm text-brand-500">אין משימות חוזרות עדיין.</div>
      ) : (
        <ul className="space-y-2">
          {tasks.map((t) => (
            <li key={t.id} className={`card flex flex-wrap items-center gap-2 p-3 ${t.active ? "" : "opacity-60"}`}>
              <div className="min-w-0 flex-1">
                <div className="font-bold text-brand-900">{t.title}</div>
                <div className="text-xs text-brand-500">
                  {describeRecurrence(t.recurrence)}{t.location ? ` · ${t.location}` : ""}{t.assignedName ? ` · ${t.assignedName}` : ""}
                </div>
              </div>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => toggle(t)}>{t.active ? "השהה" : "הפעל"}</button>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setForm({ ...blank(), ...t, endDate: t.endDate || "", assignedTo: t.assignedTo || "" })} aria-label="ערוך"><Pencil className="h-3.5 w-3.5" /></button>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(t)} aria-label="מחק"><Trash2 className="h-3.5 w-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
