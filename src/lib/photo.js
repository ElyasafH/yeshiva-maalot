// הכנת תמונה לדיווח: חסימה מעל 10MB לפני עיבוד, דחיסה בקנבס (עד 1280px, JPEG),
// נפילה חזרה למקור אם הדחיסה נכשלה או לא הקטינה, ובסוף חייב להיות עד 300KB.
export const MAX_INPUT_BYTES = 10 * 1024 * 1024;
export const MAX_OUTPUT_BYTES = 300 * 1024;
const STEPS = [
  [1280, 0.75],
  [1024, 0.65],
  [800, 0.55],
  [640, 0.45],
];

export class PhotoError extends Error {}

const blobToDataUri = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new PhotoError("לא ניתן לקרוא את התמונה."));
    r.readAsDataURL(blob);
  });

async function decode(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      /* ננסה דרך <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

const toBlob = (canvas, quality) => new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

async function compress(file) {
  const img = await decode(file);
  const w0 = img.width || img.naturalWidth;
  const h0 = img.height || img.naturalHeight;
  if (!w0 || !h0) throw new Error("empty");
  let smallest = null;
  for (const [maxDim, quality] of STEPS) {
    const scale = Math.min(1, maxDim / Math.max(w0, h0));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w0 * scale));
    canvas.height = Math.max(1, Math.round(h0 * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; // PNG שקוף -> רקע לבן ב-JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await toBlob(canvas, quality);
    if (blob && (!smallest || blob.size < smallest.size)) smallest = blob;
    if (blob && blob.size <= MAX_OUTPUT_BYTES) break;
  }
  return smallest;
}

export async function preparePhoto(file) {
  if (!file) throw new PhotoError("לא נבחרה תמונה.");
  if (file.size > MAX_INPUT_BYTES) throw new PhotoError("התמונה גדולה מ-10MB. בחר תמונה קטנה יותר.");
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new PhotoError("אפשר לצרף רק תמונות JPG, PNG או WEBP.");

  let compressed = null;
  try {
    compressed = await compress(file);
  } catch {
    compressed = null; // נכשל: ננסה להשתמש במקור
  }
  let chosen = file;
  if (compressed && (compressed.size < file.size || file.size > MAX_OUTPUT_BYTES)) chosen = compressed;
  if (chosen.size > MAX_OUTPUT_BYTES) {
    throw new PhotoError("לא הצלחנו להקטין את התמונה מספיק (מעל 300KB). נסה תמונה אחרת או צלם מחדש.");
  }
  return { dataUri: await blobToDataUri(chosen), size: chosen.size };
}
