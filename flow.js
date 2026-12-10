// זרימת האפיון: סוג לקוח -> פרטים -> מעבר -> מוצרים -> שאלות לכל מוצר -> סיכום -> סיום.
// המצב נשמר ב-sessionStorage, והאפיון עצמו נשמר כטיוטה דרך specs.js (מקומי + ענן).

const $ = (id) => document.getElementById(id);
import { log, setCustomerGetter } from "./events.js";
import { PRODUCTS, ERPS, productById, erpById, erpBase, erpLabel, subList, makeBadge, makeProductMark, TYPE_LABEL, supports, subLabel } from "./catalog.js";
import { isComplete, selectedIds, screenFor, screenComplete, pruneAnswers, SH_QUESTION, needsSH, getAnswer, setAnswer } from "./questions.js";
import { renderQuestions } from "./qui.js";
import { getContacts, onContacts, CONTACT_ROLES, defaultRecipient, coordReady, billingReady, emlFor, getPref, publishShare, shareUrl, cancelSpecDoc, restoreSpecDoc, saveSpec, getSpec, newSpecId, buildSummary, productLines, mailtoFor, ctxOf, STATUS } from "./specs.js";

const STORE = "si_flow";
const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const TICK = '<span class="tick"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg></span>';

const state = {
  type: null, name: "", code: "", erp: null, erpDb: null, erpName: "", step: 1, products: new Set(), subs: {},
  answers: {}, coord: {}, billing: {}, recips: {}, shareToken: null, qi: 0, wq: 0, specId: null, status: "draft", createdMs: 0, sentMs: 0,
};
let busy = false;
let transitionTimer = null;
let bound = false;
let hooks = { onSpecChange: () => {}, toast: () => {}, onSignOut: () => {} };

setCustomerGetter(() => ({ type: state.type, name: state.name, code: state.code, erp: state.erp, erpDb: state.erpDb, erpName: state.erpName, specId: state.specId }));
const ctx = () => ({ type: state.type, erp: erpBase(state.erp), zoom: state.erp === "priorityzoom", erpLabel: erpLabel(state), products: state.products, subs: state.subs, answers: state.answers });
const subName = subLabel;

/* ---------- אחסון ---------- */
function save() {
  try {
    sessionStorage.setItem(STORE, JSON.stringify({
      type: state.type, name: state.name, code: state.code, erp: state.erp, erpDb: state.erpDb, erpName: state.erpName,
      step: state.step === 3 ? 4 : state.step, products: [...state.products], subs: state.subs,
      answers: state.answers, coord: state.coord, billing: state.billing, recips: state.recips, shareToken: state.shareToken, qi: state.qi, wq: state.wq, specId: state.specId, status: state.status, createdMs: state.createdMs, sentMs: state.sentMs,
    }));
  } catch { /* ignore */ }
  persistSpec();
}
function load() {
  try {
    const s = JSON.parse(sessionStorage.getItem(STORE) || "null");
    if (!s) return;
    applySnapshot(s);
  } catch { /* ignore */ }
}
function applySnapshot(s) {
  state.type = s.type ?? null;
  state.name = s.name ?? "";
  state.code = s.code ?? "";
  state.erp = erpById(s.erp) ? s.erp : null;
  state.erpDb = erpById(state.erp)?.dbs?.some((d) => d.id === s.erpDb) ? s.erpDb : null;
  state.erpName = typeof s.erpName === "string" ? s.erpName : "";
  state.products = new Set((s.products ?? []).filter(productById));
  state.subs = {};
  for (const [k, v] of Object.entries(s.subs ?? {})) {
    const p = productById(k);
    const ok = subList(v).filter((x) => p?.subs?.some((o) => o.id === x));
    if (state.products.has(k) && ok.length) state.subs[k] = p.multiSub ? ok : ok[0];
  }
  state.answers = s.answers && typeof s.answers === "object" ? s.answers : {};
  state.coord = s.coord && typeof s.coord === "object" ? s.coord : {};
  state.billing = s.billing && typeof s.billing === "object" ? s.billing : {};
  state.shareToken = s.shareToken || null;
  state.recips = s.recips && typeof s.recips === "object" ? s.recips : {};
  state.qi = s.qi ?? 0;
  state.wq = s.wq ?? 0;
  state.specId = s.specId ?? null;
  state.status = s.status ?? "draft";
  state.createdMs = s.createdMs ?? 0;
  state.sentMs = s.sentMs ?? 0;
  state.step = s.step ?? 1;
}

// שמירת האפיון כטיוטה (מנוע ההיסטוריה). נשמר רק אחרי שיש לקוח ו-ERP
let persistTimer = null;
function specSnapshot() {
  return {
    id: state.specId, status: state.status, createdMs: state.createdMs, sentMs: state.sentMs || null,
    customer: { type: state.type, name: state.name, code: state.code, erp: state.erp, erpDb: state.erpDb, erpName: state.erpName },
    products: [...state.products], subs: state.subs, answers: state.answers, coord: state.coord, billing: state.billing, recips: state.recips, shareToken: state.shareToken,
  };
}
function persistSpec(now = false) {
  if (!(state.name && state.erp && state.step >= 4)) return;
  if (!state.specId) { state.specId = newSpecId(); state.createdMs = Date.now(); }
  const run = () => { persistTimer = null; saveSpec(specSnapshot()); hooks.onSpecChange(); };
  clearTimeout(persistTimer);
  if (now) run(); else persistTimer = setTimeout(run, 600);
}

/* ---------- בחירת ERP (גיליון נגלל) ---------- */
let sheetOpen = false;
let picked = false;

function paintErp() {
  const erp = erpById(state.erp);
  const val = $("erp-val");
  val.replaceChildren();
  if (erp) val.append(makeBadge(erp, true), Object.assign(document.createElement("span"), { textContent: erp.name }));
  $("erp-btn").classList.toggle("has", !!erp);
  paintErpExtra();
}

function paintErpExtra() {
  const erp = erpById(state.erp);
  const dbBox = $("erp-db"), otherBox = $("erp-other");
  dbBox.classList.toggle("hidden", !erp?.dbs);
  otherBox.classList.toggle("hidden", !erp?.other);
  if (erp?.dbs) {
    const g = dbBox.querySelector(".subs");
    g.replaceChildren();
    for (const d of erp.dbs) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "seg" + (state.erpDb === d.id ? " on" : "");
      b.setAttribute("role", "radio"); b.setAttribute("aria-checked", state.erpDb === d.id ? "true" : "false");
      b.textContent = d.label;
      b.addEventListener("click", () => { state.erpDb = d.id; log("erp_db_selected", { erp: erp.name, db: d.label }); paintErpExtra(); validate(); save(); });
      g.appendChild(b);
    }
  }
  if (erp?.other && document.activeElement !== $("erp-other-in")) $("erp-other-in").value = state.erpName;
}

function renderErpList() {
  const list = $("erp-list");
  list.replaceChildren();
  for (const e of ERPS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "opt" + (state.erp === e.id ? " sel" : "");
    b.setAttribute("role", "option");
    b.setAttribute("aria-selected", state.erp === e.id ? "true" : "false");
    b.dataset.id = e.id;
    b.append(makeBadge(e), Object.assign(document.createElement("span"), { className: "nm", textContent: e.name }));
    b.insertAdjacentHTML("beforeend", TICK);
    b.addEventListener("click", () => pickErp(e.id));
    list.appendChild(b);
  }
}

