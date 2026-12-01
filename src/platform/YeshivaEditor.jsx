import { useEffect, useState } from "react";
import { Dices, KeyRound, Save, X } from "lucide-react";
import { api } from "../lib/api.js";
import BrandFields from "../components/BrandFields.jsx";
import { DEFAULT_ACCENT, DEFAULT_PRIMARY } from "../lib/theme.js";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,29}$/;
const RESERVED = ["platform", "admin", "api", "assets", "logos", "y", "www", "app", "bedek", "static", "login"];

export function randomPin() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100000 + (buf[0] % 900000));
}

export default function YeshivaEditor({ yeshiva, initialName = "", session, onSaved, onClose, notify }) {
  const creating = !yeshiva;
  const [form, setForm] = useState(() => ({
    id: yeshiva?.id || "",
    name: yeshiva?.name || initialName,
    active: yeshiva?.active ?? true,
    photos: yeshiva?.features?.photos === true,
    logo: yeshiva?.logo || null,
    primaryColor: yeshiva?.primaryColor || DEFAULT_PRIMARY,
    accentColor: yeshiva?.accentColor || DEFAULT_ACCENT,
    adminName: "",
    adminPin: "",
  }));
  const [saving, setSaving] = useState(false);
  const [admins, setAdmins] = useState([]);
  const [reset, setReset] = useState({}); // userId -> pin
  const { run } = session;

  useEffect(() => {
    if (creating) return undefined;
    let cancelled = false;
    run((t) => api.platformListAdmins(t, yeshiva.id))
      .then((list) => !cancelled && setAdmins(list))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [creating, yeshiva?.id, run]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  async function save() {
    const id = form.id.trim().toLowerCase();
    if (creating) {
      if (!SLUG_RE.test(id) || RESERVED.includes(id)) return notify("error", "כתובת הישיבה: 2 עד 30 תווים באנגלית קטנה, ספרות ומקף. לא מילה שמורה.");
      if (form.adminName.trim().length < 2) return notify("error", "הזן שם למנהל הישיבה.");
      if (!/^\d{6,12}$/.test(form.adminPin)) return notify("error", "קוד המנהל חייב להכיל 6 עד 12 ספרות.");
    }
    if (form.name.trim().length < 2) return notify("error", "הזן שם לישיבה.");

    const payload = {
      id,
      name: form.name.trim(),
      active: form.active,
      logo: form.logo,
      primaryColor: form.primaryColor,
      accentColor: form.accentColor,
      ...(creating ? { adminName: form.adminName.trim(), adminPin: form.adminPin } : {}),
    };
    setSaving(true);
    try {
      let saved = await run((t) => api.platformSaveYeshiva(t, payload));
      if (creating ? form.photos : form.photos !== (yeshiva?.features?.photos === true)) {
        saved = await run((t) => api.platformSetFeatures(t, saved.id, { photos: form.photos }));
      }
      onSaved(saved, creating ? { adminPin: form.adminPin, adminName: form.adminName.trim() } : null);
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", `השמירה נכשלה. ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function resetPin(userId) {
    const pin = reset[userId] || "";
    if (!/^\d{6,12}$/.test(pin)) return notify("error", "הקוד חייב להכיל 6 עד 12 ספרות.");
    try {
      await run((t) => api.platformResetAdminPin(t, yeshiva.id, userId, pin));
      notify("success", `הקוד אופס: ${pin}. רשום אותו עכשיו, הוא לא יוצג שוב. המנהל נותק מכל המכשירים.`);
      setReset((r) => ({ ...r, [userId]: "" }));
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    }
  }

  return (
    <section className="card space-y-5 p-5" aria-label={creating ? "ישיבה חדשה" : `עריכת ${yeshiva.name}`}>
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-black text-brand-900">{creating ? "ישיבה חדשה" : `עריכת ${yeshiva.name}`}</h2>
        <button type="button" className="btn btn-soft btn-sm" onClick={onClose} aria-label="סגור">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="y-name" className="label">
            שם הישיבה
          </label>
          <input id="y-name" className="field" maxLength={60} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="ישיבת ..." />
        </div>
        <div>
          <label htmlFor="y-slug" className="label">
            כתובת (באנגלית, לא ניתנת לשינוי אחרי יצירה)
          </label>
          <input id="y-slug" dir="ltr" className="field text-left" disabled={!creating} maxLength={30} value={form.id} onChange={(e) => set({ id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} placeholder="maalot" />
          {form.id && <p dir="ltr" className="mt-1 text-left text-xs text-brand-400">{`${window.location.origin}/y/${form.id}`}</p>}
        </div>
      </div>

      <BrandFields name={form.name} value={form} onChange={(v) => set(v)} onError={(m) => notify("error", m)} />

      <label className="flex cursor-pointer items-start gap-2 text-sm font-semibold text-brand-800">
        <input type="checkbox" className="mt-1" checked={form.photos} onChange={(e) => set({ photos: e.target.checked })} />
        <span>
          אפשר צירוף תמונה בדיווח
          <span className="block text-xs font-normal text-brand-500">התמונה נדחסת בדפדפן ומוגבלת ל-300KB. מומלץ להפעיל רק אחרי שהישיבה אישרה מדיניות פרטיות לתמונות של קטינים.</span>
        </span>
      </label>

      {!creating && (
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-brand-800">
          <input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} />
          ישיבה פעילה (כשמכבים: הטופס והכניסה נחסמים והצוות מנותק. הנתונים נשמרים)
        </label>
      )}

      {creating && (
        <div className="space-y-2 rounded-xl border border-brand-100 bg-paper p-3">
          <div className="text-sm font-bold text-brand-900">מנהל הישיבה הראשון</div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <input className="field" placeholder="שם המנהל" aria-label="שם המנהל" value={form.adminName} onChange={(e) => set({ adminName: e.target.value })} />
            <div className="flex gap-2">
              <input className="field" inputMode="numeric" dir="ltr" placeholder="קוד כניסה (6+ ספרות)" aria-label="קוד כניסה למנהל" value={form.adminPin} onChange={(e) => set({ adminPin: e.target.value.replace(/\D/g, "") })} />
              <button type="button" className="btn btn-soft shrink-0" onClick={() => set({ adminPin: randomPin() })} title="צור קוד אקראי" aria-label="צור קוד אקראי">
                <Dices className="h-4 w-4" />
              </button>
            </div>
          </div>
          <p className="text-xs text-brand-500">הקוד נשמר מוצפן ולא יוצג שוב. אחרי היצירה תוצג לך הכתובת והקוד פעם אחת.</p>
        </div>
      )}

      {!creating && admins.length > 0 && (
        <div className="space-y-2 rounded-xl border border-brand-100 bg-paper p-3">
          <div className="text-sm font-bold text-brand-900">מנהלי הישיבה: איפוס קוד</div>
          {admins.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-[8rem] text-sm font-semibold">
                {a.name}
                {!a.active && <span className="chip mr-1.5 bg-rose-100 text-rose-700">לא פעיל</span>}
              </span>
              <input className="field w-44" inputMode="numeric" dir="ltr" placeholder="קוד חדש (6+ ספרות)" aria-label={`קוד חדש עבור ${a.name}`} value={reset[a.id] || ""} onChange={(e) => setReset((r) => ({ ...r, [a.id]: e.target.value.replace(/\D/g, "") }))} />
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setReset((r) => ({ ...r, [a.id]: randomPin() }))}>
                <Dices className="h-3.5 w-3.5" />
              </button>
              <button type="button" className="btn btn-sm border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100" onClick={() => resetPin(a.id)}>
                <KeyRound className="h-3.5 w-3.5" />
                אפס קוד
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <button type="button" className="btn btn-primary" disabled={saving} onClick={save}>
          <Save className="h-4 w-4" />
          {saving ? "שומר..." : creating ? "צור ישיבה" : "שמור שינויים"}
        </button>
        <button type="button" className="btn btn-soft" onClick={onClose}>
          ביטול
        </button>
      </div>
    </section>
  );
}
