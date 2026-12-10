// מנוע השאלות: לכל מוצר רשימת שאלות שתלויה ב-ERP של הלקוח, בסוג הלקוח ובתשובות קודמות.
// כל הכללים כאן נגזרים ממסמך האפיון שאושר.
import { PRODUCTS, hasSub, productById, supports, subLabel } from "./catalog.js";

export const SIGN_KINDS = [
  { id: "cloud", label: "חתימה בענן מאובטחת" },
  { id: "suppliers", label: "חתימת ספקים (מאושרת)" },
];

export const DOCS = [
  { id: "tax_invoice", label: "חשבונית מס" },
  { id: "tax_receipt", label: "מס קבלה" },
  { id: "summary_invoice", label: "חשבונית מרכזת" },
  { id: "credit_invoice", label: "חשבונית זיכוי" },
  { id: "proforma", label: "חשבונית עסקה (פרופורמה)" },
  { id: "receipt", label: "קבלה" },
  { id: "orders", label: "הזמנות" },
  { id: "purchase_order", label: "הזמנת רכש" },
  { id: "delivery_note", label: "תעודת משלוח" },
  { id: "return_note", label: "תעודת החזרה" },
  { id: "goods_receipt", label: "תעודת קבלה למחסן" },
  { id: "quote", label: "הצעת מחיר" },
  { id: "work_order", label: "הוראת עבודה" },
  { id: "supplier_invoice", label: "חשבונית ספק" },
  { id: "payment_voucher", label: "תעודת תשלום לספק" },
  { id: "customer_statement", label: "כרטסת / דף חשבון" },
];
const YN = [{ id: "yes", label: "כן" }, { id: "no", label: "לא" }];
const TRIGGERS = [
  { id: "printer", label: "מדפסת" },
  { id: "button", label: "כפתור הפעלה" },
  { id: "status", label: "שינוי סטטוס" },
];
const CH3 = [{ id: "sms", label: "SMS" }, { id: "whatsapp", label: "WhatsApp" }, { id: "mail", label: "מייל" }];
const CH2 = CH3.slice(0, 2);
const CONN = [
  { id: "api_ours", label: "ה-API שלנו" },
  { id: "api_customer", label: "ה-API של הלקוח" },
  { id: "sql", label: "חיבור SQL" },
];
const SERVER = [{ id: "local", label: "מקומי" }, { id: "cloud", label: "בענן" }];
const SOURCE = [{ id: "standard", label: "שדה סטנדרט" }, { id: "nonstandard", label: "לא שדה סטנדרט" }];
const ADDRESS = [
  { id: "erp_card", label: "מכרטיס הלקוח ב-ERP" },
  { id: "shipping_doc", label: "ממסמך המשלוח" },
  { id: "nonstandard", label: "לא שדה סטנדרט" },
];
const RECEIVE = [
  { id: "dispatcher", label: "הסדרן שולח" },
  { id: "scan", label: "הנהג סורק ברקוד" },
  { id: "erp_driver", label: "שולפים את הנהג מה-ERP" },
  { id: "polygons", label: "מסדרים לפי פוליגונים בתיקיות" },
];

const q = (id, type, label, extra = {}) => ({ id, type, label, required: true, dk: true, ...extra });
export const arr = (v) => (Array.isArray(v) ? v : []);
export const answered = (v) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0);

/* ---- חיבור: נשאל פעם אחת בלבד, אצל המוצר הראשון שזקוק לו ---- */
const buttonOrStatus = (a) => arr(a.trigger).some((t) => t === "button" || t === "status");

function connKind(pid, ctx) {
  const erp = ctx.erp;
  const a = ctx.answers[pid] || {};
  if (pid === "smadar" || pid === "send2erp") {
    if (erp === "priority") return "conn";
    if (erp === "sap" || erp === "hashavshevet") return "server";
    return null;
  }
  if (["docserver", "smadarmobile", "winsert"].includes(pid)) return erp === "priority" && buttonOrStatus(a) ? "conn" : null;
  if (pid === "doccycle") return erp === "priority" && hasSub(ctx.subs.doccycle, "qr") && buttonOrStatus(a) ? "conn" : null;
  return null;
}

