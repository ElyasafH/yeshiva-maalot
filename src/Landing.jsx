import { useEffect, useRef, useState } from "react";
import { BarChart3, CalendarClock, Camera, CheckCircle2, Link2, QrCode, ShieldCheck, Smartphone, Wrench } from "lucide-react";
import { resetTheme } from "./lib/theme.js";
import { api } from "./lib/api.js";
import { supabaseConfigured } from "./lib/supabase.js";

const FEATURES = [
  [QrCode, "דיווח בסריקה אחת", "תלמידים סורקים QR בדירה או בחדר, או נכנסים מקישור, וממלאים טופס קצר. בלי אפליקציה ובלי חשבון."],
  [Wrench, "יומן קריאות לצוות", "העברת קריאה בין אנשי צוות, התקשרות או וואטסאפ למדווח בלחיצה, וסימון מפגעי בטיחות."],
  [BarChart3, "מדדים אמיתיים", "זמני תגובה וטיפול, חדרים עם תקלות חוזרות, סוגי תקלות ושביעות רצון."],
  [CalendarClock, "משימות חוזרות", "בדיקות תקופתיות נפתחות לבד כקריאות, ואיש התחזוקה רואה בערב מה מחכה לו מחר."],
  [Camera, "תמונות כשצריך", "צירוף תמונה לדיווח, מוקטנת אוטומטית. מופעלת רק בישיבות שבחרו בכך."],
  [ShieldCheck, "בידוד ופרטיות", "לכל ישיבה אתר, צוות ונתונים משלה. מנהל המערכת רואה מספרים בלבד ולא תוכן דיווחים."],
];

