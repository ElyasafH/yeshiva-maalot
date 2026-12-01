import { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { api } from "../lib/api.js";

// מגבלת מסד הנתונים בתוכנית החינמית של Supabase היא 500MB. מעל זה השירות נעצר לכל הישיבות.
const FREE_LIMIT = 500 * 1024 * 1024;
const mb = (b) => `${(b / 1024 / 1024).toFixed(b > 10 * 1024 * 1024 ? 0 : 1)}MB`;

export default function PlatformHealth({ session }) {
  const { run } = session;
  const [h, setH] = useState(null);
  useEffect(() => {
    run((t) => api.platformHealth(t)).then(setH).catch(() => setH(false));
  }, [run]);
  if (h === null) return null;
  if (h === false) return <div className="card p-3 text-xs text-brand-500">בריאות המערכת: לא זמין (הרץ את 005_availability.sql).</div>;

  const pct = Math.round((h.dbBytes / FREE_LIMIT) * 100);
  const rows = [
    [`גודל מסד נתונים: ${mb(h.dbBytes)} (${pct}% מ-500MB בתוכנית החינמית)`, pct >= 70 ? "warn" : "ok"],
    [`תמונות שמורות: ${h.photos} (${mb(h.photoBytes)}). נמחקות אוטומטית 60 יום אחרי סגירת הקריאה`, "ok"],
    [h.clientKeyAvailable ? "זיהוי כתובת לקוח: פעיל, ההגבלות לפי כתובת עובדות" : "זיהוי כתובת לקוח: לא זמין. ההגבלות לפי כתובת כבויות ופועל רף כללי מחמיר יותר", h.clientKeyAvailable ? "ok" : "warn"],
    [`בקשות חשודות בהסגר: ${h.spamRequests}`, "ok"],
  ];
  return (
    <section className="card space-y-2 p-4" aria-label="בריאות המערכת">
      <h2 className="flex items-center gap-2 text-sm font-bold text-brand-900"><Activity className="h-4 w-4" />בריאות המערכת</h2>
      <ul className="space-y-1 text-xs">
        {rows.map(([text, level]) => (
          <li key={text} className={level === "warn" ? "font-semibold text-amber-800" : "text-brand-600"}>
            {level === "warn" ? "⚠ " : "• "}{text}
          </li>
        ))}
      </ul>
      {pct >= 70 && <p className="text-xs text-amber-900">המסד מתקרב למגבלה. עברו לתוכנית Pro ב-Supabase לפני שהשירות ייעצר.</p>}
    </section>
  );
}