export function selectedIds(ctx) {
  return PRODUCTS.filter((p) => ctx.products.has(p.id) && supports(p.id, ctx.erp)).map((p) => p.id);
}

// מי שואל את שאלת החיבור (או null)
export function connOwner(ctx) {
  if (ctx.type === "existing") return null;
  for (const pid of selectedIds(ctx)) if (connKind(pid, ctx)) return pid;
  return null;
}

function connQuestion(pid, ctx) {
  const kind = connKind(pid, ctx);
  if (!kind || ctx.type === "existing" || connOwner(ctx) !== pid) return null;
  return kind === "conn"
    ? q("conn", "single", "איך מתחברים ל-Priority?", { options: CONN, shared: true })
    : q("server", "single", "השרת מקומי או בענן?", { options: SERVER, shared: true });
}

// שורות שנכנסות לאפיון אוטומטית (בלי שאלה)
const VIRTUAL = "הפעלת השליחה: מדפסת וירטואלית";

function triggerQs(ctx, a, label = "איך מפעילים את השליחה?") {
  return ctx.erp === "priority" && !ctx.zoom ? [q("trigger", "multi", label, { options: TRIGGERS })] : [];
}

function barcodeDocs(a) {
  return answered(a.barcode) && a.barcode === "yes" ? [q("barcode_docs", "multi", "באילו מסמכים?", { options: DOCS, manual: true })] : [];
}