export default function Landing() {
  useEffect(() => {
    resetTheme();
    document.title = "בדק הבית | דיווח תקלות ותחזוקה לישיבות";
  }, []);

  return (
    <div className="min-h-screen">
      <header className="border-b border-brand-100 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <img src="/bedek-logo.png" alt="בדק הבית" className="h-11 w-auto" />
          <a href="#join" className="btn btn-primary btn-sm">בקשה להצטרפות</a>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-5xl px-4 py-12 text-center sm:py-16">
          <h1 className="mx-auto max-w-2xl font-display text-3xl font-black leading-tight text-brand-900 sm:text-5xl">
            תחזוקה בישיבה שמסתדרת לבד
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-lg text-brand-700">
            מערכת לדיווח ולטיפול בתקלות. התלמידים מדווחים בדקה, הצוות מטפל, וההנהלה רואה מה קורה.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a href="#join" className="btn btn-primary">רוצים להצטרף? השאירו פרטים</a>
            <a href="#how" className="btn btn-soft">איך זה עובד</a>
          </div>
        </section>

        <section id="how" className="mx-auto max-w-5xl px-4 pb-12">
          <h2 className="mb-6 text-center font-display text-2xl font-black text-brand-900">איך זה עובד</h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {[
              [Link2, "לישיבה יש אתר משלה", "הישיבה מקבלת כתובת, לוגו וצבעים משלה, וצוות עם קודי כניסה אישיים."],
              [Smartphone, "התלמידים מדווחים", "דרך הקישור או קוד ה-QR שבדירה. המיקום מתמלא מראש כשסורקים, ואפשר גם לבחור ידנית."],
              [CheckCircle2, "הצוות מטפל והמנהל רואה", "הקריאה מגיעה לצוות, מקבלת אחראי, נסגרת, והתלמיד יכול לדרג את הטיפול."],
            ].map(([Icon, title, text], i) => (
              <li key={title} className="card space-y-2 p-5">
                <div className="flex items-center gap-2 text-brand-700">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-900 text-sm font-bold text-white">{i + 1}</span>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-bold text-brand-900">{title}</h3>
                <p className="text-sm text-brand-600">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-white py-12">
          <div className="mx-auto max-w-5xl px-4">
            <h2 className="mb-6 text-center font-display text-2xl font-black text-brand-900">מה יש בפנים</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(([Icon, title, text]) => (
                <div key={title} className="rounded-2xl border border-brand-100 p-5">
                  <Icon className="mb-2 h-6 w-6 text-gold-600" />
                  <h3 className="font-bold text-brand-900">{title}</h3>
                  <p className="mt-1 text-sm text-brand-600">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="join" className="mx-auto max-w-5xl px-4 py-12">
          <div className="grid gap-8 md:grid-cols-2">
            <div className="space-y-3">
              <h2 className="font-display text-2xl font-black text-brand-900">בקשה להצטרפות</h2>
              <p className="text-brand-700">השאירו פרטים ונחזור אליכם. אנחנו פותחים את הישיבה, מעלים לוגו, מגדירים מבנים ונותנים קוד כניסה למנהל.</p>
              <div className="card space-y-1 p-4 text-sm text-brand-700">
                <div className="font-bold text-brand-900">תלמיד או איש צוות בישיבה שכבר מחוברת?</div>
                <p>היכנסו דרך הקישור או קוד ה-QR שקיבלתם מהישיבה. לכל ישיבה כתובת משלה.</p>
              </div>
            </div>
            <JoinForm />
          </div>
        </section>
      </main>

      <footer className="border-t border-brand-100 py-6 text-center text-xs text-brand-500">בדק הבית · מערכת תחזוקה לישיבות</footer>
    </div>
  );
}

function JoinForm() {
  const [f, setF] = useState({ yeshivaName: "", contactName: "", phone: "", email: "", city: "", message: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const shownAt = useRef(Date.now());
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!supabaseConfigured) return setError("השירות אינו מוגדר כרגע.");
    setBusy(true);
    try {
      await api.submitYeshivaRequest({ ...f, elapsedMs: Date.now() - shownAt.current });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div role="status" className="card flex flex-col items-center justify-center gap-2 p-8 text-center">
        <CheckCircle2 className="h-10 w-10 text-emerald-600" />
        <h3 className="font-display text-xl font-black text-brand-900">הבקשה התקבלה</h3>
        <p className="text-sm text-brand-600">נחזור אליכם בטלפון בהקדם.</p>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="card space-y-3 p-5" noValidate>
      <div>
        <label className="label" htmlFor="j-y">שם הישיבה *</label>
        <input id="j-y" className="field" maxLength={80} value={f.yeshivaName} onChange={set("yeshivaName")} required />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="j-c">שם איש קשר *</label>
          <input id="j-c" className="field" maxLength={60} value={f.contactName} onChange={set("contactName")} required />
        </div>
        <div>
          <label className="label" htmlFor="j-p">טלפון *</label>
          <input id="j-p" type="tel" dir="ltr" inputMode="tel" className="field text-left" maxLength={20} value={f.phone} onChange={set("phone")} required />
        </div>
        <div>
          <label className="label" htmlFor="j-e">אימייל (אופציונלי)</label>
          <input id="j-e" type="email" dir="ltr" className="field text-left" maxLength={120} value={f.email} onChange={set("email")} />
        </div>
        <div>
          <label className="label" htmlFor="j-ci">עיר (אופציונלי)</label>
          <input id="j-ci" className="field" maxLength={60} value={f.city} onChange={set("city")} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="j-m">כמה מילים על הישיבה (אופציונלי)</label>
        <textarea id="j-m" rows={3} className="field" maxLength={500} value={f.message} onChange={set("message")} placeholder="מספר תלמידים, מספר מבנים, מה הכי מציק היום" />
      </div>
      {/* שדה פיתיון לבוטים: מוסתר מאנשים */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>אל תמלאו <input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label>
      </div>
      {error && <p role="alert" className="text-sm font-medium text-rose-700">{error}</p>}
      <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? "שולח..." : "שלחו בקשה"}</button>
    </form>
  );
}