async function openSheet() {
  if (sheetOpen) return;
  sheetOpen = true;
  picked = false;
  log("erp_opened", {});
  renderErpList();
  const wrap = $("erp-sheet");
  wrap.classList.remove("hidden");
  $("erp-btn").setAttribute("aria-expanded", "true");
  document.body.style.overflow = "hidden";
  const rm = reduceMotion();
  wrap.querySelector(".backdrop").animate([{ opacity: 0 }, { opacity: 1 }], { duration: rm ? 1 : 220, fill: "both" });
  const sheet = wrap.querySelector(".sheet");
  const a = sheet.animate([{ transform: "translateY(100%)" }, { transform: "none" }],
    { duration: rm ? 1 : 360, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" });
  (wrap.querySelector(".opt.sel") || wrap.querySelector(".opt")).focus({ preventScroll: true });
  try { await a.finished; } catch { /* ignore */ }
}

async function closeSheet(returnFocus = true) {
  if (!sheetOpen) return;
  sheetOpen = false;
  if (!picked && !state.erp) log("erp_dismissed", {}, { hesitation: true });
  const wrap = $("erp-sheet");
  const rm = reduceMotion();
  wrap.querySelector(".backdrop").animate([{ opacity: 1 }, { opacity: 0 }], { duration: rm ? 1 : 180, fill: "both" });
  try {
    await wrap.querySelector(".sheet").animate([{ transform: "none" }, { transform: "translateY(100%)" }],
      { duration: rm ? 1 : 240, easing: "ease-in", fill: "both" }).finished;
  } catch { /* ignore */ }
  wrap.classList.add("hidden");
  $("erp-btn").setAttribute("aria-expanded", "false");
  document.body.style.overflow = "";
  if (returnFocus) $("erp-btn").focus({ preventScroll: true });
}

function pickErp(id) {
  const prev = state.erp;
  state.erp = id;
  if (prev !== id) { state.erpDb = null; state.erpName = ""; }
  picked = true;
  if (prev && prev !== id) log("erp_changed", { from: prev, fromName: erpById(prev)?.name, to: id, name: erpById(id)?.name }, { hesitation: true });
  else if (prev !== id) log("erp_selected", { erp: id, name: erpById(id)?.name });
  paintErp();
  validate();
  save();
  closeSheet();
}

function bindSheet() {
  $("erp-btn").addEventListener("click", openSheet);
  $("erp-backdrop").addEventListener("click", () => closeSheet());
  $("erp-sheet").addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); closeSheet(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const opts = [...$("erp-list").querySelectorAll(".opt")];
      const i = opts.indexOf(document.activeElement);
      const n = e.key === "ArrowDown" ? Math.min(opts.length - 1, i + 1) : Math.max(0, i - 1);
      opts[n].focus();
    }
  });
}

/* ---------- תצוגה ---------- */
const stepEl = (n) => document.querySelector(`.step[data-step="${n}"]`);
const STEP_P = { 1: 1, 2: 2, 3: 2, 4: 3, 5: 4, 6: 5, 7: 5 };

function paintProgress(n) {
  const p = STEP_P[n] ?? 1;
  document.querySelectorAll(".progress i").forEach((el, i) => el.classList.toggle("on", i < p));
  $("back").classList.toggle("off", n === 1 || n === 3 || n === 7);
  $("cancel-spec").classList.toggle("hidden", n === 1 || n === 3);
}

function paintChoices() {
  document.querySelectorAll(".choice").forEach((c) => c.classList.toggle("sel", c.dataset.type === state.type));
}

function paintCustomer() {
  $("chip-type-text").textContent = TYPE_LABEL[state.type] ?? "";
  $("cust-nm").textContent = state.name;
  $("cust-cd").replaceChildren("קוד לקוח: ", Object.assign(document.createElement("bdi"), { textContent: state.code || "ללא קוד" }));
  $("cust-av").textContent = (state.name.trim()[0] || "").toUpperCase();
  const erp = erpById(state.erp);
  const line = $("cust-erp");
  line.replaceChildren();
  if (erp) line.append(makeBadge(erp, true), Object.assign(document.createElement("span"), { textContent: erpLabel(state) }));
  $("t3b").textContent = state.name;
}

function paintProdNext() {
  const n = selectedIds(ctx()).length;
  $("prod-next").disabled = n === 0;
  $("prod-note").textContent = n ? `נבחרו ${n} מוצרים` : "סמן לפחות מוצר אחד כדי להמשיך";
}

