import { AlertTriangle, CheckCircle2, X } from "lucide-react";

export default function Banner({ notice, onClose }) {
  if (!notice) return null;
  const ok = notice.type === "success";
  return (
    <div
      role={ok ? "status" : "alert"}
      aria-live={ok ? "polite" : "assertive"}
      className={`no-print flex items-start justify-between gap-3 rounded-xl border p-3.5 text-sm font-medium ${
        ok ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-rose-200 bg-rose-50 text-rose-900"
      }`}
    >
      <div className="flex items-start gap-2">
        {ok ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        ) : (
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        )}
        <span>{notice.text}</span>
      </div>
      <button type="button" onClick={onClose} className="rounded p-1 hover:bg-black/5" aria-label="סגור הודעה">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
