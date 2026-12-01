import qrcode from "qrcode-generator";

// קוד QR תקני (ISO 18004) — לא "ציור" דמוי-QR. רמת תיקון שגיאות M (~15%) מתאימה להדפסה.
export function makeQr(text, level = "M") {
  const qr = qrcode(0, level); // 0 = בחירה אוטומטית של גרסה לפי אורך הטקסט
  qr.addData(text, "Byte");
  qr.make();
  const size = qr.getModuleCount();
  const rows = [];
  for (let r = 0; r < size; r++) {
    const row = [];
    for (let c = 0; c < size; c++) row.push(qr.isDark(r, c));
    rows.push(row);
  }
  return { size, rows };
}

// נתיב SVG יחיד: רצפים אופקיים של מודולים כהים — קל ונקי להדפסה
export function qrPathData({ size, rows }) {
  let d = "";
  for (let y = 0; y < size; y++) {
    let x = 0;
    while (x < size) {
      if (!rows[y][x]) {
        x++;
        continue;
      }
      let len = 0;
      while (x + len < size && rows[y][x + len]) len++;
      d += `M${x} ${y}h${len}v1h-${len}z`;
      x += len;
    }
  }
  return d;
}

export const QR_QUIET_ZONE = 4; // מודולים. הסטנדרט דורש 4 לפחות — בלעדיו סורקים נכשלים

export function qrSvgMarkup(matrix, { fg = "#0c1a33", bg = "#ffffff", margin = QR_QUIET_ZONE } = {}) {
  const total = matrix.size + margin * 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-margin} ${-margin} ${total} ${total}" ` +
    `width="${total * 8}" height="${total * 8}" shape-rendering="crispEdges">` +
    `<rect x="${-margin}" y="${-margin}" width="${total}" height="${total}" fill="${bg}"/>` +
    `<path d="${qrPathData(matrix)}" fill="${fg}"/></svg>`
  );
}

export function qrPngBlob(matrix, { scale = 16, fg = "#0c1a33", bg = "#ffffff", margin = QR_QUIET_ZONE } = {}) {
  const total = matrix.size + margin * 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = total * scale;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = fg;
  matrix.rows.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) ctx.fillRect((x + margin) * scale, (y + margin) * scale, scale, scale);
    })
  );
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png")
  );
}
