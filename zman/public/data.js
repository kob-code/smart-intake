// ניהול הזמן: נתונים משותפים לאפליקציה של בעל המקצוע ולדף ההזמנה של הלקוח.

export const ADMINS = ["kobi6855@gmail.com"];

// סמלים של המקצועות (קווים פשוטים, ציור שלנו)
export const ICONS = {
  scissors: '<circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/><path d="M8.8 14.6 19 3M15.2 14.6 5 3"/>',
  comb: '<path d="M3 8h18v4H3z"/><path d="M5 12v6M8 12v6M11 12v6M14 12v6M17 12v6M20 12v4"/>',
  face: '<circle cx="12" cy="11" r="7"/><path d="M9 10h.01M15 10h.01M9.5 14c1.5 1.2 3.5 1.2 5 0"/><path d="M5 4c2 1 4 1 7 0s5-1 7 0"/>',
  nail: '<path d="M8 21v-9a4 4 0 0 1 8 0v9"/><path d="M10 12a2 2 0 0 1 4 0v3h-4z"/><path d="M6 21h12"/>',
  eye: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/><path d="M5 6 4 4M9 4.5 8.6 2.5M15 4.5l.4-2M19 6l1-2"/>',
  brush: '<path d="M14 3l7 7-8 8-7-7z"/><path d="M6 11l-3 7 3 3 7-3"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  hands: '<path d="M4 14c2-4 5-6 8-6s6 2 8 6"/><path d="M6 14c0 3 3 6 6 6s6-3 6-6"/><circle cx="12" cy="4.5" r="1.8"/>',
  needle: '<path d="M4 20 16 8"/><path d="M14 4l6 6-3 3-6-6z"/><path d="M4 20l2-5 3 3z"/>',
  dumbbell: '<path d="M2 12h20"/><rect x="4" y="8" width="3" height="8" rx="1"/><rect x="17" y="8" width="3" height="8" rx="1"/>',
  leaf: '<path d="M5 19C5 9 11 4 20 4c0 9-5 15-15 15z"/><path d="M5 19 14 10"/>',
  paw: '<circle cx="7" cy="9" r="1.8"/><circle cx="12" cy="6.5" r="1.8"/><circle cx="17" cy="9" r="1.8"/><path d="M8 17c0-3 2-5 4-5s4 2 4 5c0 2-2 2-4 2s-4 0-4-2z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
};
export const icon = (name, size = 24) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.star}</svg>`;

// מקצועות: לכל מקצוע סמל, עיצוב ברירת מחדל ושירותים לדוגמה (שם, דקות, מחיר)
export const PROFESSIONS = [
  { id: "barber", name: "ספר / ברבר", icon: "scissors", theme: "barber", clientWord: "לקוח",
    services: [["תספורת גבר", 30, 70], ["סידור זקן", 15, 35], ["תספורת וזקן", 45, 95], ["תספורת ילד", 25, 55]] },
  { id: "hair", name: "מעצבת שיער", icon: "comb", theme: "champagne", clientWord: "לקוחה",
    services: [["תספורת אישה", 45, 150], ["צבע שורש", 90, 250], ["פן", 30, 90], ["החלקה", 180, 900]] },
  { id: "cosmetics", name: "קוסמטיקאית", icon: "face", theme: "powder", clientWord: "לקוחה",
    services: [["טיפול פנים קלאסי", 60, 280], ["ניקוי עמוק", 75, 320], ["שעווה שפם", 10, 40], ["טיפול אנטי אייג'ינג", 75, 380]] },
  { id: "nails", name: "ציפורניים", icon: "nail", theme: "lavender", clientWord: "לקוחה",
    services: [["לק ג'ל", 60, 140], ["בנייה בג'ל", 120, 260], ["מילוי", 90, 180], ["פדיקור", 60, 160]] },
  { id: "brows", name: "גבות וריסים", icon: "eye", theme: "powder", clientWord: "לקוחה",
    services: [["עיצוב גבות", 20, 60], ["הרמת ריסים", 60, 220], ["הרמת גבות", 50, 200], ["הארכת ריסים", 120, 350]] },
  { id: "makeup", name: "מאפרת", icon: "brush", theme: "champagne", clientWord: "לקוחה",
    services: [["איפור ערב", 60, 350], ["איפור כלה", 120, 1500], ["ניסיון איפור", 90, 400]] },
  { id: "laser", name: "הסרת שיער", icon: "bolt", theme: "minimal", clientWord: "לקוח",
    services: [["לייזר בית שחי", 15, 120], ["לייזר רגליים", 45, 350], ["לייזר פנים", 20, 150]] },
  { id: "massage", name: "עיסוי", icon: "hands", theme: "sage", clientWord: "מטופל",
    services: [["עיסוי שוודי", 60, 280], ["רקמות עמוק", 60, 320], ["עיסוי רגליים", 30, 150]] },
  { id: "tattoo", name: "קעקועים ופירסינג", icon: "needle", theme: "night", clientWord: "לקוח",
    services: [["פגישת ייעוץ", 30, 0], ["קעקוע קטן", 60, 400], ["פירסינג", 20, 150]] },
  { id: "trainer", name: "מאמן כושר / פילאטיס", icon: "dumbbell", theme: "ocean", clientWord: "מתאמן",
    services: [["אימון אישי", 60, 200], ["אימון זוגי", 60, 280], ["שיעור ניסיון", 45, 0]] },
  { id: "wellness", name: "טיפולים משלימים", icon: "leaf", theme: "sage", clientWord: "מטופל",
    services: [["רפלקסולוגיה", 50, 250], ["דיקור", 45, 250], ["פגישת היכרות", 30, 0]] },
  { id: "pets", name: "טיפוח כלבים", icon: "paw", theme: "ocean", clientWord: "לקוח",
    services: [["רחצה וסירוק", 60, 150], ["תספורת מלאה", 90, 250], ["גזירת ציפורניים", 15, 40]] },
  { id: "other", name: "מקצוע אחר", icon: "star", theme: "minimal", clientWord: "לקוח",
    services: [["פגישה", 30, 0], ["טיפול", 60, 0]] },
];
export const profession = (id) => PROFESSIONS.find((p) => p.id === id) || PROFESSIONS[PROFESSIONS.length - 1];

// ערכות עיצוב. bg=רקע, ink=טקסט, accent=צבע ראשי, soft=משטחים, on=טקסט על accent, display=גופן כותרות
export const THEMES = {
  barber:    { name: "ברבר",       bg: "#EDEAE3", ink: "#1E2A38", accent: "#B5823A", soft: "#FFFFFF", line: "#D6D0C4", on: "#FFFFFF", hero: "#1E2A38", heroInk: "#F3E7D3", display: "Suez One", body: "Assistant" },
  powder:    { name: "פודרה",      bg: "#FBF1EF", ink: "#4A2A33", accent: "#B44E6A", soft: "#FFFFFF", line: "#EFD6D3", on: "#FFFFFF", hero: "#F3D9D6", heroInk: "#5B2B3A", display: "Frank Ruhl Libre", body: "Assistant" },
  lavender:  { name: "לבנדר",      bg: "#F3F0FA", ink: "#2F2747", accent: "#6B57B5", soft: "#FFFFFF", line: "#DDD6EE", on: "#FFFFFF", hero: "#6B57B5", heroInk: "#FFFFFF", display: "Varela Round", body: "Varela Round" },
  sage:      { name: "מרווה",      bg: "#EEF2EA", ink: "#24352A", accent: "#4D7656", soft: "#FFFFFF", line: "#D3DDCD", on: "#FFFFFF", hero: "#C9D8C3", heroInk: "#1F3326", display: "Bellefair", body: "Assistant" },
  ocean:     { name: "חוף",        bg: "#EAF4F5", ink: "#123640", accent: "#0F7F8E", soft: "#FFFFFF", line: "#CBE2E5", on: "#FFFFFF", hero: "#0F7F8E", heroInk: "#FFFFFF", display: "Rubik", body: "Rubik" },
  champagne: { name: "שמפניה",     bg: "#FAF6EE", ink: "#3A2E1E", accent: "#9C7130", soft: "#FFFFFF", line: "#EADFC9", on: "#FFFFFF", hero: "#E9DCC1", heroInk: "#3A2E1E", display: "Bellefair", body: "Heebo" },
  night:     { name: "לילה",       bg: "#1C1A2B", ink: "#EDEAF7", accent: "#FF5D9E", soft: "#26233A", line: "#393551", on: "#1C1A2B", hero: "#FF5D9E", heroInk: "#1C1A2B", display: "Secular One", body: "Heebo" },
  minimal:   { name: "נקי",        bg: "#F5F7F9", ink: "#1F2B37", accent: "#2C5B8A", soft: "#FFFFFF", line: "#DCE3EA", on: "#FFFFFF", hero: "#2C5B8A", heroInk: "#FFFFFF", display: "Heebo", body: "Heebo" },
  citrus:    { name: "הדר",        bg: "#FFF8EC", ink: "#3B2A12", accent: "#D9782B", soft: "#FFFFFF", line: "#F1DFC2", on: "#FFFFFF", hero: "#F6C35B", heroInk: "#3B2A12", display: "Secular One", body: "Assistant" },
};
export const theme = (id) => THEMES[id] || THEMES.minimal;

const FONT_URL = (fams) =>
  "https://fonts.googleapis.com/css2?" + [...new Set(fams)].map((f) => "family=" + f.replace(/ /g, "+") + ":wght@400;600;700").join("&") + "&display=swap";

// מחיל ערכת עיצוב על הדף (משתני CSS + טעינת גופנים)
export function applyTheme(id, root = document.documentElement) {
  const t = theme(id);
  const s = root.style;
  s.setProperty("--bg", t.bg); s.setProperty("--ink", t.ink); s.setProperty("--accent", t.accent);
  s.setProperty("--soft", t.soft); s.setProperty("--line", t.line); s.setProperty("--on", t.on);
  s.setProperty("--hero", t.hero); s.setProperty("--hero-ink", t.heroInk);
  s.setProperty("--display", `"${t.display}", "Heebo", sans-serif`);
  s.setProperty("--body", `"${t.body}", "Heebo", sans-serif`);
  const id2 = "theme-fonts";
  let link = document.getElementById(id2);
  if (!link) { link = document.createElement("link"); link.id = id2; link.rel = "stylesheet"; document.head.appendChild(link); }
  link.href = FONT_URL([t.display, t.body, "Heebo"]);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t.hero;
  return t;
}

export const DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
export const DAYS_SHORT = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
export const PAY_METHODS = ["מזומן", "אשראי", "ביט", "פייבוקס", "העברה בנקאית", "אחר"];
export const STATUS = {
  pending: { name: "ממתין לאישור", color: "#C98A12" },
  confirmed: { name: "מאושר", color: "#2C6FB5" },
  done: { name: "בוצע", color: "#2E8B62" },
  noshow: { name: "לא הגיע", color: "#8A5A9E" },
  cancelled: { name: "בוטל", color: "#C24848" },
  block: { name: "חסום", color: "#7B8794" },
};

export const DEFAULT_HOURS = {
  0: { open: true, ranges: [[540, 1140]] },
  1: { open: true, ranges: [[540, 1140]] },
  2: { open: true, ranges: [[540, 1140]] },
  3: { open: true, ranges: [[540, 1140]] },
  4: { open: true, ranges: [[540, 1200]] },
  5: { open: true, ranges: [[480, 840]] },
  6: { open: false, ranges: [] },
};

// Firestore לא שומר מערך בתוך מערך: בשמירה כל טווח הופך ל-{f,t}, ובקריאה חוזר ל-[f,t]
export const hoursToStore = (h) => Object.fromEntries(Object.entries(h || {}).map(([d, v]) => [d, { open: !!v.open, ranges: (v.ranges || []).map((r) => Array.isArray(r) ? { f: r[0], t: r[1] } : r) }]));
export const hoursFromStore = (h) => Object.fromEntries(Object.entries(h || {}).map(([d, v]) => [d, { open: !!v.open, ranges: (v.ranges || []).map((r) => Array.isArray(r) ? r : [r.f, r.t]) }]));

export const DEFAULT_TEMPLATES = {
  confirm: "היי {שם}, התור שלך ב{עסק} אושר ✅\n{שירות}\n📅 {יום} {תאריך} בשעה {שעה}\n📍 {כתובת}\nלצפייה או ביטול: {קישור}",
  reminder: "היי {שם}, תזכורת לתור מחר ב{עסק} ⏰\n{שירות}\n📅 {יום} {תאריך} בשעה {שעה}\nמחכים לך! אם משהו השתנה: {קישור}",
  cancel: "היי {שם}, התור שלך ב{עסק} ל{יום} {תאריך} בשעה {שעה} בוטל.\nלקביעת תור חדש: {הזמנה}",
  thanks: "תודה שבאת, {שם} 🙏\nשמחנו לראות אותך ב{עסק}. לתור הבא: {הזמנה}",
};

// ---------- עזרי זמן ----------
export const pad = (n) => String(n).padStart(2, "0");
export const hm = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const parseHM = (s) => { const [h, m] = String(s).split(":").map(Number); return h * 60 + (m || 0); };
export const dayStart = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const sameDay = (a, b) => dayStart(a).getTime() === dayStart(b).getTime();
export const fmtDate = (ms) => { const d = new Date(ms); return `${d.getDate()}.${d.getMonth() + 1}`; };
export const fmtDateFull = (ms) => { const d = new Date(ms); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`; };
export const fmtTime = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const dayName = (ms) => DAYS[new Date(ms).getDay()];
export const isoDate = (d) => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
export const money = (n) => "₪" + Math.round(Number(n) || 0).toLocaleString("he-IL");

