import { useMemo } from "react";
import BrandMark from "./BrandMark.jsx";
import { makeQr, qrPathData, QR_QUIET_ZONE } from "../lib/qr.js";

export function QrImage({ matrix, className = "" }) {
  const total = matrix.size + QR_QUIET_ZONE * 2;
  const d = useMemo(() => qrPathData(matrix), [matrix]);
  return (
    <svg
      viewBox={`${-QR_QUIET_ZONE} ${-QR_QUIET_ZONE} ${total} ${total}`}
      className={className}
      shapeRendering="crispEdges"
      role="img"
      aria-label="קוד QR לפתיחת טופס הדיווח"
    >
      <rect x={-QR_QUIET_ZONE} y={-QR_QUIET_ZONE} width={total} height={total} fill="#ffffff" />
      <path d={d} fill="#0c1a33" />
    </svg>
  );
}

// שלט להדפסה: לוגו, שם המיקום, QR גדול וברור, והכתובת למי שאין סורק
export default function QrSign({ yeshiva, title, subtitle, url, compact = false }) {
  const matrix = useMemo(() => makeQr(url), [url]);
  return (
    <div className="qr-sign mx-auto w-full max-w-[22rem] overflow-hidden rounded-2xl border-2 border-brand-900 bg-white print:max-w-none">
      <div className="bg-brand-900 px-4 py-3">
        <BrandMark yeshiva={yeshiva} onDark size={compact ? 34 : 40} subtitle="דיווח תקלות ותחזוקה" />
      </div>
      <div className="h-1 bg-gold-400" />
      <div className="space-y-3 px-5 pb-4 pt-4 text-center">
        <div>
          <div className={`font-display font-black leading-tight text-brand-900 ${compact ? "text-xl" : "text-2xl"}`}>
            {title}
          </div>
          {subtitle && <div className="mt-1 text-sm font-medium text-brand-600">{subtitle}</div>}
        </div>
        <QrImage matrix={matrix} className={`mx-auto block h-auto w-full ${compact ? "max-w-[13.5rem]" : "max-w-[17rem] print:max-w-[11cm]"}`} />
        <p className="text-sm font-semibold text-brand-800">סרקו במצלמת הטלפון ודווחו על תקלה</p>
        <p dir="ltr" className="break-all text-[9px] leading-snug text-brand-400">
          {url}
        </p>
        <p className="text-[9px] text-brand-300">מופעל על ידי בדק הבית</p>
      </div>
    </div>
  );
}
