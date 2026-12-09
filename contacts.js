// אנשי קשר לשליחת מיילים: רשימה אישית לכל סוכן, ורשימה משותפת שהמנהל מנהל.
import { CONTACT_ROLES } from "./specs.js";
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

const EMAIL_RE = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
function guessRole(txt) {
  const t = String(txt || "").toLowerCase();
  if (/api|פיתוח|מפתח/.test(t)) return "api";
  if (/impl|מיישמ|יישום|הטמעה/.test(t)) return "impl";
  if (/coord|מתאמ|תיאום/.test(t)) return "coord";
  if (/all|הכל|כולם|כללי/.test(t)) return "all";
  return "none";
}
// קריאה אוטומטית של קובץ: CSV / Excel שנשמר כ-CSV, vCard (vcf), או טקסט מודבק
export function parseContacts(text) {
  const out = [];
  const src = String(text || "").replace(/^\uFEFF/, "");
  if (/BEGIN:VCARD/i.test(src)) {
    for (const card of src.split(/END:VCARD/i)) {
      const em = card.match(/^EMAIL[^:]*:(.+)$/im)?.[1]?.trim();
      if (!em || !EMAIL_RE.test(em)) continue;
      let nm = card.match(/^FN[^:]*:(.+)$/im)?.[1]?.trim();
      if (!nm) { const n = card.match(/^N[^:]*:(.+)$/im)?.[1]; if (n) nm = n.split(";").slice(0, 2).reverse().join(" ").trim(); }
      const role = guessRole(card.match(/^(TITLE|ROLE|NOTE)[^:]*:(.+)$/im)?.[2]);
      out.push({ name: nm || "", email: em.match(EMAIL_RE)[0], role });
    }
    return out;
  }
  for (const line of src.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = line.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
    const ei = cells.findIndex((c) => EMAIL_RE.test(c));
    if (ei < 0) continue;            // שורת כותרת או שורה בלי מייל
    const others = cells.filter((_, i) => i !== ei && cells[i]);
    const name = others.find((c) => !/^(api|impl|all|none)$/i.test(c) && guessRole(c) === "none") || "";
    out.push({ name, email: cells[ei].match(EMAIL_RE)[0], role: guessRole(others.join(" ")) });
  }
  return out;
}
function mergeContacts(base, add) {
  const map = new Map(base.map((c) => [c.email.toLowerCase(), c]));
  for (const c of add) {
    const k = c.email.toLowerCase(), p = map.get(k);
    map.set(k, p ? { ...p, name: p.name || c.name, role: p.role !== "none" ? p.role : c.role } : c);
  }
  return [...map.values()];
}
const drafts = {};
export function buildContactsUI(box, opts) {
  const { key, save: saveFn, title } = opts;
  const rebuild = () => buildContactsUI(box, opts);
  if (!drafts[key]) drafts[key] = opts.fresh().map((c) => ({ ...c }));
  let cDraft = drafts[key];
  box.replaceChildren();
  const wrap = el("div", "tpl contacts");
  const msg = el("span", "save-msg", "");
  const dirty = () => { msg.textContent = "יש שינויים שלא נשמרו"; };

  const c1 = el("div", "card");
  c1.append(el("h3", "", "העלאת אנשי קשר"));
  c1.append(el("p", "hint2", "קובץ CSV (גם מ-Excel), כרטיס איש קשר vcf, או טקסט מודבק. המערכת מזהה לבד מייל ושם, ותפקיד אם כתוב (API, מיישמים, הכל). כתובת שכבר קיימת לא תיכפל."));
  const file = document.createElement("input"); file.type = "file"; file.accept = ".csv,.vcf,.txt,text/csv,text/vcard"; file.className = "hidden";
  const pick = el("button", "cta", "בחירת קובץ"); pick.type = "button";
  pick.addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const f = file.files?.[0]; if (!f) return;
    const found = parseContacts(await f.text());
    const before = cDraft.length;
    cDraft = drafts[key] = mergeContacts(cDraft, found);
    file.value = "";
    rebuild();
    box.querySelector(".save-msg").textContent = found.length ? `נקראו ${found.length} אנשי קשר, ${cDraft.length - before} חדשים. לחץ שמירה` : "לא נמצאו כתובות מייל בקובץ";
  });
  const paste = document.createElement("textarea"); paste.className = "paste"; paste.rows = 3; paste.placeholder = "או הדבק כאן: שם, מייל, תפקיד (שורה לכל איש קשר)";
  const pasteBtn = el("button", "btn2 sm", "הוספה מהטקסט"); pasteBtn.type = "button";
  pasteBtn.addEventListener("click", () => {
    const found = parseContacts(paste.value);
    if (!found.length) { msg.textContent = "לא נמצאו כתובות מייל בטקסט"; return; }
    cDraft = drafts[key] = mergeContacts(cDraft, found); rebuild();
    box.querySelector(".save-msg").textContent = `נוספו ${found.length}. לחץ שמירה`;
  });
  c1.append(el("div", "c-row", ""), paste);
  c1.querySelector(".c-row").append(pick, pasteBtn, file);

  const c2 = el("div", "card wide");
  c2.append(el("h3", "", `${title} (${cDraft.length})`));
  c2.append(el("p", "hint2", "התפקיד קובע מי ייבחר מראש בשליחת המייל: מנהל ה-API, מנהל המיישמים או המתאמת. מקבל הכל מתווסף למייל של הכל יחד. במסך הסיום אפשר לבחור כל איש קשר מהרשימה."));
  const table = el("div", "c-list");
  cDraft.forEach((c, idx) => {
    const r = el("div", "c-item");
    const nm = document.createElement("input"); nm.type = "text"; nm.value = c.name || ""; nm.placeholder = "שם"; nm.setAttribute("aria-label", "שם");
    nm.addEventListener("input", () => { c.name = nm.value; dirty(); });
    const em = document.createElement("input"); em.type = "email"; em.value = c.email; em.dir = "ltr"; em.setAttribute("aria-label", "מייל");
    em.addEventListener("input", () => { c.email = em.value.trim(); dirty(); });
    const rl = document.createElement("select"); rl.setAttribute("aria-label", "תפקיד");
    for (const [k, v] of Object.entries(CONTACT_ROLES)) rl.append(new Option(v, k, false, c.role === k));
    rl.addEventListener("change", () => { c.role = rl.value; dirty(); });
    const del = el("button", "btn2 sm danger", "הסרה"); del.type = "button";
    del.addEventListener("click", () => { cDraft.splice(idx, 1); rebuild(); box.querySelector(".save-msg").textContent = "הוסר. לחץ שמירה"; });
    r.append(nm, em, rl, del);
    table.append(r);
  });
  if (!cDraft.length) table.append(el("p", "admin-empty", "אין עדיין אנשי קשר. העלה קובץ או הוסף ידנית."));
  const add = el("button", "btn2 sm", "+ איש קשר"); add.type = "button";
  add.addEventListener("click", () => { cDraft.push({ name: "", email: "", role: "none" }); rebuild(); box.querySelector(".c-item:last-of-type input")?.focus(); });
  const row = el("div", "save-row");
  const save = el("button", "cta", opts.saveLabel || "שמירה"); save.type = "button";
  save.addEventListener("click", async () => {
    const clean = cDraft.map((c) => ({ name: (c.name || "").trim(), email: (c.email || "").trim(), role: c.role || "none" }));
    const bad = clean.filter((c) => !EMAIL_RE.test(c.email));
    if (bad.length) { msg.textContent = `יש ${bad.length} שורות בלי מייל תקין`; return; }
    save.disabled = true; msg.textContent = "שומר...";
    try { await saveFn(mergeContacts([], clean)); drafts[key] = null; rebuild(); box.querySelector(".save-msg").textContent = "נשמר"; }
    catch (e) { msg.textContent = e?.code === "permission-denied" ? "אין הרשאה לשמור" : "השמירה נכשלה"; save.disabled = false; }
  });
  const reset = el("button", "btn2 sm", "ביטול שינויים"); reset.type = "button";
  reset.addEventListener("click", () => { drafts[key] = null; rebuild(); });
  row.append(save, reset, msg);
  c2.append(table, add, row);
  wrap.append(c1, c2);
  box.append(wrap);
}