// ---------- טלפון ווואטסאפ ----------
export function normPhone(p) {
  let d = String(p || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "972" + d.slice(1);
  return d;
}
export const validPhone = (p) => /^0?5\d{8}$|^972\d{8,9}$|^0[2-9]\d{7}$/.test(String(p || "").replace(/[\s-]/g, ""));
export const waLink = (phone, text) => `https://wa.me/${normPhone(phone)}?text=${encodeURIComponent(text || "")}`;
export const telLink = (phone) => `tel:${String(phone || "").replace(/[^\d+]/g, "")}`;

export function fillTemplate(tpl, appt, biz, origin = location.origin) {
  const map = {
    "שם": (appt.clientName || "").split(" ")[0],
    "עסק": biz.name || "",
    "שירות": appt.serviceName || "",
    "יום": appt.start ? dayName(appt.start) : "",
    "תאריך": appt.start ? fmtDate(appt.start) : "",
    "שעה": appt.start ? fmtTime(appt.start) : "",
    "כתובת": biz.address || "",
    "קישור": appt.id ? `${origin}/b/${biz.slug}?a=${appt.id}` : "",
    "הזמנה": `${origin}/b/${biz.slug}`,
  };
  return String(tpl || "").replace(/\{([^}]+)\}/g, (m, k) => (k in map ? map[k] : m)).replace(/\n📍 \n/, "\n");
}

