import { useRef, useState } from "react";
import { ImagePlus, RotateCcw, Trash2 } from "lucide-react";
import BrandMark from "./BrandMark.jsx";
import { DEFAULT_ACCENT, DEFAULT_PRIMARY, themeVars } from "../lib/theme.js";
import { fileToLogoDataUri } from "../lib/image.js";

// עורך מיתוג משותף (מפעיל וגם מנהל ישיבה): לוגו, צבע ראשי, צבע הדגשה, ותצוגה מקדימה חיה.
export default function BrandFields({ name, value, onChange, onError }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const { logo = null, primaryColor = DEFAULT_PRIMARY, accentColor = DEFAULT_ACCENT } = value;

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      onChange({ ...value, logo: await fileToLogoDataUri(file) });
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-4">
        <div>
          <span className="label">לוגו</span>
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={pick} aria-label="העלאת לוגו" />
            <button type="button" className="btn btn-soft btn-sm" disabled={busy} onClick={() => fileRef.current?.click()}>
              <ImagePlus className="h-4 w-4" />
              {busy ? "מעבד..." : logo ? "החלף לוגו" : "העלה לוגו"}
            </button>
            {logo && (
              <button type="button" className="btn btn-danger btn-sm" onClick={() => onChange({ ...value, logo: null })}>
                <Trash2 className="h-3.5 w-3.5" />
                הסר
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-brand-500">PNG, JPG או WEBP. הלוגו מוקטן אוטומטית. רקע שקוף נשמר ב-PNG.</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <ColorField label="צבע ראשי" value={primaryColor} onChange={(c) => onChange({ ...value, primaryColor: c })} />
          <ColorField label="צבע הדגשה" value={accentColor} onChange={(c) => onChange({ ...value, accentColor: c })} />
        </div>
        <button
          type="button"
          className="btn btn-soft btn-sm"
          onClick={() => onChange({ ...value, primaryColor: DEFAULT_PRIMARY, accentColor: DEFAULT_ACCENT })}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          צבעי בדק הבית
        </button>
      </div>

      <div>
        <span className="label">תצוגה מקדימה</span>
        <div style={themeVars(primaryColor, accentColor)} className="overflow-hidden rounded-xl border border-brand-100 bg-white">
          <div className="bg-brand-900 px-3 py-3">
            <BrandMark yeshiva={{ name: name || "שם הישיבה", logo }} onDark />
          </div>
          <div className="h-1 bg-gold-400" />
          <div className="flex flex-wrap gap-2 p-3">
            <span className="btn btn-primary btn-sm">שלח דיווח</span>
            <span className="btn btn-gold btn-sm">הדגשה</span>
            <span className="chip bg-brand-100 text-brand-800">ממתין לטיפול</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ColorField({ label, value, onChange }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="flex items-center gap-2 rounded-xl border border-brand-200 bg-white p-1.5">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
        <span dir="ltr" className="font-mono text-xs text-brand-600">
          {value}
        </span>
      </div>
    </label>
  );
}
