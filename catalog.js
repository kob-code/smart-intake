// נתוני הבסיס של האפיון: ERP, מוצרים, ותגים.
export const TYPE_LABEL = { new: "לקוח חדש", existing: "לקוח קיים" };

// תגים: אותיות על רקע צבעוני בלבד. אפשר להחליף בלוגו רשמי על ידי מילוי השדה logo
// (למשל logo: "erp/priority.png"), והקובץ יוצג במקום האותיות.
export const ERPS = [
  { id: "one",          name: "ONE",      mono: "ONE", colors: ["#26a69a", "#00796b"], logo: "icons/erp/one.svg" },
  { id: "priority",     name: "Priority", mono: "Pr",  colors: ["#42a5f5", "#1565c0"], logo: "icons/erp/priority.svg" },
  { id: "priorityzoom", name: "Priority Zoom", mono: "Pz", base: "priority", colors: ["#26c6da", "#00838f"], logo: "icons/erp/priorityzoom.svg" },
  { id: "sap",          name: "SAP",      mono: "SAP", colors: ["#7986cb", "#3949ab"], logo: "icons/erp/sap.svg",
    dbs: [{ id: "sql", label: "SQL" }, { id: "hana", label: "HANA" }] },
  { id: "hashavshevet", name: "חשבשבת",   mono: "חש",  colors: ["#ffb74d", "#ef6c00"], logo: "icons/erp/hashavshevet.svg" },
  { id: "financit",     name: "פיננסית (אלמוג)",  mono: "פי",  colors: ["#f06292", "#c2185b"], logo: "icons/erp/financit.svg" },
  { id: "nesher",       name: "נשר",      mono: "נש",  colors: ["#81c784", "#2e7d32"], logo: "icons/erp/nesher.svg" },
  { id: "cav",          name: "קו מערכות", mono: "CAV", base: "one", colors: ["#333", "#111"], logo: "icons/erp/cav.svg" },
  { id: "kodbina",      name: "קוד בינה",  mono: "קב",  base: "one", colors: ["#2aa5b8", "#0b5a78"], logo: "icons/erp/kodbina.svg" },
  { id: "other",        name: "אחר",      mono: "+",   colors: ["#90a4ae", "#546e7a"], logo: "icons/erp/other.svg", other: true },
];
export const erpById = (id) => ERPS.find((e) => e.id === id);
// ERP לוגי (Priority Zoom מתנהג כמו Priority)
export const erpBase = (id) => erpById(id)?.base || id;
// שם להצגה: כולל מסד נתונים (SAP) או שם חופשי (אחר)
export function erpLabel(c = {}) {
  const e = erpById(c.erp);
  if (!e) return "";
  let n = e.other ? (c.erpName?.trim() || e.name) : e.name;
  const db = e.dbs?.find((d) => d.id === c.erpDb);
  if (db) n += ` · ${db.label}`;
  return n;
}

// erps: באילו ERP המוצר נתמך (אם חסר: בכולם). מחוץ לרשימה הכרטיס אפור.
export const PRODUCTS = [
  { id: "smadar", logo: "icons/logos/smadar.svg",       name: "SMADAR" },
  { id: "send2erp", logo: "icons/logos/send2erp.svg",     name: "Send To ERP", erps: ["priority", "sap", "hashavshevet"] },
  { id: "docserver", logo: "icons/logos/docserver.svg",    name: "DocServer" },
  { id: "smadarmobile", logo: "icons/logos/smadarmobile.svg", name: "Smadar Mobile",
    subs: [{ id: "pro", label: "Pro" }, { id: "regular", label: "רגיל" }] },
  { id: "doccycle", logo: "icons/logos/doccycle.svg",     name: "DocCycle",
    multiSub: true, subs: [{ id: "qr", label: "QR" }, { id: "cycle", label: "סבב חתימות" }] },
  { id: "winsert", logo: "icons/logos/winsert.svg",      name: "WInsert", desc: "חשבוניות במייל" },
  { id: "docrelay", logo: "icons/logos/docrelay.svg",     name: "DocRelay", erps: ["priority"] },
  { id: "custom",       name: "מותאם אישית", rtl: true },
];
export const productById = (id) => PRODUCTS.find((p) => p.id === id);
export const supports = (pid, erp) => {
  const p = productById(pid);
  return !!p && (!p.erps || !erp || p.erps.includes(erp));
};
export const subList = (v) => (Array.isArray(v) ? v : v ? [v] : []);
export const hasSub = (v, id) => subList(v).includes(id);
export const subLabel = (pid, sid) => subList(sid).map((x) => productById(pid)?.subs?.find((o) => o.id === x)?.label ?? x).join(" + ");

export function makeBadge(erp, small = false) {
  const el = document.createElement("span");
  el.className = "badge" + (small ? " sm" : "");
  el.setAttribute("aria-hidden", "true");
  if (erp.logo) {
    const img = document.createElement("img");
    img.src = erp.logo; img.alt = "";
    el.appendChild(img);
  } else {
    el.textContent = erp.mono;
    el.style.background = `linear-gradient(135deg, ${erp.colors[0]}, ${erp.colors[1]})`;
  }
  return el;
}

// סימן לכל מוצר: אייקון על רקע צבעוני. כשיהיו לוגואים רשמיים: למלא logo (נתיב לקובץ) והוא יוצג במקום האייקון.
const G = {
  smadar:       '<path d="M4 7h16v4H4z"/><path d="M5 11v8h14v-8"/><path d="M10 15h4"/>',
  send2erp:     '<rect x="3" y="5" width="11" height="14" rx="2"/><path d="M14 12h7"/><path d="M18 8l3 4-3 4"/>',
  docserver:    '<rect x="4" y="4" width="16" height="6" rx="1.5"/><rect x="4" y="14" width="16" height="6" rx="1.5"/><path d="M8 7h.01M8 17h.01"/>',
  smadarmobile: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  doccycle:     '<path d="M20 8a8 8 0 0 0-14-2"/><path d="M5 3v3h3"/><path d="M4 16a8 8 0 0 0 14 2"/><path d="M19 21v-3h-3"/>',
  winsert:      '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  docrelay:     '<path d="M7 9V4h10v5"/><rect x="3" y="9" width="18" height="8" rx="2"/><rect x="7" y="14" width="10" height="6"/>',
  custom:       '<path d="M12 5v14M5 12h14"/>',
};
const COLORS = {
  smadar: "#0b7ec4", send2erp: "#6d4fd8", docserver: "#00946a", smadarmobile: "#d6177d",
  doccycle: "#e07b00", winsert: "#0e8f9e", docrelay: "#4a5ccf", custom: "#6b7686",
};
export function makeProductMark(id, size = 40) {
  const p = productById(id);
  const el = document.createElement("span");
  el.className = "pmark";
  el.style.setProperty("--s", size + "px");
  el.setAttribute("aria-hidden", "true");
  if (p?.logo) {
    const img = document.createElement("img");
    img.src = p.logo; img.alt = "";
    el.append(img);
  } else {
    el.style.background = COLORS[id] || "#6b7686";
    el.innerHTML = `<svg viewBox="0 0 24 24">${G[id] || G.custom}</svg>`;
  }
  return el;
}