function renderProducts() {
  const box = $("products");
  box.textContent = "";
  for (const p of PRODUCTS) {
    const ok = supports(p.id, erpBase(state.erp));
    if (!ok && state.products.has(p.id)) { state.products.delete(p.id); delete state.subs[p.id]; }
    const tile = document.createElement("div");
    tile.className = "tile" + (state.products.has(p.id) ? " sel" : "") + (ok ? "" : " off");
    tile.dataset.id = p.id;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tbtn";
    b.disabled = !ok;
    b.setAttribute("aria-pressed", state.products.has(p.id) ? "true" : "false");
    b.innerHTML = '<div class="nm"></div>' + (p.desc || !ok ? '<div class="ds"></div>' : "") + TICK;
    b.prepend(makeProductMark(p.id, 44));
    const nm = b.querySelector(".nm");
    nm.textContent = p.name;
    if (p.rtl) nm.classList.add("rtl");
    if (!ok) b.querySelector(".ds").textContent = "לא נתמך ב-ERP הזה";
    else if (p.desc) b.querySelector(".ds").textContent = p.desc;
    tile.appendChild(b);

    let subs = null;
    if (p.subs && ok) {
      subs = document.createElement("div");
      subs.className = "subs";
      subs.setAttribute("role", "radiogroup");
      subs.setAttribute("aria-label", p.name);
      for (const o of p.subs) {
        const sb = document.createElement("button");
        sb.type = "button";
        const isOn = () => subList(state.subs[p.id]).includes(o.id);
        sb.className = "seg" + (isOn() ? " on" : "");
        sb.setAttribute("role", p.multiSub ? "checkbox" : "radio");
        sb.setAttribute("aria-checked", isOn() ? "true" : "false");
        sb.dataset.sub = o.id;
        sb.textContent = o.label;
        sb.addEventListener("click", () => {
          const prev = state.subs[p.id];
          if (p.multiSub) {
            const cur = subList(prev);
            state.subs[p.id] = cur.includes(o.id) ? cur.filter((x) => x !== o.id) : [...cur, o.id];
            if (!state.subs[p.id].length) delete state.subs[p.id];
            log("sub_toggled", { product: p.name, name: o.label, on: isOn() });
          } else {
            if (prev && prev !== o.id) log("sub_changed", { product: p.name, from: prev, fromName: subName(p.id, prev), to: o.id, name: o.label }, { hesitation: true });
            else if (!prev) log("sub_selected", { product: p.name, to: o.id, name: o.label });
            state.subs[p.id] = o.id;
          }
          pruneAnswers(ctx());
          subs.querySelectorAll(".seg").forEach((x) => {
            const on = subList(state.subs[p.id]).includes(x.dataset.sub);
            x.classList.toggle("on", on);
            x.setAttribute("aria-checked", on ? "true" : "false");
          });
          save();
        });
        subs.appendChild(sb);
      }
      tile.appendChild(subs);
    }

    if (ok) b.addEventListener("click", () => {
      const on = !state.products.has(p.id);
      log(on ? "product_selected" : "product_deselected", { id: p.id, name: p.name }, { hesitation: !on });
      on ? state.products.add(p.id) : (state.products.delete(p.id), delete state.subs[p.id]);
      if (!on && subs) subs.querySelectorAll(".seg").forEach((x) => { x.classList.remove("on"); x.setAttribute("aria-checked", "false"); });
      pruneAnswers(ctx());
      tile.classList.toggle("sel", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      paintProdNext();
      save();
    });
    box.appendChild(tile);
  }
  paintProdNext();
}

function validate() {
  const e = erpById(state.erp);
  $("cust-next").disabled = !(state.name.trim() && e && (!e.dbs || state.erpDb) && (!e.other || state.erpName.trim()));
}

/* ---------- שאלות לכל מוצר ---------- */
const ids5 = () => selectedIds(ctx());
// מוצרים שיש בהם מה לשאול או לרשום (כולם, כי לכל אחד יש לפחות שורה אוטומטית או שאלה)

// תצוגת רשימה: כל השאלות של המוצר בעמוד אחד (הגדרה אישית)
function renderQList() {
  const ids = ids5();
  if (!ids.length) { go(4, "back"); return; }
  state.qi = Math.min(Math.max(0, state.qi), ids.length - 1);
  const pid = ids[state.qi];
  const p = productById(pid);
  $("pcount").textContent = `מוצר ${state.qi + 1} מתוך ${ids.length}`;
  $("ptitle").textContent = p.name;
  $("pmark").replaceChildren(makeProductMark(pid, 52));
  $("ptitle").dir = p.rtl ? "rtl" : "ltr";
  $("ptitle").style.textAlign = "right";
  const sub = state.subs[pid];
  $("psub").textContent = (sub ? `${subName(pid, sub)} · ` : "") + `${erpLabel(state)} · ${TYPE_LABEL[state.type] ?? ""}`;
  const paint = () => {
    $("q-next").disabled = !screenComplete(pid, ctx());
    $("q-next").textContent = state.qi === ids.length - 1 ? "לסיכום" : "המוצר הבא";
    save();
  };
  renderQuestions($("qbox"), pid, p.name, ctx(), { onChange: paint });
  paint();
}

// שאלה אחת בכל חלון: עונים, וממשיכים לחלון הבא. בסוף המוצר עוברים למוצר הבא
let advT = 0;
// החלון יושב ישירות ב-body, כדי שאנימציות של השלבים לא יזיזו אותו
function popEls() {
  const w = $("qwin"), bd = $("qwin-bd");
  if (w.parentElement !== document.body) document.body.append(bd, w);
  return { w, bd };
}
function showPopup() {
  const { w, bd } = popEls();
  if (!w.classList.contains("hidden")) return false;
  w.classList.remove("hidden"); bd.classList.remove("hidden");
  if (!reduceMotion()) {
    bd.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
    w.animate([{ opacity: 0, scale: ".96" }, { opacity: 1, scale: "1" }], { duration: 200, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  return true;
}
function hidePopup() {
  clearTimeout(advT);
  const { w, bd } = popEls();
  if (w.classList.contains("hidden")) return;
  const done = () => { w.classList.add("hidden"); bd.classList.add("hidden"); };
  if (reduceMotion()) { done(); return; }
  bd.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: "ease-in" });
  w.animate([{ opacity: 1, scale: "1" }, { opacity: 0, scale: ".97" }], { duration: 140, easing: "ease-in" }).onfinish = done;
}
function renderQ(dir = 0) {
  clearTimeout(advT);
  const popup = getPref("qmode") !== "list";
  if (!popup) hidePopup();
  $("qbox").classList.toggle("hidden", popup);
  $("q-next").classList.toggle("hidden", popup);
  if (!popup) { state.wq = 0; renderQList(); return; }
  const ids = ids5();
  if (!ids.length) { go(4, "back"); return; }
  state.qi = Math.min(Math.max(0, state.qi), ids.length - 1);
  const pid = ids[state.qi];
  const p = productById(pid);
  $("pcount").textContent = `מוצר ${state.qi + 1} מתוך ${ids.length}`;
  $("ptitle").textContent = p.name;
  $("pmark").replaceChildren(makeProductMark(pid, 52));
  $("ptitle").dir = p.rtl ? "rtl" : "ltr";
  $("ptitle").style.textAlign = "right";
  const sub = state.subs[pid];
  $("psub").textContent = (sub ? `${subName(pid, sub)} · ` : "") + `${erpLabel(state)} · ${TYPE_LABEL[state.type] ?? ""}`;

  const sc = screenFor(pid, ctx());
  const qs = sc.questions;
  if (state.wq === -1) state.wq = qs.length - 1;      // חזרה מהמוצר הבא: לשאלה האחרונה
  state.wq = Math.min(Math.max(0, state.wq || 0), Math.max(0, qs.length - 1));
  const qq = qs[state.wq];
  const last = state.wq >= qs.length - 1;
  const lastProduct = state.qi === ids.length - 1;

  const opened = showPopup();
  const win = $("qwin");
  win.replaceChildren();
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  const top = mk("div", "qw-top");
  const hd = mk("div", "qw-hd");
  const pm = mk("span", "qw-pm"); pm.append(makeProductMark(pid, 30));
  const tt = mk("div", "qw-tt");
  tt.append(mk("b", "", p.name), mk("span", "qw-count", `${ids.length > 1 ? `מוצר ${state.qi + 1}/${ids.length} · ` : ""}שאלה ${state.wq + 1} מתוך ${qs.length}`));
  hd.append(pm, tt);
  top.append(hd);
  const dots = mk("div", "qw-dots");
  qs.forEach((x, i) => { const d = mk("i", i < state.wq ? "done" : i === state.wq ? "cur" : ""); d.dataset.q = x.id; d.title = x.label; dots.append(d); });
  top.append(dots);
  win.append(top);
  const autos = [...sc.auto, ...(sc.connNote ? [sc.connNote] : [])];
  if (autos.length && (state.wq === 0 || last)) {
    const info = mk("div", "autos");
    info.append(mk("div", "autos-t", "נרשם אוטומטית"));
    for (const a of autos) info.append(mk("div", "auto", "✓ " + a));
    win.append(info);
  }
  const box = mk("div", "qw-q");
  win.append(box);
  const foot = mk("div", "qw-foot");
  const prev = mk("button", "btn2 qw-prev", "הקודם"); prev.type = "button";
  const x = mk("button", "icon-btn qw-x"); x.type = "button"; x.setAttribute("aria-label", "חזרה לבחירת המוצרים");
  x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  x.addEventListener("click", () => go(4, "back"));
  top.append(x);
  const chg = mk("button", "link-btn qw-chg", "+ הוספה או שינוי של מוצרים"); chg.type = "button";
  chg.addEventListener("click", () => $("q-products").click());
  const nextB = mk("button", "cta qw-next", last ? (lastProduct ? "לסיכום" : "למוצר הבא") : "הבא"); nextB.type = "button";
  foot.append(prev, nextB);
  win.append(foot, chg);

  const ok = () => !qq || isComplete(qq, getAnswer(ctx(), pid, qq));
  const paintBtn = () => { nextB.disabled = !ok(); save(); };
  const advance = () => { if (ok()) qNext(); };
  renderQuestions(box, pid, p.name, ctx(), {
    only: qq,
    onChange: () => {
      paintBtn();
      const v = getAnswer(ctx(), pid, qq);
      // בחירה אחת (כן/לא, אפשרות יחידה, "לא יודע"): ממשיכים לבד
      if ((qq.type === "yesno" || qq.type === "single" || v === "dk") && v !== undefined) {
        clearTimeout(advT); advT = setTimeout(advance, 180);
      }
    },
  });
  paintBtn();
  prev.addEventListener("click", qPrev);
  nextB.addEventListener("click", advance);
  $("q-next").disabled = !ok();
  // מעבר בין שאלות: רק התוכן זז, החלון נשאר במקום
  if (dir && !opened && !reduceMotion()) {
    box.animate([{ opacity: 0, transform: `translateX(${dir > 0 ? -24 : 24}px)` }, { opacity: 1, transform: "none" }], { duration: 180, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  setTimeout(() => box.querySelector("input, textarea")?.focus({ preventScroll: true }), 30);
}

function qNext() {
  if (busy) return;
  const qs = screenFor(ids5()[state.qi], ctx()).questions;
  if (state.wq < qs.length - 1) { state.wq++; save(); renderQ(1); return; }
  state.wq = 0;
  const ids = ids5();
  // מוצר הבא בתוך אותו חלון, בלי להחליף מסך
  if (state.qi < ids.length - 1) { log("product_done", { name: productById(ids[state.qi]).name }); state.qi++; save(); renderQ(1); return; }
  $("q-next").disabled = false;
  nextQ();
}
function qPrev() {
  if (busy) return;
  try {
    const pid = ids5()[state.qi]; const qq = screenFor(pid, ctx()).questions[state.wq];
    log("back", { from: 5, product: productById(pid)?.name, q: qq?.label || "" }, { hesitation: true });
  } catch { log("back", { from: 5 }, { hesitation: true }); }
  if (state.wq > 0) { state.wq--; save(); renderQ(-1); return; }
  if (state.qi > 0) { state.qi--; state.wq = -1; save(); renderQ(-1); }
  else go(4, "back");
}

async function nextQ() {
  if ($("q-next").disabled || busy) return;
  const ids = ids5();
  log("product_done", { name: productById(ids[state.qi]).name });
  if (state.qi < ids.length - 1) {
    state.qi++;
    save();
    await go(5, "fwd", { force: true });
  } else {
    go(6, "fwd");
  }
}

/* ---------- סיכום וסיום ---------- */
function renderSummary() {
  const c = ctx();
  const ids = ids5();
  $("sum-lead").textContent = `${state.name} · ${erpLabel(state)} · ${TYPE_LABEL[state.type] ?? ""}`;
  const box = $("sum-box");
  box.replaceChildren();
  ids.forEach((pid, i) => {
    const p = productById(pid);
    const card = document.createElement("article");
    card.className = "sum";
    const h = document.createElement("h3");
    const nm = document.createElement("span"); nm.className = "sum-nm"; nm.dir = p.rtl ? "rtl" : "ltr";
    nm.append(makeProductMark(pid, 30), document.createTextNode(p.name));
    h.append(nm);
    if (state.subs[pid]) h.append(Object.assign(document.createElement("em"), { textContent: subName(pid, state.subs[pid]) }));
    card.append(h);
    const { rows, auto, connNote } = productLines(c, pid);
    for (const r of rows) {
      const d = document.createElement("div"); d.className = "r" + (r.dk ? " dk" : "");
      d.append(Object.assign(document.createElement("span"), { textContent: r.label }), Object.assign(document.createElement("span"), { textContent: r.value }));
      card.append(d);
    }
    for (const a of [...auto, ...(connNote ? [connNote] : [])]) {
      const d = document.createElement("div"); d.className = "r au";
      d.append(Object.assign(document.createElement("span"), { textContent: a }));
      card.append(d);
    }
    const eb = document.createElement("button"); eb.type = "button"; eb.className = "edit-p"; eb.textContent = "עריכה";
    eb.addEventListener("click", () => { log("summary_edit", { name: p.name }, { hesitation: true }); state.qi = i; state.wq = 0; save(); go(5, "back"); });
    card.append(eb);
    box.append(card);
  });
  const shBox = $("sh-box");
  shBox.replaceChildren();
  const paintFinish = () => { $("finish").disabled = needsSH(c) && !(c.answers.__shared || {}).sh; save(); };
  if (needsSH(c)) {
    // שאלת SH היא תשובה משותפת, כמו החיבור
    const fake = { ...SH_QUESTION, shared: true };
    renderQuestions(shBox, "__sh", "סיום", c, { onChange: paintFinish, only: fake });
  }
  paintFinish();
}

function finish() {
  if ($("finish").disabled || busy) return;
  state.status = "completed";
  persistSpec(true);
  save();
  log("spec_completed", { products: ids5().map((i) => productById(i).name) });
  hooks.toast("האפיון הושלם. הוא עדיין לא נשלח למנהל.");
  go(7, "fwd");
}

const mkEl = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

// נמענים: לכל תפקיד בוחרים איש קשר מהרשימה הכללית
function paintRecipients() {
  const box = $("d-recips");
  box.replaceChildren(mkEl("div", "dc-t", "למי לשלוח"));
  const list = getContacts();
  const rel = doneSum?.rel || {};
  // רק מי שיש לו מה לעשות באפיון הזה
  const roles = [["api", "מנהל ה-API"], ["impl", "מנהל המיישמים"], ["coord", "מתאמת"]].filter(([r]) => rel[r]);
  box.classList.toggle("hidden", !roles.length);
  for (const [role, label] of roles) {
    const row = mkEl("label", "rc-row");
    row.append(mkEl("span", "rc-l", label));
    const sel = document.createElement("select");
    sel.dataset.role = role;
    const cur = state.recips[role] !== undefined ? state.recips[role] : defaultRecipient(role);
    sel.append(new Option(list.length ? "בחירה מאנשי הקשר" : "אין אנשי קשר. מוסיפים בתפריט אנשי קשר", ""));
    const sorted = [...list].sort((x, y) => (y.role === role) - (x.role === role));
    for (const c of sorted) sel.append(new Option(`${c.name || c.email}${c.role === role ? "" : c.role !== "none" ? ` (${CONTACT_ROLES[c.role]})` : ""} · ${c.email}`, c.email));
    if (cur && ![...sel.options].some((o) => o.value === cur)) sel.append(new Option(cur, cur));
    sel.value = cur || "";
    sel.addEventListener("change", () => { state.recips = { ...state.recips, [role]: sel.value }; log("recipient_set", { role }); persistSpec(true); renderDone(); });
    row.append(sel);
    box.append(row);
  }
}

// חיוב: נרשם במייל של מנהל ה-API
function paintBilling() {
  const box = $("d-bill");
  const b = state.billing;
  box.replaceChildren(mkEl("div", "dc-t", "חיוב"));
  const setB = (patch) => { state.billing = { ...state.billing, ...patch }; log("billing_set", { keys: Object.keys(patch) }); persistSpec(true); renderDone(); };
  const q = mkEl("div", "co-q");
  q.append(mkEl("div", "co-t", "לרשום במייל כמה לחייב?"));
  const seg = mkEl("div", "co-seg");
  for (const [v, t] of [["yes", "כן"], ["no", "לא"]]) {
    const btn = mkEl("button", "ch" + (b.on === v ? " on" : ""), t); btn.type = "button";
    btn.addEventListener("click", () => setB({ on: b.on === v ? undefined : v }));
    seg.append(btn);
  }
  q.append(seg);
  box.append(q);
  if (b.on === "yes") {
    const row = mkEl("div", "bill-row");
    for (const [key, label] of [["monthly", "חיוב חודשי"], ["once", "חיוב חד פעמי"]]) {
      const f = mkEl("label", "bill-f");
      f.append(mkEl("span", "", label));
      const w = mkEl("span", "bill-in");
      const inp = Object.assign(document.createElement("input"), { type: "text", inputMode: "decimal", className: "txt", value: b[key] || "", placeholder: "0" });
      inp.setAttribute("aria-label", label);
      inp.addEventListener("input", () => { state.billing = { ...state.billing, [key]: inp.value.replace(/[^\d.,]/g, "") }; if (inp.value !== state.billing[key]) inp.value = state.billing[key]; });
      inp.addEventListener("change", () => setB({ [key]: state.billing[key] }));
      w.append(inp, mkEl("span", "cur", "₪"));
      f.append(w);
      row.append(f);
    }
    box.append(row);
    // אמצעי תשלום. "חיוב קיים" רק ללקוח קיים
    const pick = (key, label, opts) => {
      const pq = mkEl("div", "co-q");
      pq.append(mkEl("div", "co-t", label));
      const sg = mkEl("div", "co-seg");
      for (const [v, t] of opts) {
        const btn = mkEl("button", "ch" + (b[key] === v ? " on" : ""), t); btn.type = "button";
        btn.addEventListener("click", () => setB({ [key]: b[key] === v ? undefined : v }));
        sg.append(btn);
      }
      pq.append(sg);
      box.append(pq);
    };
    if (state.type === "existing") pick("useExisting", "להשתמש בחיוב הקיים?", [["yes", "כן"], ["no", "לא"]]);
    if (state.type !== "existing" || b.useExisting === "no") pick("method", "אמצעי תשלום", [["card", "כרטיס אשראי"], ["standing", "הוראת קבע"]]);
    box.append(mkEl("p", "hint2", "נכנס למייל של מנהל ה-API"));
  }
}

// תיאום: לשלוח למתאמת? יש חומרה? יש הצעת מחיר?
function paintCoord() {
  const box = $("d-coord");
  const c = state.coord;
  box.replaceChildren(mkEl("div", "dc-t", "תיאום התקנה"));
  const setC = (patch) => { state.coord = { ...state.coord, ...patch }; log("coord_set", { keys: Object.keys(patch) }); persistSpec(true); renderDone(); };
  const yn = (key, label) => {
    const q = mkEl("div", "co-q");
    q.append(mkEl("div", "co-t", label));
    const seg = mkEl("div", "co-seg");
    for (const [v, t] of [["yes", "כן"], ["no", "לא"]]) {
      const b = mkEl("button", "ch" + (c[key] === v ? " on" : ""), t); b.type = "button";
      b.addEventListener("click", () => setC({ [key]: c[key] === v ? undefined : v }));
      seg.append(b);
    }
    q.append(seg);
    box.append(q);
    return q;
  };
  const txt = (q, key, ph, label) => {
    const inp = Object.assign(document.createElement("input"), { type: "text", className: "txt co-in", value: c[key] || "", placeholder: ph });
    inp.setAttribute("aria-label", label);
    inp.addEventListener("change", () => setC({ [key]: inp.value.trim() }));
    inp.addEventListener("input", () => { state.coord = { ...state.coord, [key]: inp.value.trim() }; paintMailButtons(); });
    q.append(inp);
  };
  yn("send", "לשלוח לתיאום?");
  if (c.send === "yes") {
    // איש קשר אצל הלקוח לתיאום. רק השם חובה
    const cq = mkEl("div", "co-q co-contact");
    cq.append(mkEl("div", "co-t", "איש קשר לתיאום"));
    const grid = mkEl("div", "co-grid");
    for (const [key, ph, type, req] of [["contactName", "שם *", "text", true], ["contactPhone", "נייד", "tel", false], ["contactEmail", "מייל", "email", false]]) {
      const inp = Object.assign(document.createElement("input"), { type, className: "txt co-in", value: c[key] || "", placeholder: ph });
      inp.setAttribute("aria-label", ph.replace(" *", ""));
      if (req) inp.required = true;
      if (type !== "text") inp.dir = "ltr";
      inp.addEventListener("change", () => setC({ [key]: inp.value.trim() }));
      inp.addEventListener("input", () => { state.coord = { ...state.coord, [key]: inp.value.trim() }; paintMailButtons(); });
      grid.append(inp);
    }
    cq.append(grid);
    box.append(cq);
    const h = yn("hw", "האם יש חומרה שצריך?");
    if (c.hw === "yes") txt(h, "hwText", "איזו חומרה? (לא חובה)", "איזו חומרה");
    const qn = yn("quote", "האם יש הצעת מחיר?");
    if (c.quote === "yes") txt(qn, "quoteNo", "מספר הצעת המחיר", "מספר הצעת מחיר");
  }
}

// פורמט השליחה: הגדרה אישית. ברירת מחדל: טבלה במחשב, טקסט בטלפון
const isMobile = () => matchMedia("(pointer: coarse)").matches || innerWidth < 900;

// העתקה מהירה: כפתור לכל קהל (אפיון מלא, לקוח, וכל נמען בשמו)
function paintCopies() {
  const box = $("d-copies");
  const list = doneSum?.copies || [];
  box.replaceChildren(mkEl("div", "dc-t", "העתקה מהירה"));
  const row = mkEl("div", "cp-row");
  // הקישור לאפיון: מעתיקים רק אותו ושולחים למי שצריך
  const lb = mkEl("button", "cp-btn cp-link"); lb.type = "button";
  lb.append(mkEl("b", "", "קישור לאפיון"), mkEl("small", "", "צפייה והעתקה בדפדפן, בלי האפליקציה"));
  lb.addEventListener("click", async () => {
    ensureToken();
    let live = false;
    try { live = await publishShare(specSnapshot()); } catch { /* ignore */ }
    const url = shareUrl(specSnapshot());
    const ok = await copyText(url);
    log("link_copied", { live });
    lb.classList.add("done"); setTimeout(() => lb.classList.remove("done"), 1600);
    hooks.toast(!live ? "אין חיבור כרגע. הקישור יעבוד אחרי שליחה עם חיבור" : ok ? "הקישור הועתק. אפשר להדביק ולשלוח" : url, 6000);
  });
  row.append(lb);
  for (const c of list) {
    const b = mkEl("button", "cp-btn"); b.type = "button";
    b.append(mkEl("b", "", c.label), mkEl("small", "", c.k === "spec" ? "כל המוצרים והתשובות" : c.k === "customer" ? "סיכום בלי הוראות פנימיות" : "פרטי הלקוח ומה לבצע"));
    b.addEventListener("click", async () => {
      const ok = await copyHtml(c.html, c.text);
      log("text_copied", { k: c.k });
      b.classList.add("done"); setTimeout(() => b.classList.remove("done"), 1600);
      hooks.toast(ok ? `הועתק: ${c.label}. אפשר להדביק בכל מקום` : "ההעתקה נכשלה");
    });
    row.append(b);
  }
  box.append(row);
}

// בטלפון תמיד טקסט: אין שם Outlook שפותח קובץ טיוטה
function mailFormat() {
  if (isMobile()) return "text";
  const f = getPref("mailFormat");
  if (f === "table" || f === "text") return f;
  return "table";
}

let doneSum = null;
function paintMailButtons() {
  const spec = specSnapshot();
  const hasApi = doneSum.groups.api.length > 0, hasImpl = doneSum.groups.impl.length > 0;
  const ba = $("d-mail-api"), bi = $("d-mail-impl"), bc = $("d-mail-coord");
  const billOk = billingReady(spec);
  ba.disabled = !hasApi || !billOk; bi.disabled = !hasImpl;
  ba.textContent = !hasApi ? "אין פעולות למנהל ה-API" : billOk ? "שלח למנהל ה-API" : "שלח למנהל ה-API (חסר אמצעי תשלום)";
  bi.textContent = hasImpl ? "שלח למנהל המיישמים" : "אין פעולות למנהל המיישמים";
  // המתאמת תמיד יכולה לקבל את האפיון. אם ביקשו תיאום, צריך את פרטי התיאום
  const send = state.coord.send;
  bc.classList.remove("hidden");
  bc.disabled = send === "yes" && !coordReady(spec);
  bc.textContent = send === "yes" && !coordReady(spec) ? "שלח למתאמת (חסרים פרטי תיאום)" : "שלח למתאמת";
  $("d-mail").disabled = !billOk;
  $("d-mail").textContent = billOk ? "שלח הכל יחד" : "שלח הכל יחד (חסר אמצעי תשלום)";
}

function ensureToken() {
  if (state.shareToken) return;
  const r = crypto.getRandomValues(new Uint8Array(18));
  state.shareToken = Array.from(r, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 28);
  save();
}

function renderDone() {
  ensureToken();
  const spec = specSnapshot();
  $("done-lead").textContent = `${state.name} · ${erpLabel(state)}`;
  const sent = state.status === "sent";
  $("done-status").textContent = sent ? "נשלח" : "עדיין לא נשלח";
  $("done-status").classList.toggle("sent", sent);
  $("d-sent").classList.toggle("hidden", sent);
  const sm = buildSummary(spec);
  doneSum = sm;
  paintBilling();
  paintCoord();
  paintRecipients();
  paintCopies();
  paintMailButtons();
  const tabs = $("d-ptabs"), pv = $("d-prev");
  const paintPrev = (scope) => {
    const mm = sm.mails[scope];
    pv.replaceChildren();
    const hd = document.createElement("div"); hd.className = "mp-h";
    const line = (k, val) => { const d = document.createElement("div"); d.append(Object.assign(document.createElement("b"), { textContent: k + " " }), document.createTextNode(val)); return d; };
    hd.append(line("אל:", mm.to || "(לא הוגדר נמען, ייפתח מייל ריק)"));
    hd.append(line("נושא:", mm.subject));
    if (mailFormat() === "table") {
      const fr = Object.assign(document.createElement("iframe"), { className: "mp-frame", title: "תצוגת המייל" });
      fr.setAttribute("sandbox", "allow-same-origin");
      fr.srcdoc = mm.html;
      fr.addEventListener("load", () => { try { fr.style.height = fr.contentDocument.documentElement.scrollHeight + 4 + "px"; } catch { fr.style.height = "700px"; } });
      pv.append(hd, fr);
    } else pv.append(hd, Object.assign(document.createElement("pre"), { textContent: mm.body }));
  };
  tabs.replaceChildren();
  tabs.classList.remove("hidden");
  const defs = [["all", "הכל יחד"], ["api", "מנהל ה-API"], ["impl", "מנהל המיישמים"], ["coord", "מתאמת"]].filter(([k]) => k === "all" || sm.rel[k]);
  for (const [k, label] of defs) {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: label, className: k === "all" ? "on" : "" });
    b.dataset.k = k;
    b.addEventListener("click", () => { tabs.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); paintPrev(k); });
    tabs.append(b);
  }
  paintPrev("all");
  return spec;
}

// העתקה כ-HTML (טבלאות נשמרות בהדבקה ל-Outlook, Gmail ו-Word)
async function copyHtml(html, text) {
  try {
    if (window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
      return true;
    }
  } catch { /* fallback */ }
  try {
    const box = Object.assign(document.createElement("div"), { contentEditable: "true" });
    box.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    box.innerHTML = html.replace(/^[\s\S]*<body[^>]*>|<\/body>[\s\S]*$/g, "");
    document.body.append(box);
    const r = document.createRange(); r.selectNodeContents(box);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    const ok = document.execCommand("copy"); sel.removeAllRanges(); box.remove();
    if (ok) return true;
  } catch { /* ignore */ }
  return copyText(text);
}

async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* fallback */ }
  try {
    const ta = Object.assign(document.createElement("textarea"), { value: t });
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy"); ta.remove(); return ok;
  } catch { return false; }
}

