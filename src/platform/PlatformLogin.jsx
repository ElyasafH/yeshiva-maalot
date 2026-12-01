import { useState } from "react";
import { ShieldCheck } from "lucide-react";

export default function PlatformLogin({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needCode, setNeedCode] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!email.trim() || !password) return setError("הזן אימייל וסיסמה.");
    setBusy(true);
    setError("");
    try {
      const res = await onLogin(email.trim(), password, needCode ? code.trim() : null);
      if (res?.needCode) {
        setNeedCode(true);
        return;
      }
      setPassword("");
      setCode("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card mx-auto mt-8 max-w-md space-y-4 p-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-brand-700" />
        <h1 className="font-display text-xl font-black text-brand-900">כניסה למרכז הבקרה</h1>
      </div>
      <div>
        <label htmlFor="op-email" className="label">
          אימייל
        </label>
        <input id="op-email" dir="ltr" type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className="field text-left" />
      </div>
      <div>
        <label htmlFor="op-pw" className="label">
          סיסמה
        </label>
        <input id="op-pw" dir="ltr" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field text-left" />
      </div>
      {needCode && (
        <div>
          <label htmlFor="op-code" className="label">קוד אימות (6 ספרות מאפליקציית האימות)</label>
          <input id="op-code" dir="ltr" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="field text-left tracking-[0.4em]" />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-rose-700">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="btn btn-primary w-full">
        {busy ? "בודק..." : "כניסה"}
      </button>
    </form>
  );
}
