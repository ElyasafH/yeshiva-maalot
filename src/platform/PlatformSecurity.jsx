import { useState } from "react";
import { ShieldCheck, ShieldAlert } from "lucide-react";
import { api } from "../lib/api.js";
import { makeQr, qrSvgMarkup } from "../lib/qr.js";

// אימות דו-שלבי (TOTP) למפעיל: אפליקציית אימות כמו Google Authenticator / Microsoft Authenticator.
export default function PlatformSecurity({ session, notify }) {
  const { operator, setOperator, run } = session;
  const [setup, setSetup] = useState(null); // { secret, uri }
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const enabled = operator?.totpEnabled;

  async function begin() {
    setBusy(true);
    try {
      setSetup(await run((t) => api.platformTotpBegin(t)));
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    } finally {
      setBusy(false);
    }
  }
  async function confirm(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await run((t) => api.platformTotpConfirm(t, code.trim()));
      setOperator({ ...operator, totpEnabled: true });
      setSetup(null);
      setCode("");
      setOpen(false);
      notify("success", "האימות הדו-שלבי הופעל. בכניסה הבאה יידרש קוד.");
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    } finally {
      setBusy(false);
    }
  }
  async function disable(e) {
    e.preventDefault();
    if (!window.confirm("לכבות את האימות הדו-שלבי? זה מפחית את רמת האבטחה של מרכז הבקרה.")) return;
    setBusy(true);
    try {
      await run((t) => api.platformTotpDisable(t, password, code.trim()));
      setOperator({ ...operator, totpEnabled: false });
      setPassword("");
      setCode("");
      setOpen(false);
      notify("success", "האימות הדו-שלבי כובה.");
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`card space-y-3 p-4 ${enabled ? "" : "border-amber-300 bg-amber-50"}`}>
      <div className="flex flex-wrap items-center gap-2">
        {enabled ? <ShieldCheck className="h-5 w-5 text-emerald-700" /> : <ShieldAlert className="h-5 w-5 text-amber-700" />}
        <h2 className="text-sm font-bold text-brand-900">אימות דו-שלבי: {enabled ? "פעיל" : "לא מופעל"}</h2>
        <button type="button" className="btn btn-soft btn-sm mr-auto" onClick={() => { setOpen((o) => !o); setSetup(null); }}>
          {open ? "סגור" : enabled ? "ניהול" : "הפעל עכשיו"}
        </button>
      </div>
      {!enabled && !open && <p className="text-xs text-amber-900">מומלץ מאוד להפעיל: בלי זה, מי שמנחש את הסיסמה שולט בכל הישיבות.</p>}

      {open && !enabled && !setup && (
        <button type="button" className="btn btn-primary" disabled={busy} onClick={begin}>התחל הגדרה</button>
      )}
      {open && !enabled && setup && (
        <form onSubmit={confirm} className="space-y-3">
          <p className="text-sm">סרוק את הקוד באפליקציית אימות (Google Authenticator, Microsoft Authenticator, Authy...), ואז הזן את הקוד בן 6 הספרות.</p>
          <div className="mx-auto w-48 rounded-xl border border-brand-100 bg-white p-2" aria-label="קוד QR להגדרת האימות" dangerouslySetInnerHTML={{ __html: qrSvgMarkup(makeQr(setup.uri)) }} />
          <p className="text-xs text-brand-600">אי אפשר לסרוק? הזן ידנית: <bdi dir="ltr" className="select-all font-mono font-bold tracking-wider">{setup.secret}</bdi></p>
          <input dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="field w-40 text-left tracking-[0.4em]" aria-label="קוד אימות" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          <button type="submit" className="btn btn-primary mr-2" disabled={busy || code.length !== 6}>אשר והפעל</button>
        </form>
      )}
      {open && enabled && (
        <form onSubmit={disable} className="space-y-2">
          <p className="text-xs text-brand-600">לכיבוי נדרשים סיסמה וקוד נוכחי.</p>
          <input dir="ltr" type="password" autoComplete="current-password" className="field max-w-xs text-left" placeholder="סיסמה" aria-label="סיסמה" value={password} onChange={(e) => setPassword(e.target.value)} />
          <input dir="ltr" inputMode="numeric" maxLength={6} className="field w-40 text-left tracking-[0.4em]" aria-label="קוד אימות" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          <button type="submit" className="btn btn-danger" disabled={busy || code.length !== 6 || !password}>כבה אימות דו-שלבי</button>
        </form>
      )}
    </section>
  );
}