// ---------- חישוב שעות פנויות ----------
// hours: לפי יום בשבוע; busy: [{start,end}]; מחזיר רשימת דקות-מתחילת-יום פנויות
export function freeSlots({ date, hours, duration, busy, step = 15, minNoticeMin = 60, now = Date.now() }) {
  const ds = dayStart(date).getTime();
  const h = hours?.[new Date(date).getDay()];
  if (!h || !h.open) return [];
  const out = [];
  for (const [from, to] of h.ranges || []) {
    for (let m = from; m + duration <= to; m += step) {
      const s = ds + m * 60000, e = s + duration * 60000;
      if (s < now + minNoticeMin * 60000) continue;
      if (busy.some((b) => s < b.end && e > b.start)) continue;
      out.push(m);
    }
  }
  return out;
}

export function rid(n = 22) {
  const a = new Uint8Array(n); crypto.getRandomValues(a);
  const ch = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return [...a].map((b) => ch[b % ch.length]).join("");
}
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// קובץ יומן (ics) להוספת התור ליומן בטלפון
export function icsFor(appt, biz) {
  const f = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//nihul-hazman//he", "BEGIN:VEVENT",
    `UID:${appt.id}@nihul-hazman`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(appt.start)}`, `DTEND:${f(appt.end)}`,
    `SUMMARY:${appt.serviceName} - ${biz.name}`, `LOCATION:${biz.address || ""}`,
    "BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", "DESCRIPTION:תזכורת לתור", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}
