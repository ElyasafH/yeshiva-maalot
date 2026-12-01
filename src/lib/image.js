// עיבוד לוגו שהועלה: רק תמונות raster (לא SVG — יכול להכיל סקריפט), הקטנה ל-512px,
// והחזרה כ-data URI קטן. המגבלה בשרת: 200KB.
export const LOGO_MAX_INPUT_BYTES = 5 * 1024 * 1024;
export const LOGO_MAX_DATA_URI = 150_000;
const ALLOWED = ["image/png", "image/jpeg", "image/webp"];

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode"));
    };
    img.src = url;
  });
}

export async function fileToLogoDataUri(file) {
  if (!file) throw new Error("הקובץ לא נבחר.");
  if (!ALLOWED.includes(file.type)) throw new Error("אפשר להעלות רק PNG, JPG או WEBP. קבצי SVG אינם נתמכים.");
  if (file.size > LOGO_MAX_INPUT_BYTES) throw new Error("הקובץ גדול מ-5MB.");

  let img;
  try {
    img = await loadImage(file);
  } catch {
    throw new Error("לא ניתן לקרוא את התמונה. נסה קובץ אחר.");
  }

  // PNG שומר שקיפות. אם התוצאה גדולה, מקטינים עוד
  for (const maxSide of [512, 384, 256, 160]) {
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    const uri = canvas.toDataURL("image/png");
    if (uri.length <= LOGO_MAX_DATA_URI) return uri;
  }
  throw new Error("הלוגו מורכב מדי וגדול מדי גם אחרי הקטנה. נסה תמונה פשוטה יותר.");
}
