import { useCallback, useEffect, useState } from "react";
import { Dices, Edit3, KeyRound } from "lucide-react";
import { api } from "../lib/api.js";
import { MIN_PIN_LENGTH } from "../lib/constants.js";

const emptyForm = { name: "", role: "staff", specialty: "", pin: "", confirmPin: "" };
const validPin = (pin) => /^\d{6,12}$/.test(pin);

function randomPin() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100000 + (buf[0] % 900000)); // 6 ספרות, לא מתחיל באפס
}

export default function UsersTab({ session, notify }) {
  const { run, user: me } = session;
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null); // { id, name, role, specialty, active, newPin, confirmPin, resetPin }
  const [saving, setSaving] = useState(false);
  const [issuedPin, setIssuedPin] = useState(null); // { name, pin } — מוצג פעם אחת

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setUsers(await run((t) => api.listUsers(t)));
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    } finally {
      setLoading(false);
    }
  }, [run, notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function save(user, pin, successText, onDone) {
    setSaving(true);
    try {
      await run((t) => api.saveUser(t, user, pin));
      notify("success", successText);
      onDone();
      await load();
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    } finally {
      setSaving(false);
    }
  }

  function create(e) {
    e.preventDefault();
    if (form.name.trim().length < 2) return notify("error", "הזן שם מלא.");
    if (!validPin(form.pin)) return notify("error", `קוד ה-PIN חייב להכיל ${MIN_PIN_LENGTH} עד 12 ספרות.`);
    if (form.pin !== form.confirmPin) return notify("error", "קוד ה-PIN והאימות אינם זהים.");
    save(
      { name: form.name.trim(), role: form.role, specialty: form.specialty.trim(), active: true },
      form.pin,
      "המשתמש נוצר.",
      () => {
        setForm(emptyForm);
        setIssuedPin(null);
      }
    );
  }

  function saveEdit() {
    const f = editing;
    if (f.name.trim().length < 2) return notify("error", "הזן שם מלא.");
    if (f.resetPin) {
      if (!validPin(f.newPin)) return notify("error", `קוד ה-PIN חייב להכיל ${MIN_PIN_LENGTH} עד 12 ספרות.`);
      if (f.newPin !== f.confirmPin) return notify("error", "קוד ה-PIN והאימות אינם זהים.");
    }
    save(
      { id: f.id, name: f.name.trim(), role: f.role, specialty: f.specialty.trim(), active: f.active },
      f.resetPin ? f.newPin : null,
      f.resetPin ? "הפרטים והקוד עודכנו. המשתמש נותק מכל המכשירים." : "פרטי המשתמש עודכנו.",
      () => setEditing(null)
    );
  }

  const generate = (apply) => {
    const pin = randomPin();
    apply(pin);
    setIssuedPin(pin);
  };

  return (
    <div className="space-y-4">
      <form onSubmit={create} className="card space-y-3 p-4">
        <h2 className="font-display text-lg font-black text-brand-900">הוספת איש צוות או מנהל</h2>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <input className="field" placeholder="שם מלא" aria-label="שם מלא" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <select className="field" aria-label="הרשאה" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="staff">צוות תחזוקה</option>
            <option value="admin">מנהל מערכת</option>
          </select>
          <input className="field" placeholder="תחום / תפקיד (אופציונלי)" aria-label="תחום" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} />
          <input className="field" type="password" inputMode="numeric" autoComplete="new-password" placeholder="קוד PIN (6+ ספרות)" aria-label="קוד PIN" value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} />
          <input className="field" type="password" inputMode="numeric" autoComplete="new-password" placeholder="אימות קוד PIN" aria-label="אימות קוד PIN" value={form.confirmPin} onChange={(e) => setForm({ ...form, confirmPin: e.target.value })} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={saving} className="btn btn-primary">
            {saving ? "שומר..." : "הוסף משתמש"}
          </button>
          <button type="button" className="btn btn-soft" onClick={() => generate((pin) => setForm((f) => ({ ...f, pin, confirmPin: pin })))}>
            <Dices className="h-4 w-4" />
            צור קוד אקראי
          </button>
          {issuedPin && (
            <span className="rounded-lg bg-gold-100 px-3 py-1.5 text-sm font-bold text-brand-900">
              הקוד: <bdi className="font-mono tracking-widest">{issuedPin}</bdi> · רשום אותו עכשיו, הוא לא יוצג שוב
            </span>
          )}
        </div>
        <p className="text-xs text-brand-500">קודי PIN נשמרים בשרת כ-hash בלבד. אף אחד, כולל מנהלים, לא יכול לראות קוד קיים. אפשר רק לאפס אותו.</p>
      </form>

      {loading ? (
        <div className="card p-6 text-center text-sm text-brand-500">טוען משתמשים...</div>
      ) : (
        <div className="space-y-2.5">
          {users.map((u) => {
            const isMe = u.id === me?.id;
            const isEditing = editing?.id === u.id;
            return (
              <div key={u.id} className="card space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 font-bold">
                      <span>{u.name}</span>
                      <span className="chip bg-brand-50 text-brand-700">{u.role === "admin" ? "מנהל" : "צוות תחזוקה"}</span>
                      {isMe && <span className="chip bg-gold-100 text-brand-900">אני</span>}
                      {!u.active && <span className="chip bg-rose-100 text-rose-700">לא פעיל</span>}
                    </div>
                    <div className="mt-0.5 text-xs text-brand-500">{u.specialty || "תחזוקה"}</div>
                  </div>
                  {!isEditing && (
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => {
                        setIssuedPin(null);
                        setEditing({ ...u, specialty: u.specialty || "", newPin: "", confirmPin: "", resetPin: false });
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      עריכה
                    </button>
                  )}
                </div>

                {isEditing && (
                  <div className="space-y-3 rounded-xl bg-paper p-3">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div>
                        <label className="label">שם</label>
                        <input className="field" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                      </div>
                      <div>
                        <label className="label">הרשאה</label>
                        <select className="field" disabled={isMe} value={editing.role} onChange={(e) => setEditing({ ...editing, role: e.target.value })}>
                          <option value="staff">צוות תחזוקה</option>
                          <option value="admin">מנהל מערכת</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">תחום / תפקיד</label>
                        <input className="field" value={editing.specialty} onChange={(e) => setEditing({ ...editing, specialty: e.target.value })} />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-brand-700">
                        <input type="checkbox" disabled={isMe} checked={editing.active} onChange={(e) => setEditing({ ...editing, active: e.target.checked })} />
                        משתמש פעיל
                      </label>
                      <button type="button" className="btn btn-sm border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100" onClick={() => setEditing({ ...editing, resetPin: !editing.resetPin, newPin: "", confirmPin: "" })}>
                        <KeyRound className="h-3.5 w-3.5" />
                        {editing.resetPin ? "בטל איפוס קוד" : "אפס קוד PIN"}
                      </button>
                    </div>
                    {editing.resetPin && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <input className="field" type="password" inputMode="numeric" autoComplete="new-password" placeholder="קוד PIN חדש (6+ ספרות)" value={editing.newPin} onChange={(e) => setEditing({ ...editing, newPin: e.target.value })} />
                          <input className="field" type="password" inputMode="numeric" autoComplete="new-password" placeholder="אימות קוד חדש" value={editing.confirmPin} onChange={(e) => setEditing({ ...editing, confirmPin: e.target.value })} />
                        </div>
                        <button type="button" className="btn btn-soft btn-sm" onClick={() => generate((pin) => setEditing((f) => ({ ...f, newPin: pin, confirmPin: pin })))}>
                          <Dices className="h-3.5 w-3.5" />
                          צור קוד אקראי
                        </button>
                        {issuedPin && (
                          <span className="mr-2 rounded-lg bg-gold-100 px-3 py-1.5 text-sm font-bold text-brand-900">
                            הקוד: <bdi className="font-mono tracking-widest">{issuedPin}</bdi> · רשום אותו עכשיו
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button type="button" disabled={saving} className="btn btn-primary btn-sm" onClick={saveEdit}>
                        {saving ? "שומר..." : "שמור"}
                      </button>
                      <button type="button" className="btn btn-soft btn-sm" onClick={() => setEditing(null)}>
                        ביטול
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
