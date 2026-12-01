import { STATUS_LABELS, URGENCY_LABELS } from "../lib/constants.js";

const STATUS_STYLE = {
  open: "bg-brand-100 text-brand-800",
  in_progress: "bg-amber-100 text-amber-900",
  resolved: "bg-emerald-100 text-emerald-800",
};
const URGENCY_STYLE = {
  high: "bg-rose-100 text-rose-800",
  medium: "bg-orange-100 text-orange-800",
  low: "bg-slate-100 text-slate-700",
};

export const StatusChip = ({ status }) => (
  <span className={`chip ${STATUS_STYLE[status] || STATUS_STYLE.open}`}>{STATUS_LABELS[status] || status}</span>
);

export const UrgencyChip = ({ urgency }) => (
  <span className={`chip ${URGENCY_STYLE[urgency] || URGENCY_STYLE.medium}`}>
    דחיפות {URGENCY_LABELS[urgency] || urgency}
  </span>
);

export const Replies = ({ replies }) =>
  replies?.length ? (
    <div className="space-y-1.5">
      {replies.map((r) => (
        <div key={r.id} className="rounded-lg border border-brand-100 bg-brand-50/70 px-3 py-2 text-xs text-brand-900">
          <span className="font-bold">{r.author}: </span>
          <span className="whitespace-pre-wrap">{r.text}</span>
        </div>
      ))}
    </div>
  ) : null;

export const formatDateTime = (value) => (value ? new Date(value).toLocaleString("he-IL") : "");
