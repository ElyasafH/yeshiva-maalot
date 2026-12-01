import { useState } from "react";
import { ShieldCheck } from "lucide-react";

export default function StaffLogin({ onLogin }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!pin.trim()) return setError("הזן את קוד הכניסה.");
    setBusy(true);
    setError("");
    try {
      await onLogin(pin.trim());
      setPin("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card mx-auto max-w-md space-y-4 p-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-brand-700" />
        <h1 className="font-display text-xl font-black text-brand-900">כניסת צוות ומנהלים</h1>
      </div>
      <p className="text-sm text-brand-600">הזן את קוד הכניסה האישי שלך. הקוד נבדק בשרת ואינו נשמר בדפדפן.</p>
      <div>
        <label htmlFor="pin" className="label">
          קוד כניסה
        </label>
        <input
          id="pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          className="field text-base tracking-widest"
        />
      </div>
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
