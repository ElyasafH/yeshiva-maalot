import { useMemo, useState } from "react";
import { AlertTriangle, Copy, Download, ExternalLink, Printer } from "lucide-react";
import QrSign from "../components/QrSign.jsx";
import { STAIRWELL_ID, STAIRWELL_SPACE } from "../lib/constants.js";
import { buildQrUrl, defaultPublicUrl, isUnsafePrintUrl } from "../lib/buildings.js";
import { downloadBlob } from "../lib/csv.js";
import { makeQr, qrPngBlob, qrSvgMarkup } from "../lib/qr.js";
import { storage, KEYS } from "../lib/storage.js";

const PRINT_MODES = [
  ["single", "שלט אחד"],
  ["entrance", "כל הדירות בכניסה"],
  ["all", "כל המתחמים"],
];

// כל השלטים של מתחם: דירות פעילות + חדר מדרגות, או שלט אחד לבניין הראשי
function signsForBuilding(b, baseUrl) {
  if (b.type === "main_building") {
    return [{ key: b.id, title: b.name, subtitle: "", url: buildQrUrl(baseUrl, { buildingId: b.id }) }];
  }
  const signs = b.apartments
    .filter((a) => a.active)
    .map((a) => ({ key: `${b.id}/${a.id}`, title: a.name, subtitle: b.name, url: buildQrUrl(baseUrl, { buildingId: b.id, apartmentId: a.id }) }));
  if (b.hasStairwell) {
    signs.push({ key: `${b.id}/${STAIRWELL_ID}`, title: STAIRWELL_SPACE, subtitle: b.name, url: buildQrUrl(baseUrl, { buildingId: b.id, apartmentId: STAIRWELL_ID }) });
  }
  return signs;
}