/* ---------- מעברים ---------- */
async function animate(el, frames, opts) {
  if (!el.animate) return;
  try { await el.animate(frames, opts).finished; } catch { /* ignore */ }
}

// dir: "fwd" = קדימה, "back" = אחורה (הכיוון הפוך כי הממשק מימין לשמאל)
async function go(n, dir = "fwd", { instant = false, force = false } = {}) {
  if (busy) return;
  busy = true;
  if (n !== 5) hidePopup();
  clearTimeout(transitionTimer);
  const cur = document.querySelector(".step.active");
  const next = stepEl(n);
  const rm = reduceMotion();
  const dx = rm ? 0 : 36;
  const sign = dir === "fwd" ? 1 : -1;

  if (cur && (cur !== next || force) && !instant) {
    await animate(cur, [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: `translateX(${sign * dx}px)` },
    ], { duration: rm ? 100 : 140, easing: "ease-in" });
  }
  cur?.classList.remove("active");
  next.classList.add("active");
  const from = state.step;
  state.step = n;
  if (from !== n) log("step_view", { step: n, from });
  paintProgress(n);
  paintCustomer();
  if (n === 4) { renderProducts(); }
  if (n === 5) renderQ();
  if (n === 6) renderSummary();
  if (n === 7) renderDone();
  save();
  hooks.onStep?.(n);

  if (!instant) {
    await animate(next, [
      { opacity: 0, transform: `translateX(${-sign * dx}px)` },
      { opacity: 1, transform: "none" },
    ], { duration: rm ? 120 : 260, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  busy = false;
  next.querySelector("h2")?.focus({ preventScroll: true });
  window.scrollTo?.(0, 0);

  if (n === 3) playBurst();
  if (n === 2 && !instant) ($("cust-name").value ? $("cust-code") : $("cust-name")).focus({ preventScroll: true });
}

function playBurst() {
  const rm = reduceMotion();
  const logo = stepEl(3).querySelector(".logo");
  const ease = "cubic-bezier(.2,.8,.2,1)";
  if (!rm) {
    logo.animate([
      { transform: "scale(.3) rotate(-12deg)", opacity: 0 },
      { transform: "scale(1.12) rotate(3deg)", opacity: 1, offset: .6 },
      { transform: "scale(1) rotate(0)", opacity: 1 },
    ], { duration: 700, easing: ease, fill: "both" });
    ["ring1", "ring2"].forEach((id, i) => {
      $(id).animate([
        { transform: "scale(1)", opacity: .7 },
        { transform: "scale(1.9)", opacity: 0 },
      ], { duration: 1100, delay: 250 + i * 220, easing: "ease-out", fill: "both" });
    });
    ["t3", "t3b"].forEach((id, i) => {
      $(id).animate([
        { opacity: 0, transform: "translateY(14px)" },
        { opacity: 1, transform: "none" },
      ], { duration: 500, delay: 350 + i * 150, easing: ease, fill: "both" });
    });
  }
  transitionTimer = setTimeout(() => { if (state.step === 3) go(4, "fwd"); }, rm ? 500 : 1700);
}

/* ---------- אירועים ---------- */
function bind() {
  if (bound) return;
  bound = true;

  document.querySelectorAll(".choice").forEach((c) =>
    c.addEventListener("click", () => {
      if (busy) return;
      const prev = state.type;
      state.type = c.dataset.type;
      if (prev && prev !== state.type) { log("type_changed", { from: prev, to: state.type }, { hesitation: true }); pruneAnswers(ctx()); }
      else if (!prev) log("type_selected", { type: state.type });
      paintChoices();
      save();
      setTimeout(() => go(2, "fwd"), reduceMotion() ? 0 : 320);
    })
  );

  $("cust-name").addEventListener("input", (e) => { state.name = e.target.value; validate(); save(); });
  $("cust-code").addEventListener("input", (e) => { state.code = e.target.value; validate(); save(); });
  $("cust-name").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("cust-code").focus(); } });
  $("cust-code").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); state.erp ? next2() : openSheet(); } });
  $("cust-form").addEventListener("submit", (e) => e.preventDefault());
  bindSheet();
  $("erp-other-in").addEventListener("input", (e) => { state.erpName = e.target.value; validate(); save(); });
  $("cust-next").addEventListener("click", next2);

  $("back").addEventListener("click", () => {
    if (busy) return;
    log("back", { from: state.step }, { hesitation: true });
    if (state.step === 6) { state.qi = Math.max(0, ids5().length - 1); state.wq = -1; go(5, "back"); }
    else if (state.step === 5) {
      if (state.wq > 0) { state.wq--; save(); renderQ(-1); }
      else if (state.qi > 0) { state.qi--; state.wq = -1; save(); go(5, "back", { force: true }); } else go(4, "back");
    }
    else if (state.step === 4) go(2, "back");
    else if (state.step === 2) go(1, "back");
  });
  $("cust-edit").addEventListener("click", () => { log("customer_edit", {}, { hesitation: true }); go(2, "back"); });
  stepEl(3).addEventListener("click", () => { if (state.step === 3 && !busy) { clearTimeout(transitionTimer); log("transition_skipped", {}); go(4, "fwd"); } });

  $("prod-next").addEventListener("click", () => {
    if ($("prod-next").disabled || busy) return;
    log("products_done", { products: ids5().map((i) => productById(i).name) });
    pruneAnswers(ctx());
    const c = ctx();
    const ids = ids5();
    const open = ids.findIndex((pid) => !screenComplete(pid, c));
    if (state.fromEdit) {
      state.fromEdit = false;
      if (open === -1) { go(6, "fwd"); return; }
      state.qi = open; go(5, "fwd"); return;
    }
    state.qi = 0;
    go(5, "fwd");
  });
  $("q-next").addEventListener("click", nextQ);
  $("finish").addEventListener("click", finish);
  const editProducts = (where) => () => { log("products_edit", { from: where }, { hesitation: true }); state.fromEdit = true; save(); go(4, "back"); };
  $("sum-products").addEventListener("click", editProducts("summary"));
  $("q-products").addEventListener("click", editProducts("questions"));

  // פתיחת המייל.
  // טבלה (ברירת המחדל במחשב): קובץ טיוטה (eml עם X-Unsent). Outlook הקלאסי פותח אותו כמייל חדש
  // עם הנמענים, הנושא והגוף המעוצב, מוכן לשליחה. קישור mailto לא יכול לשאת טבלה, ו-Windows שולח אותו
  // לתוכנה שמוגדרת אצלו (לרוב Outlook החדש), ולכן לא משתמשים בו כאן.
  // טקסט: קישור mailto. אם הוא ארוך מדי, Outlook לא נפתח, ולכן גוף ארוך מועתק ללוח.
  const MAX_URL = 1800;
  const downloadEml = async (scope) => {
    const { blob, name } = await emlFor(specSnapshot(), scope);
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  // קישור ההעתקה במייל: מזהה אקראי ארוך, נשמר לפני שהמייל נפתח
  const ensureShare = async () => {
    ensureToken();
    try { await publishShare(specSnapshot()); } catch { /* בלי רשת: המייל נשלח בלי הקישור עובד */ }
  };
  const openMail = (scope) => async () => {
    const fmt = mailFormat();
    await ensureShare();
    const spec = specSnapshot();
    persistSpec(true);
    if (fmt === "table") {
      await downloadEml(scope);
      log("mail_opened", { scope, fmt: "eml" });
      hooks.toast("המייל נוצר. לחץ על הקובץ שירד והוא ייפתח ב-Outlook מוכן לשליחה", 9000);
      return;
    }
    const m = buildSummary(spec).mails[scope];
    // בטלפון: נמענים עם פסיק, והגוף תמיד בתוך המייל (אפליקציות המייל בטלפון מקבלות קישור ארוך)
    // במחשב: נקודה-פסיק ל-Outlook, וגוף ארוך מדי עובר דרך הלוח
    const mobile = isMobile();
    const sep = mobile ? "," : ";";
    let url = mailtoFor(spec, scope, { sep });
    let copied = false;
    if (!mobile && url.length > MAX_URL) { copied = await copyText(m.body); url = mailtoFor(spec, scope, { body: false, sep }); }
    log("mail_opened", { scope, fmt, copied });
    window.location.href = url;
    if (copied) hooks.toast("המייל ארוך, אז הגוף הועתק. במייל שנפתח לחץ Ctrl+V", 9000);
  };
  $("d-mail").addEventListener("click", openMail("all"));
  $("d-mail-api").addEventListener("click", openMail("api"));
  $("d-mail-impl").addEventListener("click", openMail("impl"));
  $("d-mail-coord").addEventListener("click", openMail("coord"));
  $("d-eml")?.addEventListener("click", () => {
    const scope = $("d-ptabs").querySelector("button.on")?.dataset.k || "all";
    downloadEml(scope);
    log("mail_eml", { scope });
    hooks.toast("הקובץ ירד. פתיחה שלו ב-Outlook במחשב פותחת מייל חדש מוכן לשליחה", 7000);
  });
  $("d-copy-html")?.addEventListener("click", async () => {
    const scope = $("d-ptabs").querySelector("button.on")?.dataset.k || "all";
    const m = buildSummary(specSnapshot()).mails[scope];
    const ok = await copyHtml(m.html, m.body);
    log("mail_copied", { scope });
    hooks.toast(ok ? "המייל המעוצב הועתק. אפשר להדביק בכל תוכנת מייל" : "ההעתקה נכשלה");
  });
  $("d-copy").addEventListener("click", async () => {
    const ok = await copyText(buildSummary(specSnapshot()).text);
    log("spec_copied", {});
    hooks.toast(ok ? "האפיון הועתק" : "ההעתקה נכשלה");
  });
  $("d-sent").addEventListener("click", () => markSent());
  $("d-new").addEventListener("click", () => newSpec());
  $("cancel-spec").addEventListener("click", () => cancelCurrent());
}

