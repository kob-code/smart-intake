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
// רשימת אנשי קשר: כל שורה מציגה שם, מייל ותפקיד. הוספה, עריכה ומחיקה נשמרות מיד לכולם
let editing = null;   // מייל של השורה שבעריכה, או "new"
export function buildContactsUI(box, opts) {
  const { save: saveFn } = opts;
  const list = opts.fresh();
  const rebuild = () => buildContactsUI(box, opts);
  box.replaceChildren();
  const wrap = el("div", "clist");
  const bar = el("div", "cl-bar");
  const search = Object.assign(document.createElement("input"), { type: "search", className: "cl-search", placeholder: "חיפוש לפי שם או מייל" });
  search.setAttribute("aria-label", "חיפוש איש קשר");
  const addB = el("button", "cta cl-add", "+ איש קשר חדש"); addB.type = "button";
  addB.addEventListener("click", () => { editing = "new"; rebuild(); });
  bar.append(search, addB);
  const msg = el("p", "save-msg cl-msg", "");
  const ul = el("ul", "cl-items");

  const commit = async (next, okText) => {
    msg.textContent = "שומר...";
    try { await saveFn(mergeContacts([], next)); editing = null; rebuild(); box.querySelector(".cl-msg").textContent = okText; }
    catch (e) { msg.textContent = e?.code === "permission-denied" ? "אין הרשאה לשמור" : "השמירה נכשלה. נסה שוב"; }
  };

  const form = (c) => {
    const li = el("li", "cl-item editing");
    const nm = Object.assign(document.createElement("input"), { type: "text", value: c?.name || "", placeholder: "שם" });
    const em = Object.assign(document.createElement("input"), { type: "email", value: c?.email || "", placeholder: "מייל", dir: "ltr" });
    nm.setAttribute("aria-label", "שם"); em.setAttribute("aria-label", "מייל");
    const rl = document.createElement("select"); rl.setAttribute("aria-label", "תפקיד");
    for (const [k, v] of Object.entries(CONTACT_ROLES)) rl.append(new Option(v, k, false, (c?.role || "none") === k));
    const ok = el("button", "cta sm", c ? "שמירה" : "הוספה"); ok.type = "button";
    const cancel = el("button", "btn2 sm", "ביטול"); cancel.type = "button";
    cancel.addEventListener("click", () => { editing = null; rebuild(); });
    const go = () => {
      const email = em.value.trim();
      if (!EMAIL_RE.test(email)) { msg.textContent = "צריך מייל תקין"; em.focus(); return; }
      const item = { name: nm.value.trim(), email: email.match(EMAIL_RE)[0], role: rl.value };
      const rest = list.filter((x) => x.email.toLowerCase() !== (c?.email || item.email).toLowerCase() && x.email.toLowerCase() !== item.email.toLowerCase());
      commit([...rest, item], c ? "נשמר" : "נוסף");
    };
    ok.addEventListener("click", go);
    [nm, em].forEach((i) => i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } }));
    const f = el("div", "cl-form");
    f.append(nm, em, rl);
    const btns = el("div", "cl-btns"); btns.append(ok, cancel);
    li.append(f, btns);
    setTimeout(() => nm.focus(), 20);
    return li;
  };

  const paintList = () => {
    ul.replaceChildren();
    if (editing === "new") ul.append(form(null));
    const q = search.value.trim().toLowerCase();
    const shown = list.filter((c) => !q || (c.name || "").toLowerCase().includes(q) || c.email.toLowerCase().includes(q));
    for (const c of shown) {
      if (editing === c.email) { ul.append(form(c)); continue; }
      const li = el("li", "cl-item");
      const av = el("span", "cl-av", (c.name || c.email).trim().charAt(0).toUpperCase());
      const info = el("span", "cl-info");
      info.append(el("b", "", c.name || c.email), el("small", "", c.email));
      li.append(av, info);
      if (c.role && c.role !== "none") li.append(el("span", `cl-role r-${c.role}`, CONTACT_ROLES[c.role]));
      const ed = el("button", "btn2 sm", "עריכה"); ed.type = "button";
      ed.addEventListener("click", () => { editing = c.email; rebuild(); });
      const del = el("button", "btn2 sm danger", "מחיקה"); del.type = "button";
      let armed = false;
      del.addEventListener("click", () => {
        if (!armed) { armed = true; del.textContent = "למחוק?"; setTimeout(() => { armed = false; del.textContent = "מחיקה"; }, 3000); return; }
        commit(list.filter((x) => x !== c), "נמחק");
      });
      const act = el("span", "cl-act"); act.append(ed, del);
      li.append(act);
      ul.append(li);
    }
    if (!shown.length && editing !== "new") ul.append(el("li", "cl-empty", q ? "לא נמצא איש קשר" : "אין עדיין אנשי קשר. לחץ על איש קשר חדש"));
  };
  search.addEventListener("input", paintList);
  paintList();
  wrap.append(bar, msg, ul);
  box.append(wrap);
}