/* ---- השאלות והמידע האוטומטי לכל מוצר ---- */
export function screenFor(pid, ctx) {
  const a = ctx.answers[pid] || {};
  const erp = ctx.erp;
  const qs = [];
  const auto = [];
  const sub = ctx.subs[pid];

  switch (pid) {
    case "smadar": {
      qs.push(q("stations", "number", "כמה תחנות?"));
      if (erp === "priority" || erp === "sap") {
        // ב-Priority Zoom אין בחירת מסך לברקוד
        if (!ctx.zoom) qs.push(q("barcode", "yesno", "להוסיף ברקודים?", { options: YN }), ...barcodeDocs(a));
        else {
          qs.push(q("stickers", "yesno", "להוסיף מדבקות ספקים?", { options: YN }));
          if (a.stickers === "yes") {
            qs.push(q("sticker_users", "number", "כמה משתמשים במדבקות?"));
            auto.push("ברקוד על חשבונית ספקים (מדבקות)");
          }
        }
      } else if (erp === "hashavshevet") {
        qs.push(q("stickers", "yesno", "גם מדבקות לספקים?", { options: YN }));
        if (a.stickers === "yes") {
          qs.push(q("sticker_users", "number", "כמה משתמשים במדבקות?"));
          auto.push("ברקוד על חשבונית ספקים (מדבקות)");
          qs.push(q("barcode", "yesno", "להוסיף גם ברקודים על מסמכים פנימיים?", { options: YN }), ...barcodeDocs(a));
        } else if (answered(a.stickers)) {
          qs.push(q("barcode", "yesno", "להוסיף ברקודים?", { options: YN }), ...barcodeDocs(a));
        }
      } else {
        qs.push(q("module_opened", "yesno", "האם פתחו את המודול?", { options: YN }));
      }
      qs.push(q("smartcard", "yesno", "לאפשר חתימות דיגיטליות?", { options: YN }));
      if (a.smartcard === "yes") qs.push(q("smartcard_holders", "text", "מי המשתמשים שמחזיקים בכרטיסים?", { required: false, dk: false }));
      qs.push(q("sign_kinds", "multi", "סוגי חתימה", { options: SIGN_KINDS, preset: ["suppliers"], required: false, dk: false }));
      break;
    }
    case "send2erp": {
      qs.push(q("stations", "number", "כמה תחנות?"));
      break;
    }
    case "docserver": {
      qs.push(q("channels", "multi", "איך שולחים?", { options: CH3, dk: false }));
      if (["priority", "sap", "hashavshevet"].includes(erp)) {
        qs.push(
          q("attachments", "yesno", "לצרף נספחים?", { options: YN }),
          q("docs", "multi", "איזה מסמכים לשלוח?", { options: DOCS, manual: true }),
          q("copy_true", "yesno", "בהעתק: להוסיף \"העתק נאמן למקור\"?", { options: YN }),
          q("contact_source", "single", "מאיפה שולפים את פרטי הלקוח (מייל, טלפון)?", { options: SOURCE }),
        );
        if (a.contact_source === "nonstandard") qs.push(q("contact_notes", "notes", "הערות: איפה נמצאים המייל והטלפון?", { required: false, dk: false }));
      }
      qs.push(q("signature_cloud", "yesno", "להוסיף חתימה בענן?", { options: YN }));
      if (erp === "priority") qs.push(...triggerQs(ctx, a)); else auto.push(VIRTUAL);
      break;
    }
    case "smadarmobile": {
      qs.push(q("mode", "single", "איזה סוג?", { options: productById(pid).subs, bind: "sub" }));
      qs.push(
        q("drivers", "number", "כמה רישיונות נהגים?"),
        q("dispatchers", "number", "כמה רישיונות סדרנים?"),
        q("address_source", "single", "מאיפה שולפים את כתובת הלקוח?", { options: ADDRESS }),
      );
      if (a.address_source === "nonstandard") qs.push(q("address_notes", "notes", "הערות: מאיפה הכתובת?", { required: false, dk: false }));
      qs.push(
        q("docs", "multi", "איזה מסמכים לתמוך?", { options: DOCS, manual: true }),
        q("receive", "multi", "איך הנהג מקבל את המסמך?", { options: RECEIVE, preset: ["scan"] }),
        q("loading", "yesno", "לאפשר מודול פריקה וטעינה?", { options: YN }),
      );
      if (a.loading === "yes") {
        qs.push(q("barcode_verify", "multi", "וידאתי שיש ברקוד על:", {
          options: [{ id: "carton", label: "הקרטון" }, { id: "product", label: "המוצר" }], dk: false, verify: true,
        }));
      }
      if (erp === "priority") qs.push(...triggerQs(ctx, a, "איך המסמך מגיע?")); else auto.push(VIRTUAL);
      auto.push("מכשירים: אנדרואיד בלבד");
      if (sub === "pro") auto.push("כולל AI לסידור מסלול");
      break;
    }
    case "doccycle": {
      qs.push(q("mode", "multi", "איזה מצב? (אפשר לבחור את שניהם)", { options: productById(pid).subs, bind: "sub", dk: false }));
      const qr = hasSub(sub, "qr"), cycle = hasSub(sub, "cycle");
      if (qr) {
        auto.push("משמש כ-POD לנהגים חיצוניים");
        qs.push(q("docs", "multi", "איזה מסמכים לאפשר ב-QR?", { options: DOCS, manual: true }));
      }
      if (cycle) {
        auto.push("חתימה דיגיטלית של מספר אנשים בחברה");
        qs.push(q("users", "number", "כמה משתמשים בסבב חתימות?"));
      }
      if (qr || cycle) qs.push(q("channels", "multi", "באילו ערוצים שולחים?", { options: CH2 }));
      if (qr) {
        if (erp === "priority") qs.push(...triggerQs(ctx, a, "איך המסמך מגיע?")); else auto.push(VIRTUAL);
      }
      if (cycle && (erp === "priority" || erp === "sap")) {
        qs.push(q("modwi", "single", "להשתמש במודול או ב-WInsert?", { options: [{ id: "module", label: "מודול" }, { id: "winsert", label: "WInsert" }] }));
      }
      break;
    }
    case "winsert": {
      auto.push("שולח חשבונית במייל באמצעות SMTP של הלקוח");
      qs.push(
        q("attachments", "yesno", "לצרף נספחים?", { options: YN }),
        q("email_source", "single", "מאיפה שולפים את המייל?", { options: SOURCE }),
      );
      if (a.email_source === "nonstandard") qs.push(q("email_notes", "notes", "הערות: איפה נמצא המייל?", { required: false, dk: false }));
      qs.push(q("signature_cloud", "yesno", "להוסיף חתימה בענן (Smart Sign)?", { options: YN }));
      if (erp === "priority") qs.push(...triggerQs(ctx, a)); else auto.push(VIRTUAL);
      break;
    }
    case "docrelay": {
      auto.push("מדבקות, ומדבר ב-API מול Priority");
      qs.push(q("printers", "number", "כמה מדפסות?"));
      break;
    }
    case "custom": {
      qs.push(q("custom_text", "notes", "תאר את הדרישה", { required: false, dk: false }));
      break;
    }
    default: break;
  }

  const cq = connQuestion(pid, ctx);
  if (cq) qs.push(cq);
  const kind = connKind(pid, ctx);
  let connNote = null;
  if (kind && ctx.type === "existing") connNote = "חיבור: לקוח קיים (לא נשאל)";
  else if (kind && !cq) {
    const owner = connOwner(ctx);
    if (owner) connNote = `חיבור: כפי שתועד ב-${productById(owner).name}`;
  }
  qs.push(q("proc_notes", "notes", "הערות לתהליך לא סטנדרטי", { required: false, dk: false, hint: "כל דבר שחורג מהתהליך הרגיל במוצר הזה" }));
  return { questions: qs, auto, connNote };
}

