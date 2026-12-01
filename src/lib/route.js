// נתיבים: /y/<slug> = אתר של ישיבה, /platform = מרכז הבקרה של המפעיל, כל השאר = דף נחיתה
export function parseRoute(pathname) {
  const path = (pathname || "/").replace(/\/+$/, "") || "/";
  const y = path.match(/^\/y\/([a-z0-9][a-z0-9-]{1,29})$/i);
  if (y) return { name: "yeshiva", slug: y[1].toLowerCase() };
  if (path === "/platform") return { name: "platform" };
  return { name: "landing" };
}

export const yeshivaPath = (slug) => `/y/${slug}`;
