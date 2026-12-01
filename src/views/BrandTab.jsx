import { useState } from "react";
import { Save } from "lucide-react";
import { api } from "../lib/api.js";
import BrandFields from "../components/BrandFields.jsx";

// מנהל הישיבה עורך את המיתוג של הישיבה שלו (לוגו וצבעים). שם וכתובת הישיבה נשארים בידי מפעיל המערכת.
export default function BrandTab({ session, yeshiva, onSaved, notify }) {
  const { run } = session;
  const initial = { logo: yeshiva.logo || null, primaryColor: yeshiva.primaryColor, accentColor: yeshiva.accentColor };
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(value) !== JSON.stringify(initial);

  async function save() {
    setSaving(true);
    try {
      const saved = await run((t) => api.saveBrand(t, { logo: value.logo, primaryColor: value.primaryColor, accentColor: value.accentColor }));
      onSaved(saved);
      notify("success", "המיתוג נשמר.");
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", `השמירה נכשלה. ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card space-y-4 p-4">
      <h2 className="font-display text-lg font-black text-brand-900">מיתוג הישיבה</h2>
      <BrandFields name={yeshiva.name} value={value} onChange={setValue} onError={(m) => notify("error", m)} />
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary" disabled={!dirty || saving} onClick={save}>
          <Save className="h-4 w-4" />
          {saving ? "שומר..." : "שמור מיתוג"}
        </button>
        <button type="button" className="btn btn-soft" disabled={!dirty || saving} onClick={() => setValue(initial)}>
          בטל שינויים
        </button>
      </div>
    </div>
  );
}
