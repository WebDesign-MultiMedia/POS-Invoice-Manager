// DATE FORMAT MM/DD/YYYY
export function formatDate(inputDate) {
  if (!inputDate) return "";
  const [year, month, day] = inputDate.split("-");
  return `${month}/${day}/${year}`;
}

// The reverse of formatDate: a saved "MM/DD/YYYY" back to the "YYYY-MM-DD"
// a date input needs. "" for anything else.
export function toDateInput(saved) {
  const m = String(saved || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : "";
}

// TIME FORMAT 12-HOUR
export function time12Hour(timeStr) {
  if (!timeStr) return "";
  let [hour, minute] = timeStr.split(":");
  hour = parseInt(hour, 10);
  const ampm = hour >= 12 ? "PM" : "AM";
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${minute} ${ampm}`;
}

// The order form no longer asks staff to type the date/time — it's stamped
// automatically at submit time, in the same MM/DD/YYYY + 12-hour formats
// formatDate()/time12Hour() already produce from manual input.
export function getCurrentDateTime() {
  const now = new Date();
  const date = `${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getDate()).padStart(2, "0")}/${now.getFullYear()}`;
  const time = time12Hour(`${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`);
  return { date, time };
}

// "$1,234.56" → 1234.56. Text with no digits ("TBD", "") is NaN rather than
// 0, so it shows as blank instead of a misleading $0.00.
export function toNumber(v) {
  if (v == null) return NaN;
  const cleaned = String(v).replace(/[^0-9.-]/g, "");
  if (!/\d/.test(cleaned)) return NaN;
  return Number(cleaned);
}

// "Visa •••• 4242" from Stripe's brand id + last4. Blank when unknown
// (e.g. rows logged before the Card column existed).
const CARD_BRAND_NAMES = { amex: "Amex", diners: "Diners", discover: "Discover", jcb: "JCB", mastercard: "Mastercard", unionpay: "UnionPay", visa: "Visa" };
export function formatCardLabel(brand, last4) {
  if (!last4) return "";
  const name = CARD_BRAND_NAMES[brand] || (brand ? brand[0].toUpperCase() + brand.slice(1) : "Card");
  return `${name} •••• ${last4}`;
}

export function formatMoney(v) {
  const n = toNumber(v);
  if (isNaN(n)) return "";
  return n.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

// row.Date is stored as MM/DD/YYYY; returns { month, year } as numbers, or null if unparsable
export function parseStoredDate(dateStr) {
  if (!dateStr) return null;
  const [month, , year] = String(dateStr).split("/");
  if (!month || !year) return null;
  return { month: Number(month), year: Number(year) };
}

export function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// The Items textarea is free text, so different orders delimit items
// differently: some are one comma-separated line ("1/2 lbs Chivo, 1 char
// Chivo"), others are one per line (sometimes with a trailing comma left
// over from a comma-separated habit, and/or a leading bullet like
// "•Carnitas"). Split on newlines when present (a line may legitimately
// contain its own commas), otherwise fall back to commas, then strip any
// leading bullet/dash marker and trailing comma so they aren't duplicated.
// A leading "Nx" (e.g. "2x Ensalada de frutas") is a quantity multiplier,
// not part of the item name, so it's parsed out into `qty` and stripped
// from `text`; items without a prefix default to qty 1. Half trays and other
// fractions work too: "1/2x Arroz", "½x Arroz", "1 1/2x Arroz", "1.5x Arroz"
// (qty 0.5 / 1.5; show it with formatQty). The "x" is required, so old rows
// like "1/2 lbs Chivo" keep reading as one item named "1/2 lbs Chivo".
const QTY_PREFIX = /^(\d+\s+\d+\/\d+|\d+\/\d+|\d*[½¼¾]|\d+(?:\.\d+)?|\.\d+)\s*[xX]\s*(.+)$/;
const UNICODE_FRACTIONS = { "½": 0.5, "¼": 0.25, "¾": 0.75 };

function parseQty(raw) {
  const str = raw.trim();
  const mixed = str.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = str.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const uni = str.match(/^(\d*)([½¼¾])$/);
  if (uni) return Number(uni[1] || 0) + UNICODE_FRACTIONS[uni[2]];
  return Number(str);
}

// A quantity for showing: 2 -> "2", 0.5 -> "1/2", 1.5 -> "1 1/2",
// 0.25 -> "1/4", 0.75 -> "3/4", 1/3 -> "1/3"; anything else as a short decimal.
export function formatQty(qty) {
  const n = Number(qty);
  if (!Number.isFinite(n)) return String(qty ?? "");
  const whole = Math.floor(n + 1e-9);
  const rest = n - whole;
  if (rest < 1e-6) return String(whole);
  for (const d of [2, 3, 4]) {
    const top = Math.round(rest * d);
    if (top > 0 && top < d && Math.abs(rest - top / d) < 1e-6) {
      const fraction = `${top}/${d}`;
      return whole ? `${whole} ${fraction}` : fraction;
    }
  }
  return String(Math.round(n * 100) / 100);
}
export function splitItems(itemsStr) {
  if (!itemsStr) return [];
  const str = String(itemsStr);
  const parts = str.includes("\n") ? str.split("\n") : str.split(",");
  return parts
    .map((item) => item.trim().replace(/^[•\-*]+\s*/, "").replace(/,\s*$/, ""))
    .filter(Boolean)
    .map((item) => {
      const match = item.match(QTY_PREFIX);
      const qty = match ? parseQty(match[1]) : NaN;
      return qty > 0 ? { qty, text: match[2].trim() } : { qty: 1, text: item };
    });
}

// An item line's note: anything after a "/" ("Tacos / no onion" → name
// "Tacos", note "no onion"), shown in red italics on the invoice. A slash
// between two digits is a fraction, not a note ("Arroz 1/2 tray" stays
// whole). The first note slash splits; later ones stay in the note.
// A line may end with its own amount, the way Event Sales and website
// weekend orders save them: "2x Carnitas (lb) ($30.00)" or a discount
// "Deal (-$2.00)". Returns { text, amount } (amount in dollars), or amount
// null when the line has none.
export function itemPrice(text) {
  const str = String(text ?? "");
  const m = /^(.*?)\s*\((-?)\$([\d,]+(?:\.\d{1,2})?)\)\s*$/.exec(str);
  if (!m) return { text: str, amount: null };
  return { text: m[1], amount: Number(`${m[2]}${m[3].replace(/,/g, "")}`) };
}

export function itemNote(text) {
  const str = String(text ?? "");
  for (let i = 0; i < str.length; i++) {
    if (str[i] !== "/") continue;
    if (/\d/.test(str[i - 1] || "") && /\d/.test(str[i + 1] || "")) continue;
    return { name: str.slice(0, i).trim(), note: str.slice(i + 1).trim() };
  }
  return { name: str.trim(), note: "" };
}

// The order form no longer asks staff to type an aggregate Quantity — it's
// derived from the Items list itself (summing each line's parsed qty, so a
// "2x Ensalada de frutas" line counts as 2) at submit time.
export function getTotalQuantity(itemsStr) {
  const items = splitItems(itemsStr);
  const total = items.reduce((sum, item) => sum + item.qty, 0);
  return Math.round(total * 100) / 100 || 1;
}

// The reverse of time12Hour: a saved "2:30 PM" back to the "14:30" a time
// input needs. "" for anything else.
export function toTimeInput(saved) {
  const m = String(saved || "").trim().match(/^(\d{1,2}):(\d{2})\s*([AaPp])\.?[Mm]\.?$/);
  if (!m) return "";
  let hour = parseInt(m[1], 10) % 12;
  if (/p/i.test(m[3])) hour += 12;
  return `${String(hour).padStart(2, "0")}:${m[2]}`;
}

// A saved "MM/DD/YYYY" as "November 13, 2026". Anything else is returned
// as it was.
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function formatLongDate(saved) {
  const text = String(saved || "").trim();
  const m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const month = m && MONTHS[Number(m[1]) - 1];
  return month ? `${month} ${Number(m[2])}, ${m[3]}` : text;
}
