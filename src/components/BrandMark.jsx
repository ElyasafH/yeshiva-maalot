// סימן המותג של ישיבה: הלוגו שהועלה (או אות ראשונה אם אין) ושם הישיבה.
export function LogoBox({ logo, name = "", size = 40, className = "" }) {
  const initial = (name.replace(/^ישיבת\s+/, "").trim()[0] || "י").toUpperCase();
  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-brand-100 bg-white ${className}`}
      style={{ width: size, height: size }}
    >
      {logo ? (
        <img src={logo} alt={`לוגו ${name}`} className="h-full w-full object-contain p-0.5" draggable={false} />
      ) : (
        <span className="font-display text-xl font-black text-brand-900" aria-hidden="true">
          {initial}
        </span>
      )}
    </div>
  );
}

export default function BrandMark({ yeshiva, onDark = false, size = 40, subtitle = "דיווח תקלות ותחזוקה" }) {
  return (
    <div className="flex min-w-0 select-none items-center gap-3">
      <LogoBox logo={yeshiva?.logo} name={yeshiva?.name} size={size} />
      <div className="min-w-0 leading-none">
        <div
          className={`truncate font-display text-[1.1rem] font-black sm:text-[1.3rem] ${
            onDark ? "text-white" : "text-brand-900"
          }`}
        >
          {yeshiva?.name}
        </div>
        {subtitle && (
          <div className={`mt-1 truncate text-[11px] font-medium ${onDark ? "text-brand-200" : "text-brand-500"}`}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
