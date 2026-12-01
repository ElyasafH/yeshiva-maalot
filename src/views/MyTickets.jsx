import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search, ShieldAlert, Star } from "lucide-react";
import { api } from "../lib/api.js";
import { storage, KEYS } from "../lib/storage.js";
import { isValidPhone } from "../lib/phone.js";
import { StatusChip, Replies, formatDateTime } from "../components/Chips.jsx";

export default function MyTickets({ slug, reloadKey = 0 }) {
  const [phone, setPhone] = useState(() => storage.get(KEYS.reporter, {})?.phone || "");
  const [tickets, setTickets] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (p) => {
    const ids = storage.get(KEYS.myTicketIds(slug), []);
    if (!isValidPhone(p) && ids.length === 0) {
      setTickets([]);
      return;
    }
    setLoading(true);
    setError("");
    try {
      setTickets(await api.myTickets(slug, isValidPhone(p) ? p : "", ids));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load(phone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey, load]);

  return (
    <div className="space-y-3">
      <form
        className="card space-y-2.5 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          load(phone);
        }}
      >
        <label htmlFor="my-phone" className="label">
          הפניות שלי: הזן את מספר הטלפון שבו דיווחת
        </label>
        <div className="flex gap-2">
          <input
            id="my-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="050-0000000"
            className="field"
          />
          <button type="submit" className="btn btn-primary shrink-0" disabled={loading}>
            {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            הצג
          </button>
        </div>
        <p className="text-xs text-brand-500">מוצגות רק פניות שדווחו עם המספר המדויק הזה, או שנשלחו מהמכשיר הזה.</p>
      </form>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}

      {tickets && tickets.length === 0 && !error && (
        <div className="card p-6 text-center text-sm text-brand-500">לא נמצאו פניות. בדוק שהמספר זהה למספר שהזנת בדיווח.</div>
      )}

      {(tickets || []).map((t) => (
        <article key={t.id} className="card space-y-2 p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-bold text-brand-950">{t.locationSummary}</h3>
            <StatusChip status={t.status} />
          </div>
          <div className="text-xs text-brand-500">
            {t.categoryLabel} · {t.subIssue} · {formatDateTime(t.createdAt)}
          </div>
          <p className="whitespace-pre-wrap text-sm text-brand-900">{t.description}</p>
          {t.hazard && <span className="chip bg-rose-100 text-rose-800"><ShieldAlert className="h-3.5 w-3.5" />מפגע בטיחותי</span>}
          {t.assignedName && <div className="text-xs text-brand-600">מטפל/ת: {t.assignedName}</div>}
          <Replies replies={t.replies} />
          {t.status === "resolved" && (
            <Feedback ticket={t} slug={slug} phone={phone} onDone={(updated) => setTickets((list) => list.map((x) => (x.id === updated.id ? updated : x)))} />
          )}
        </article>
      ))}
    </div>
  );
}

function Feedback({ ticket, slug, phone, onDone }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (ticket.feedback) {
    return (
      <div className="rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-900" role="status">
        תודה על המשוב שלך ({ticket.feedback.rating}/5){ticket.feedback.comment ? `: ${ticket.feedback.comment}` : "."}
      </div>
    );
  }
  if (!isValidPhone(phone)) {
    return <p className="text-xs text-brand-500">כדי לדרג את הטיפול, הזן למעלה את מספר הטלפון שדיווחת איתו ולחץ "הצג".</p>;
  }
  async function send() {
    if (!rating) return setError("בחר דירוג.");
    setBusy(true);
    setError("");
    try {
      onDone(await api.submitFeedback(slug, ticket.id, phone, rating, comment.trim()));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-2 rounded-xl border border-brand-100 bg-brand-50/50 p-3">
      <div className="text-xs font-bold text-brand-800">איך היה הטיפול?</div>
      <div className="flex gap-1" role="radiogroup" aria-label="דירוג הטיפול">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} כוכבים`} onClick={() => setRating(n)} className="p-0.5">
            <Star className={`h-7 w-7 ${n <= rating ? "fill-gold-400 text-gold-500" : "text-brand-200"}`} />
          </button>
        ))}
      </div>
      <input type="text" className="field" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="הערה (אופציונלי)" aria-label="הערה על הטיפול" />
      {error && <p role="alert" className="text-xs font-medium text-rose-700">{error}</p>}
      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={send}>שלח משוב</button>
    </div>
  );
}