export default function QrTab({ yeshiva, buildings, notify }) {
  const [baseUrl, setBaseUrl] = useState(() => storage.get(KEYS.publicUrl(yeshiva.id), "") || defaultPublicUrl(yeshiva.id));
  const [buildingId, setBuildingId] = useState(() => (buildings.find((b) => b.type === "dorm_entrance") || buildings[0])?.id || "");
  const [apartmentId, setApartmentId] = useState("");
  const [space, setSpace] = useState("");
  const [mode, setMode] = useState("single");

  const building = buildings.find((b) => b.id === buildingId) || buildings[0] || null;
  const isDorm = building?.type === "dorm_entrance";

  // בחירת היעד תמיד נגזרת מהמצב הנוכחי של המבנים, כך שאין מצב של דירה שנמחקה
  const apt = isDorm ? building.apartments.find((a) => a.id === apartmentId) : null;
  const effectiveApartmentId = isDorm ? (apt || apartmentId === STAIRWELL_ID ? apartmentId : building.apartments[0]?.id || STAIRWELL_ID) : "";
  const effectiveApt = isDorm ? building.apartments.find((a) => a.id === effectiveApartmentId) : null;
  const spaceOptions = isDorm ? effectiveApt?.spaces || [] : building?.spaces || [];
  const effectiveSpace = spaceOptions.includes(space) ? space : "";

  const url = building ? buildQrUrl(baseUrl, { buildingId: building.id, apartmentId: effectiveApartmentId, space: effectiveSpace }) : "";
  const title = !building
    ? ""
    : !isDorm
    ? effectiveSpace || building.name
    : effectiveApartmentId === STAIRWELL_ID
    ? STAIRWELL_SPACE
    : effectiveApt?.name || "";
  const subtitle = !building ? "" : !isDorm ? (effectiveSpace ? building.name : "") : [building.name, effectiveSpace].filter(Boolean).join(" · ");

  const batch = useMemo(() => {
    if (mode === "single" || !building) return [];
    const list = mode === "entrance" ? (isDorm ? [building] : []) : buildings.filter((b) => b.active);
    return list.flatMap((b) => signsForBuilding(b, baseUrl));
  }, [mode, building, isDorm, buildings, baseUrl]);

  const unsafe = isUnsafePrintUrl(baseUrl);

  function updateBaseUrl(v) {
    setBaseUrl(v);
    storage.set(KEYS.publicUrl(yeshiva.id), v);
  }

  const fileBase = `qr-${building?.id || "x"}${effectiveApartmentId ? `-${effectiveApartmentId}` : ""}`;
  const downloadSvg = () => downloadBlob(`${fileBase}.svg`, new Blob([qrSvgMarkup(makeQr(url))], { type: "image/svg+xml" }));
  async function downloadPng() {
    try {
      downloadBlob(`${fileBase}.png`, await qrPngBlob(makeQr(url)));
    } catch {
      notify("error", "יצירת קובץ התמונה נכשלה. נסה להוריד SVG.");
    }
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      notify("success", "הקישור הועתק.");
    } catch {
      notify("error", "לא ניתן להעתיק אוטומטית. סמן והעתק ידנית מתוך השדה.");
    }
  }

  if (!building) return <div className="card p-6 text-center text-sm text-brand-500">אין מתחמים להצגה.</div>;

  return (
    <div className="space-y-4">
      <div className="card no-print space-y-4 p-4">
        <div>
          <label htmlFor="qr-base" className="label">
            כתובת הישיבה שתופיע בקוד
          </label>
          <input id="qr-base" dir="ltr" value={baseUrl} onChange={(e) => updateBaseUrl(e.target.value)} className="field text-left" placeholder="https://..." />
          {unsafe && (
            <p role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold text-rose-700">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              זו כתובת מקומית או לא תקינה. קוד שיודפס איתה לא יעבוד לאף אחד אחר. הזן את הכתובת הציבורית של האתר.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[180px] flex-1">
            <label htmlFor="qr-b" className="label">
              מתחם
            </label>
            <select id="qr-b" className="field" value={building.id} onChange={(e) => { setBuildingId(e.target.value); setApartmentId(""); setSpace(""); }}>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.active ? "" : " (מוסתר)"}
                </option>
              ))}
            </select>
          </div>
          {isDorm && (
            <div className="min-w-[180px] flex-1">
              <label htmlFor="qr-a" className="label">
                דירה / חדר מדרגות
              </label>
              <select id="qr-a" className="field" value={effectiveApartmentId} onChange={(e) => { setApartmentId(e.target.value); setSpace(""); }}>
                {building.apartments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.active ? "" : " (מוסתרת)"}
                  </option>
                ))}
                {building.hasStairwell && <option value={STAIRWELL_ID}>{STAIRWELL_SPACE}</option>}
              </select>
            </div>
          )}
          {effectiveApartmentId !== STAIRWELL_ID && (
            <div className="min-w-[180px] flex-1">
              <label htmlFor="qr-s" className="label">
                חלל ספציפי (אופציונלי)
              </label>
              <select id="qr-s" className="field" value={effectiveSpace} onChange={(e) => setSpace(e.target.value)}>
                <option value="">{isDorm ? "הדירה כולה" : "כל הבניין"}</option>
                {spaceOptions.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <fieldset>
          <legend className="label">מה להדפיס</legend>
          <div className="flex flex-wrap gap-1.5">
            {PRINT_MODES.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={mode === id} disabled={id === "entrance" && !isDorm} onClick={() => setMode(id)} className={`tab ${mode === id ? "tab-active" : "border border-brand-100"} disabled:opacity-40`}>
                {label}
              </button>
            ))}
          </div>
          {mode !== "single" && <p className="mt-1.5 text-xs text-brand-500">{batch.length} שלטים, עד 4 בכל עמוד A4. שלטים של דירות מוסתרות לא נכללים.</p>}
        </fieldset>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" disabled={unsafe || (mode !== "single" && batch.length === 0)} onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            הדפס {mode === "single" ? "שלט" : `${batch.length} שלטים`}
          </button>
          <button type="button" className="btn btn-soft" onClick={downloadSvg}>
            <Download className="h-4 w-4" />
            SVG
          </button>
          <button type="button" className="btn btn-soft" onClick={downloadPng}>
            <Download className="h-4 w-4" />
            PNG
          </button>
          <button type="button" className="btn btn-soft" onClick={copyLink}>
            <Copy className="h-4 w-4" />
            העתק קישור
          </button>
          <a className="btn btn-soft" href={url} target="_blank" rel="noreferrer">
            <ExternalLink className="h-4 w-4" />
            בדוק קישור
          </a>
        </div>
      </div>

      {/* תצוגה מקדימה במסך */}
      <div className="no-print">
        <QrSign yeshiva={yeshiva} title={title} subtitle={subtitle} url={url} />
      </div>

      {/* מה שנכנס להדפסה בפועל */}
      <div className="print-only">
        {mode === "single" ? (
          <div className="mx-auto max-w-[15cm]">
            <QrSign yeshiva={yeshiva} title={title} subtitle={subtitle} url={url} />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {batch.map((s) => (
              <QrSign key={s.key} yeshiva={yeshiva} title={s.title} subtitle={s.subtitle} url={s.url} compact />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
