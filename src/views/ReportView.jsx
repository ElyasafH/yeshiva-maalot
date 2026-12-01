import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, ShieldAlert, X } from "lucide-react";
import { preparePhoto } from "../lib/photo.js";
import { AlertTriangle, Check, CheckCircle2, MapPin, Send } from "lucide-react";
import { api } from "../lib/api.js";
import { URGENCY_LABELS, STAIRWELL_ID, STAIRWELL_SPACE } from "../lib/constants.js";
import { CATEGORIES } from "../lib/categories.jsx";
import {
  defaultLocation,
  describeLocation,
  isValidLocation,
  resolveDeepLink,
  spacesFor,
} from "../lib/buildings.js";
import { isValidPhone } from "../lib/phone.js";
import { storage, KEYS } from "../lib/storage.js";
import MyTickets from "./MyTickets.jsx";

const URGENCY_ACTIVE = {
  high: "border-rose-600 bg-rose-600 text-white",
  medium: "border-amber-500 bg-amber-500 text-white",
  low: "border-emerald-600 bg-emerald-600 text-white",
};

export default function ReportView({ yeshiva, buildings, deepLink, notify }) {
  const activeBuildings = useMemo(() => buildings.filter((b) => b.active), [buildings]);
  const resolved = useMemo(() => resolveDeepLink(buildings, deepLink), [buildings, deepLink]);

  const [tab, setTab] = useState("report");
  const [myReloadKey, setMyReloadKey] = useState(0);
  const [location, setLocation] = useState(() => resolved.location || defaultLocation(activeBuildings[0]));
  const [categoryId, setCategoryId] = useState("");
  const [subIssue, setSubIssue] = useState("");
  const [description, setDescription] = useState("");
  const [urgency, setUrgency] = useState("medium");
  const [hazard, setHazard] = useState(false);
  const [photo, setPhoto] = useState(null); // { dataUri, size }
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef(null);
  const photosEnabled = yeshiva.features?.photos === true;

  async function pickPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoBusy(true);
    try {
      setPhoto(await preparePhoto(file));
    } catch (err) {
      setPhoto(null);
      notify("error", err.message || "לא ניתן לצרף את התמונה.");
    } finally {
      setPhotoBusy(false);
    }
  }
  const saved = useMemo(() => storage.get(KEYS.reporter, {}) || {}, []);
  const [name, setName] = useState(saved.name || "");
  const [phone, setPhone] = useState(saved.phone || "");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(null);

  // אחרי רענון נתונים: אם המיקום שנבחר כבר לא תקף (דירה הוסתרה/נמחקה), חוזרים לברירת מחדל
  useEffect(() => {
    if (isValidLocation(buildings, location)) return;
    const candidates = activeBuildings.map(defaultLocation);
    const next = candidates.find((l) => isValidLocation(buildings, l)) || candidates[0];
    if (!next) return;
    // החזרת prev כשאין שינוי אמיתי מונעת לולאת רינדור
    setLocation((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, [buildings, activeBuildings, location]);

  const building = activeBuildings.find((b) => b.id === location.buildingId) || null;
  const spaces = spacesFor(building, location.apartmentId);
  const category = CATEGORIES.find((c) => c.id === categoryId) || null;

  function chooseBuilding(id) {
    setLocation(defaultLocation(activeBuildings.find((b) => b.id === id)));
  }
  function chooseApartment(apartmentId) {
    const space =
      apartmentId === STAIRWELL_ID
        ? STAIRWELL_SPACE
        : building.apartments.find((a) => a.id === apartmentId)?.spaces?.[0] || "";
    setLocation({ ...location, apartmentId, space });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!category) return notify("error", "בחר תחום תקלה.");
    if (!building || !location.space) return notify("error", "בחר מיקום וחלל.");
    if (description.trim().length < 3) return notify("error", "כתוב תיאור קצר של התקלה.");
    if (name.trim().length < 2) return notify("error", "הזן שם מלא.");
    if (!isValidPhone(phone)) return notify("error", "הזן מספר טלפון תקין (לדוגמה 050-0000000).");

    setSubmitting(true);
    try {
      const ticket = await api.submitTicket(yeshiva.id, {
        buildingId: building.id,
        apartmentId: location.apartmentId || null,
        space: location.space,
        categoryId: category.id,
        categoryLabel: category.label,
        subIssue: subIssue || category.subIssues[0],
        description: description.trim(),
        urgency,
        hazard,
        photo: photosEnabled && photo ? photo.dataUri : undefined,
        reporterName: name.trim(),
        reporterPhone: phone.trim(),
      });
      const ids = storage.get(KEYS.myTicketIds(yeshiva.id), []);
      storage.set(KEYS.myTicketIds(yeshiva.id), [ticket.id, ...ids].slice(0, 50));
      storage.set(KEYS.reporter, { name: name.trim(), phone: phone.trim() });
      setSent(ticket);
      setDescription("");
      setCategoryId("");
      setSubIssue("");
      setUrgency("medium");
      setHazard(false);
      setPhoto(null);
      setMyReloadKey((k) => k + 1);
    } catch (err) {
      notify("error", `הדיווח לא נשלח. ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  }

  if (activeBuildings.length === 0) {
    return (
      <div className="card mx-auto max-w-xl p-6 text-center text-sm text-brand-700">
        אין כרגע מיקומים פעילים לדיווח. פנה למנהל המערכת.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      {resolved.status === "ok" && (
        <div className="flex items-start gap-2 rounded-xl border border-gold-300 bg-gold-100/60 px-4 py-3 text-sm font-semibold text-brand-900">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
          <span>המיקום מולא מהקוד שסרקת: {describeLocation(building, location.apartmentId, location.space)}</span>
        </div>
      )}
      {resolved.status === "stale" && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>הקוד שסרקת מצביע על מיקום שאינו פעיל יותר. בחר את המיקום ידנית למטה.</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-brand-100 bg-white p-1.5" role="tablist">
        {[
          ["report", "דיווח תקלה חדשה"],
          ["mine", "הפניות שלי"],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`rounded-xl py-2.5 text-sm font-bold transition ${
              tab === id ? "bg-brand-900 text-white" : "text-brand-700 hover:bg-brand-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "mine" ? (
        <MyTickets slug={yeshiva.id} reloadKey={myReloadKey} />
      ) : sent ? (
        <div className="card space-y-4 p-6 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
          <div>
            <h2 className="font-display text-2xl font-black text-brand-900">הדיווח נשלח</h2>
            <p className="mt-1 text-sm text-brand-700">{sent.locationSummary}</p>
            <p className="mt-2 text-xs text-brand-500">צוות התחזוקה יטפל בו. תוכל לעקוב אחרי הסטטוס ב"הפניות שלי".</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" className="btn btn-primary flex-1" onClick={() => setSent(null)}>
              דיווח על תקלה נוספת
            </button>
            <button type="button" className="btn btn-soft flex-1" onClick={() => setTab("mine")}>
              הפניות שלי
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card space-y-6 p-5" noValidate>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-bold">איזו תקלה יש?</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setCategoryId(cat.id);
                      setSubIssue(cat.subIssues[0]);
                    }}
                    className={`flex items-center gap-2 rounded-xl border p-3 text-right transition ${
                      active
                        ? "border-brand-800 bg-brand-50 font-bold text-brand-900"
                        : "border-brand-100 text-brand-700 hover:border-brand-300"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-brand-700" />
                    <span className="text-xs leading-tight sm:text-sm">{cat.label}</span>
                  </button>
                );
              })}
            </div>
            {category && (
              <div className="pt-1">
                <label htmlFor="sub" className="label">
                  פירוט התקלה
                </label>
                <select id="sub" value={subIssue} onChange={(e) => setSubIssue(e.target.value)} className="field">
                  {category.subIssues.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
            )}
          </fieldset>

          <div role="group" aria-labelledby="loc-h" className="space-y-3 border-t border-brand-100 pt-5">
            <div id="loc-h" className="mb-1 text-sm font-bold">
              איפה התקלה?
            </div>
            <div>
              <label htmlFor="bld" className="label">
                מתחם / כניסה
              </label>
              <select id="bld" value={location.buildingId} onChange={(e) => chooseBuilding(e.target.value)} className="field">
                {activeBuildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {building?.type === "dorm_entrance" && (
              <div>
                <span className="label">דירה או חדר מדרגות</span>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                  {building.apartments
                    .filter((a) => a.active)
                    .map((apt) => (
                      <ChoiceButton
                        key={apt.id}
                        active={location.apartmentId === apt.id}
                        solid
                        onClick={() => chooseApartment(apt.id)}
                      >
                        {apt.name}
                      </ChoiceButton>
                    ))}
                  {building.hasStairwell && (
                    <ChoiceButton
                      active={location.apartmentId === STAIRWELL_ID}
                      solid
                      onClick={() => chooseApartment(STAIRWELL_ID)}
                    >
                      חדר מדרגות
                    </ChoiceButton>
                  )}
                </div>
              </div>
            )}

            {spaces.length > 0 && (
              <div>
                <span className="label">חדר / מקלחת / מרחב</span>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {spaces.map((sp) => (
                    <ChoiceButton key={sp} active={location.space === sp} onClick={() => setLocation({ ...location, space: sp })}>
                      <span>{sp}</span>
                      {location.space === sp && <Check className="h-4 w-4 text-brand-800" />}
                    </ChoiceButton>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4 border-t border-brand-100 pt-5">
            <div>
              <label htmlFor="desc" className="mb-1 block text-sm font-bold">
                תיאור קצר
              </label>
              <textarea
                id="desc"
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="מה הבעיה? מתי התחילה?"
                className="field"
              />
            </div>
            <div>
              <span className="label">דחיפות</span>
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(URGENCY_LABELS).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={urgency === key}
                    onClick={() => setUrgency(key)}
                    className={`rounded-xl border py-2 text-xs font-bold transition ${
                      urgency === key ? URGENCY_ACTIVE[key] : "border-brand-100 bg-white text-brand-700 hover:bg-brand-50"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition ${hazard ? "border-rose-300 bg-rose-50" : "border-brand-100 bg-white"}`}>
              <input type="checkbox" checked={hazard} onChange={(e) => setHazard(e.target.checked)} className="mt-1 h-4 w-4 accent-rose-600" />
              <span>
                <span className="flex items-center gap-1.5 font-bold text-rose-800"><ShieldAlert className="h-4 w-4" />זה מפגע בטיחותי</span>
                <span className="text-xs text-brand-600">סכנה לאנשים (חשמל חשוף, נזילה ליד חשמל, רצפה שבורה וכו'). הקריאה תסומן בדחיפות גבוהה.</span>
              </span>
            </label>
            {photosEnabled && (
              <div>
                <span className="label">תמונה (אופציונלי)</span>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" aria-label="צירוף תמונה" onChange={pickPhoto} />
                {photo ? (
                  <div className="flex items-center gap-3 rounded-xl border border-brand-100 p-2">
                    <img src={photo.dataUri} alt="תצוגה מקדימה של התמונה" className="h-16 w-16 rounded-lg object-cover" />
                    <span className="flex-1 text-xs text-brand-600">{Math.round(photo.size / 1024)}KB</span>
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => setPhoto(null)}><X className="h-4 w-4" />הסר</button>
                  </div>
                ) : (
                  <button type="button" className="btn btn-soft w-full" disabled={photoBusy} onClick={() => fileRef.current?.click()}>
                    <Camera className="h-4 w-4" />{photoBusy ? "מעבד תמונה..." : "צלם או בחר תמונה"}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-brand-100 pt-5 sm:grid-cols-2">
            <div>
              <label htmlFor="rname" className="label">
                שם מלא *
              </label>
              <input
                id="rname"
                type="text"
                autoComplete="name"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="rphone" className="label">
                טלפון למעקב *
              </label>
              <input
                id="rphone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="050-0000000"
                className="field"
              />
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn btn-primary w-full py-3 text-base">
            <Send className="h-4 w-4" />
            {submitting ? "שולח..." : "שלח דיווח"}
          </button>
        </form>
      )}
    </div>
  );
}

function ChoiceButton({ active, solid = false, onClick, children }) {
  const base = "flex items-center justify-between rounded-xl border px-3 py-2 text-right text-xs font-semibold transition";
  const on = solid ? "border-brand-900 bg-brand-900 text-white" : "border-brand-700 bg-brand-50 text-brand-900";
  const off = "border-brand-100 bg-white text-brand-800 hover:bg-brand-50";
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={`${base} ${active ? on : off} ${solid ? "justify-center" : ""}`}>
      {children}
    </button>
  );
}