// קריאה/כתיבה של תשובה (ל"mode" יש קישור לבחירת תת-המוצר)
export function getAnswer(ctx, pid, qq) {
  if (qq.bind === "sub") return ctx.subs[pid];
  if (qq.shared) return ctx.answers.__shared?.[qq.id];
  return (ctx.answers[pid] || {})[qq.id];
}
export function setAnswer(ctx, pid, qq, v) {
  if (qq.bind === "sub") { (v === undefined || (Array.isArray(v) && !v.length)) ? delete ctx.subs[pid] : (ctx.subs[pid] = v); return; }
  if (qq.shared) { ctx.answers.__shared = ctx.answers.__shared || {}; ctx.answers.__shared[qq.id] = v; return; }
  ctx.answers[pid] = ctx.answers[pid] || {};
  if (v === undefined) delete ctx.answers[pid][qq.id]; else ctx.answers[pid][qq.id] = v;
}

export function isComplete(qq, v) {
  if (!qq.required) return true;
  if (v === "dk") return qq.dk;
  if (qq.type === "number") return Number.isFinite(v) && v >= 0;
  return answered(v);
}

export function screenComplete(pid, ctx) {
  const { questions } = screenFor(pid, ctx);
  return questions.every((qq) => isComplete(qq, getAnswer(ctx, pid, qq)));
}

// תשובה לטקסט קריא
export function formatAnswer(qq, v) {
  if (v === "dk") return "לא יודע";
  if (!answered(v)) return "";
  const lab = (id) => qq.options?.find((o) => o.id === id)?.label ?? (String(id).startsWith("x:") ? String(id).slice(2) : id);
  if (qq.type === "multi") return arr(v).map(lab).join(", ");
  if (qq.type === "yesno" || qq.type === "single") return lab(v);
  if (qq.type === "number") return String(v);
  return String(v);
}

// כשהשאלות משתנות: משאירים תשובות רק לשאלות שעדיין קיימות
export function pruneAnswers(ctx) {
  for (const pid of Object.keys(ctx.answers)) {
    if (pid === "__shared") continue;
    if (!ctx.products.has(pid) || !supports(pid, ctx.erp)) { delete ctx.answers[pid]; continue; }
    const ids = new Set(screenFor(pid, ctx).questions.map((x) => x.id));
    for (const k of Object.keys(ctx.answers[pid])) if (!ids.has(k)) delete ctx.answers[pid][k];
  }
  const owner = connOwner(ctx);
  const sh = ctx.answers.__shared;
  if (sh && !needsSH(ctx)) delete sh.sh;
  if (sh) {
    if (!owner) { delete sh.conn; delete sh.server; }
    else {
      const k = screenFor(owner, ctx).questions.find((x) => x.shared)?.id;
      for (const id of ["conn", "server"]) if (id !== k) delete sh[id];
    }
  }
}

export const SH_QUESTION = q("sh", "single", "קבצי SH", {
  options: [{ id: "sent", label: "כבר נשלחו ללקוח" }, { id: "tosend", label: "יש לשלוח ללקוח" }], dk: false,
});
export const needsSH = (ctx) => ctx.erp === "priority" && !ctx.zoom && selectedIds(ctx).length > 0;
export { subLabel };
