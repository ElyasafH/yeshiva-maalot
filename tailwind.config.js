/** @type {import('tailwindcss').Config} */
// הצבעים הם משתני CSS, כדי שכל ישיבה תוכל להציג מיתוג משלה בלי בנייה מחדש (ראו src/lib/theme.js)
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (prefix, steps) => Object.fromEntries(steps.map((s) => [s, v(`${prefix}-${s}`)]));

export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        brand: scale("brand", [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]),
        gold: scale("gold", [100, 300, 400, 500, 600]),
        paper: "#f4f6fa",
      },
      fontFamily: {
        sans: ["Heebo", "system-ui", "-apple-system", "Segoe UI", "Arial", "sans-serif"],
        display: ['"Frank Ruhl Libre"', "David", "Times New Roman", "serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(12,26,51,0.05), 0 1px 1px rgba(12,26,51,0.03)",
      },
    },
  },
  plugins: [],
};