export function markSent() {
  state.status = "sent"; state.sentMs = Date.now();
  persistSpec(true); save();
  log("spec_marked_sent", {});
  hooks.toast("סומן כנשלח");
  if (state.step === 7) renderDone();
}

function next2() {
  if ($("cust-next").disabled || busy) return;
  state.name = state.name.trim();
  state.code = state.code.trim();
  $("cust-name").value = state.name;
  $("cust-code").value = state.code;
  document.activeElement?.blur();
  const erpChanged = state.erp !== state.lastErp;
  state.lastErp = state.erp;
  if (erpChanged) pruneAnswers(ctx());
  log("customer_done", { erp: erpLabel(state) });
  go(3, "fwd");
}

function resetState() {
  Object.assign(state, { fromEdit: false, type: null, name: "", code: "", erp: null, erpDb: null, erpName: "", step: 1, products: new Set(), subs: {}, answers: {}, coord: {}, billing: {}, recips: {}, shareToken: null, qi: 0, wq: 0, specId: null, status: "draft", createdMs: 0, sentMs: 0, lastErp: null });
}

/* ---------- ממשק ציבורי ---------- */
export function initFlow(h = {}) { hooks = { ...hooks, ...h }; bind(); onContacts(() => { if (state.step === 7) renderDone(); }); }

