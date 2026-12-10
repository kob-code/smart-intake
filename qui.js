// ציור השאלות של מוצר אחד. כל שינוי שמשפיע על השאלות מצייר מחדש את המסך.
import { screenFor, getAnswer, setAnswer, answered, arr, pruneAnswers, formatAnswer } from "./questions.js";
import { log } from "./events.js";

const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const TICK = '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>';

export function renderQuestions(box, pid, pname, ctx, { onChange, only = null }) {
  const sc = only ? { questions: [only], auto: [], connNote: null } : screenFor(pid, ctx);
  // ברירות מחדל (למשל "הנהג סורק ברקוד")
  for (const qq of sc.questions) {
    if (qq.preset && getAnswer(ctx, pid, qq) === undefined) setAnswer(ctx, pid, qq, [...qq.preset]);
  }
  box.replaceChildren();

  const autos = [...sc.auto];
  if (sc.connNote) autos.push(sc.connNote);
  if (autos.length) {
    const info = mk("div", "autos");
    info.append(mk("div", "autos-t", "נרשם אוטומטית"));
    for (const a of autos) {
      const r = mk("div", "auto");
      r.innerHTML = TICK;
      r.append(mk("span", "", a));
      info.append(r);
    }
    box.append(info);
  }

  for (const qq of sc.questions) box.append(drawQuestion(qq, pid, pname, ctx, onChange, () => renderQuestions(box, pid, pname, ctx, { onChange, only })));
}

function commit(ctx, pid, pname, qq, prev, v, onChange, redraw, rerender = true) {
  setAnswer(ctx, pid, qq, v);
  const fa = (x) => { try { return String(formatAnswer(qq, x) || "").slice(0, 160); } catch { return ""; } };
  if (v === "dk") log("answer_dk", { product: pname, pid, qid: qq.id, q: qq.label, from: answered(prev) && prev !== "dk" ? fa(prev) : "" }, { hesitation: true });
  else if (answered(prev) && prev !== "dk" && JSON.stringify(prev) !== JSON.stringify(v) && qq.type !== "number" && qq.type !== "text" && qq.type !== "notes")
    log("answer_changed", { product: pname, pid, qid: qq.id, q: qq.label, from: fa(prev), to: answered(v) ? fa(v) : "(בוטלה)" }, { hesitation: true });
  else if (!answered(prev) && answered(v) && qq.type !== "number" && qq.type !== "text" && qq.type !== "notes")
    log("answer", { product: pname, q: qq.label });
  pruneAnswers(ctx);
  onChange();
  if (rerender) redraw();
}

function drawQuestion(qq, pid, pname, ctx, onChange, redraw) {
  const wrap = mk("section", "q");
  wrap.dataset.q = qq.id;
  const h = mk("h3", "q-t", qq.label);
  if (qq.required && !qq.verify) h.append(mk("span", "req", " *"));
  wrap.append(h);
  const cur = getAnswer(ctx, pid, qq);
  const isDk = cur === "dk";
  const set = (v, rerender = true) => commit(ctx, pid, pname, qq, cur, v, onChange, redraw, rerender);

  const chip = (label, on, onClick, extra = "") => {
    const b = mk("button", `ch ${extra}${on ? " on" : ""}`);
    b.type = "button";
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.append(mk("span", "", label));
    b.addEventListener("click", onClick);
    return b;
  };

  if (qq.type === "yesno" || qq.type === "single") {
    const row = mk("div", qq.type === "yesno" ? "row2" : "col");
    for (const o of qq.options) row.append(chip(o.label, cur === o.id, () => set(cur === o.id ? undefined : o.id)));
    wrap.append(row);
  } else if (qq.type === "multi") {
    const row = mk("div", "col");
    const list = isDk ? [] : arr(cur);
    for (const o of qq.options) {
      row.append(chip(o.label, list.includes(o.id), () => {
        const n = list.includes(o.id) ? list.filter((x) => x !== o.id) : [...list, o.id];
        set(n.length ? n : undefined);
      }, "multi "));
    }
    if (qq.manual) {
      for (const id of list.filter((x) => String(x).startsWith("x:"))) {
        row.append(chip(String(id).slice(2), true, () => { const n = list.filter((x) => x !== id); set(n.length ? n : undefined); }, "multi "));
      }
    }
    wrap.append(row);
    if (qq.manual) {
      const add = mk("div", "manual-add");
      const inp = mk("input", "txt"); inp.type = "text"; inp.placeholder = "להוסיף מסמך ידנית"; inp.maxLength = 40;
      inp.setAttribute("aria-label", "הוספת סוג מסמך ידנית");
      const btn = mk("button", "ch manual-btn", "הוסף"); btn.type = "button";
      const doAdd = () => {
        const t = inp.value.trim().replace(/\s+/g, " ");
        if (!t) return;
        const id = "x:" + t;
        if (!list.includes(id)) set([...list, id]);
      };
      btn.addEventListener("click", doAdd);
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doAdd(); } });
      add.append(inp, btn);
      wrap.append(add);
    }
    if (qq.verify) wrap.append(mk("p", "hint", "חובה לסמן לפחות אחד, כדי שתהיה אימות שיש ברקוד."));
  } else if (qq.type === "number") {
    const st = mk("div", "stepper");
    const inp = mk("input", "num");
    inp.type = "text"; inp.inputMode = "numeric"; inp.setAttribute("aria-label", qq.label);
    inp.value = isDk ? "" : (cur ?? "");
    inp.placeholder = isDk ? "לא יודע" : "0";
    const upd = (n) => { inp.value = n === undefined ? "" : String(n); set(n, false); wrap.querySelector(".ch.dk")?.classList.remove("on"); };
    const minus = mk("button", "sb", "−"); minus.type = "button"; minus.setAttribute("aria-label", "הפחת");
    const plus = mk("button", "sb", "+"); plus.type = "button"; plus.setAttribute("aria-label", "הוסף");
    const nowv = () => { const x = getAnswer(ctx, pid, qq); return Number.isFinite(x) ? x : 0; };
    minus.addEventListener("click", () => upd(Math.max(0, nowv() - 1)));
    plus.addEventListener("click", () => upd(nowv() + 1));
    inp.addEventListener("input", () => {
      const d = inp.value.replace(/\D/g, "").slice(0, 5);
      if (d !== inp.value) inp.value = d;
      setAnswer(ctx, pid, qq, d === "" ? undefined : Number(d));
      onChange();
    });
    inp.addEventListener("change", () => { if (inp.value !== "") set(Number(inp.value)); });
    st.append(plus, inp, minus);
    wrap.append(st);
  } else if (qq.type === "text" || qq.type === "notes") {
    const ta = mk(qq.type === "text" ? "input" : "textarea", "txt");
    if (qq.type === "text") ta.type = "text"; else ta.rows = 3;
    ta.value = cur ?? "";
    ta.placeholder = "אפשר להשאיר ריק";
    ta.setAttribute("aria-label", qq.label);
    ta.addEventListener("input", () => { setAnswer(ctx, pid, qq, ta.value || undefined); onChange(); });
    ta.addEventListener("change", () => log("answer_text", { product: pname, q: qq.label }));
    wrap.append(ta);
  }

  if (qq.dk && qq.required) {
    const dk = mk("button", `ch dk${isDk ? " on" : ""}`);
    dk.type = "button";
    dk.setAttribute("aria-pressed", isDk ? "true" : "false");
    dk.textContent = "לא יודע";
    dk.addEventListener("click", () => set(isDk ? undefined : "dk"));
    wrap.append(dk);
  }
  return wrap;
}