function paintAll() {
  $("cust-name").value = state.name;
  $("cust-code").value = state.code;
  paintChoices();
  paintErp();
  renderProducts();
  validate();
}

export function startFlow() {
  clearTimeout(transitionTimer);
  busy = false;
  resetState();
  load();
  state.lastErp = state.erp;
  paintAll();
  document.querySelectorAll(".step").forEach((s) => s.classList.remove("active"));
  const ready = state.name && state.erp;
  const resume = state.step >= 4 && ready ? Math.min(state.step, 7)
               : state.step >= 2 && state.type ? 2 : 1;
  log("flow_start", { resumed: resume > 1 });
  go(resume === 3 ? 4 : resume, "fwd", { instant: true });
}

// ביטול האפיון הנוכחי והתחלה מחדש, עם אפקט, ועם 5 שניות לבטל את הביטול
const snapshotNow = () => ({
  type: state.type, name: state.name, code: state.code, erp: state.erp, erpDb: state.erpDb, erpName: state.erpName,
  step: state.step === 3 ? 4 : state.step, products: [...state.products], subs: JSON.parse(JSON.stringify(state.subs)),
  answers: JSON.parse(JSON.stringify(state.answers)), qi: state.qi, specId: state.specId, status: state.status, createdMs: state.createdMs, sentMs: state.sentMs,
});
function sparkle() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const host = document.querySelector("#app-view .stage");
  const r = host.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = Math.min(r.top + 160, innerHeight / 2);
  const colors = ["#00b4ff", "#ec008c", "#ffd400", "#7a4de8", "#00c389"];
  for (let i = 0; i < 18; i++) {
    const d = document.createElement("i");
    d.className = "spark";
    d.style.cssText = `left:${cx}px;top:${cy}px;background:${colors[i % colors.length]}`;
    document.body.appendChild(d);
    const a = (Math.PI * 2 * i) / 18, dist = 70 + Math.random() * 90;
    d.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * dist}px), calc(-50% + ${Math.sin(a) * dist}px)) scale(0)`, opacity: 0 }],
      { duration: 700 + Math.random() * 300, easing: "cubic-bezier(.2,.7,.2,1)" }).finished.then(() => d.remove(), () => d.remove());
  }
}
export async function cancelCurrent() {
  if (busy || state.step < 2) return;
  const snap = snapshotNow();
  const id = state.specId;
  clearTimeout(persistTimer);
  if (id) cancelSpecDoc(id);
  log("spec_cancelled", { step: snap.step, name: snap.name }, { hesitation: true });
  hooks.onSpecChange();
  const stage = document.querySelector("#app-view .stage");
  const rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let outAnim = null;
  if (!rm) { try { outAnim = stage.animate([{ opacity: 1, transform: "none", filter: "blur(0)" }, { opacity: 0, transform: "scale(.92) translateY(12px)", filter: "blur(8px)" }], { duration: 320, easing: "ease-in", fill: "both" }); await outAnim.finished; } catch { /* ignore */ } }
  newSpec();
  outAnim?.cancel();
  if (!rm) {
    try { stage.animate([{ opacity: 0, transform: "scale(1.06)", filter: "blur(10px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }], { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)" }); } catch { /* ignore */ }
    stage.querySelector('.step[data-step="1"]')?.classList.add("fresh");
    setTimeout(() => stage.querySelector('.step[data-step="1"]')?.classList.remove("fresh"), 1400);
    sparkle();
  }
  hooks.undoToast?.("האפיון בוטל", () => {
    if (id) restoreSpecDoc(id);
    log("spec_cancel_undone", { step: snap.step });
    clearTimeout(transitionTimer);
    busy = false;
    resetState();
    applySnapshot(snap);
    state.lastErp = state.erp;
    paintAll();
    save();
    document.querySelectorAll(".step").forEach((x) => x.classList.remove("active"));
    go(snap.step, "fwd", { instant: true });
    hooks.onSpecChange();
  });
}

// אפיון חדש (מתחיל מהמסך הראשון)
export function newSpec() {
  clearTimeout(transitionTimer);
  clearTimeout(persistTimer);
  busy = false;
  resetState();
  try { sessionStorage.removeItem(STORE); } catch { /* ignore */ }
  paintAll();
  log("flow_start", { resumed: false, fresh: true });
  go(1, "fwd", { instant: true });
}

// פתיחת אפיון מההיסטוריה: טיוטה ממשיכה לעריכה, אחרת מסך הסיום
export function openSpec(id) {
  const s = getSpec(id);
  if (!s) return false;
  clearTimeout(transitionTimer);
  busy = false;
  resetState();
  applySnapshot({
    type: s.customer.type, name: s.customer.name, code: s.customer.code, erp: s.customer.erp, erpDb: s.customer.erpDb, erpName: s.customer.erpName,
    products: s.products, subs: s.subs, answers: s.answers, coord: s.coord, billing: s.billing, recips: s.recips, shareToken: s.shareToken, specId: s.id, status: s.status,
    createdMs: s.createdMs, sentMs: s.sentMs,
    step: s.status === "draft" ? 4 : 7,
  });
  state.lastErp = state.erp;
  paintAll();
  log("spec_opened", { status: s.status });
  document.querySelectorAll(".step").forEach((x) => x.classList.remove("active"));
  go(state.step, "fwd", { instant: true });
  return true;
}

export const currentStep = () => state.step;
export const flowSpecId = () => state.specId;

export function resetFlow() {
  clearTimeout(transitionTimer);
  clearTimeout(persistTimer);
  sheetOpen = false; document.body.style.overflow = "";
  try { sessionStorage.removeItem(STORE); } catch { /* ignore */ }
  resetState();
}
