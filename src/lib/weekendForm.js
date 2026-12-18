// The Weekend order form (WeekendOrderFormPage): its own form for the
// Saturday/Sunday orders, kept apart from the everyday customer order form.
// Its orders still save to the Orders tab (so invoices, pay links and
// payments work as usual), with the "Weekend - Pick-up" / "Weekend -
// Delivery" type that keeps them out of the customer order list.
import { isDemo } from "./demo.js";
import { formatDate, itemPrice, toDateInput, toTimeInput, time12Hour, getTotalQuantity } from "./format.js";
import { REGULAR_ORDER, WEEKEND_DELIVERY, WEEKEND_PICKUP, orderDay } from "./orderOptions.js";
import { DEMO_WEEKEND_PRICES, WEEKEND_PRICES } from "./weekendPrices.js";
import { isWeekendDelivery, lineText, parseWeekendLine, weekendDay, weekendItemsText, weekendToOrderForm } from "./weekendOrders.js";

export const UNIT_LABELS = { lb: "lb", media: "Half tray", entera: "Full tray", unit: "Each" };
const UNIT_ORDER = ["unit", "lb", "media", "entera"];

// The dishes the form lists: the website's weekend dishes (the demo's own
// made-up ones in demo mode), each with its sizes and price (null = not set).
export function weekendMenu(prices = isDemo() ? DEMO_WEEKEND_PRICES : WEEKEND_PRICES) {
  return Object.entries(prices).map(([dish, sizes]) => ({
    dish,
    units: UNIT_ORDER.filter((u) => u in sizes).map((key) => ({ key, label: UNIT_LABELS[key], price: typeof sizes[key] === "number" && sizes[key] > 0 ? sizes[key] : null })),
  }));
}

export const qtyKey = (dish, unit) => `${dish}|${unit}`;

export const BLANK_WEEKEND_FORM = {
  Name: "",
  Contact: "",
  DueDate: "",
  DueTime: "",
  Service: "Pick-up",
  Place: "",
  Address: "",
  Qty: {},
  Extra: "",
  Cost: "",
  Payment: "Pending",
  Notes: "",
};

export function isBlankWeekendForm(form) {
  if (!form) return true;
  const { Service: _s, Payment: _p, Qty, ...rest } = form;
  return !Object.values(Qty || {}).some((n) => n > 0) && Object.values(rest).every((v) => !String(v ?? "").trim());
}

// Splits order lines into the menu's dishes (counted in Qty) and anything
// else (kept as typed in Extra).
function sortLines(lines, menu, parse) {
  const Qty = {};
  const extra = [];
  for (const line of lines) {
    const parsed = parse(line);
    const entry = parsed && menu.find((m) => m.dish === parsed.dish);
    if (entry && entry.units.some((u) => u.key === parsed.unit)) {
      const key = qtyKey(parsed.dish, parsed.unit);
      Qty[key] = (Qty[key] || 0) + parsed.qty;
    } else {
      extra.push(line);
    }
  }
  return { Qty, Extra: extra.join("\n") };
}

// A website weekend order ("Pedidos" row), as the form shows it.
export function weekendRowToForm(row, menu = weekendMenu()) {
  const base = weekendToOrderForm(row);
  const delivery = isWeekendDelivery(row);
  const lines = String(row?.Platillos ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const { Qty, Extra } = sortLines(lines, menu, parseWeekendLine);
  const form = {
    ...BLANK_WEEKEND_FORM,
    Name: base.Name,
    Contact: base.Contact,
    DueDate: base.DueDate,
    Service: delivery ? "Delivery" : "Pick-up",
    Place: delivery ? "" : weekendDay(row?.Dia).place,
    Address: delivery ? base.Address : "",
    Qty,
    // Lines the menu doesn't know, in the order form's "Nx Item" form.
    Extra: Extra ? weekendItemsText(Extra) : "",
    Notes: base.Notes,
  };
  const { total } = weekendFormItems(form, menu);
  if (total) form.Cost = total;
  return form;
}

// "2x Carnitas (lb) ($30.00)" -> { dish: "Carnitas", unit: "lb", qty: 2 }
const UNIT_FROM_WORDS = { lb: "lb", "half tray": "media", "full tray": "entera" };
function parseSavedLine(line) {
  const { text } = itemPrice(line);
  const m = /^(\d+)x\s+(.+?)(?:\s+\((lb|half tray|full tray)\))?$/i.exec(text.trim());
  if (!m) return null;
  return { dish: m[2].trim(), unit: m[3] ? UNIT_FROM_WORDS[m[3].toLowerCase()] : "unit", qty: Number(m[1]) };
}

// A saved weekend order (Orders row), back in the form to edit.
export function orderToWeekendForm(order, menu = weekendMenu()) {
  const lines = String(order?.Items ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const { Qty, Extra } = sortLines(lines, menu, parseSavedLine);
  const delivery = /deliver/i.test(String(order?.PickupDelivery ?? ""));
  const address = String(order?.Address ?? "").trim();
  return {
    ...BLANK_WEEKEND_FORM,
    Name: String(order?.Name ?? ""),
    Contact: String(order?.Contact ?? ""),
    DueDate: toDateInput(orderDay(order)),
    DueTime: toTimeInput(order?.DueTime),
    Service: delivery ? "Delivery" : "Pick-up",
    Place: delivery ? "" : address.replace(/^pick-up( at)?\s*/i, ""),
    Address: delivery ? address : "",
    Qty,
    Extra,
    Cost: String(order?.Cost ?? ""),
    Payment: String(order?.Payment ?? "") || "Pending",
    Notes: String(order?.Notes ?? ""),
  };
}

// The order's lines in the app's "Nx Item" form, priced when the dish has a
// price: "2x Carnitas (lb) ($30.00)". total is the dishes' sum as "60.00",
// or null when a dish has no price or there are other items (staff type
// the cost then).
export function weekendFormItems(form, menu = weekendMenu()) {
  const lines = [];
  let cents = 0;
  let allPriced = true;
  for (const { dish, units } of menu) {
    for (const { key, price } of units) {
      const qty = Number(form.Qty?.[qtyKey(dish, key)]) || 0;
      if (qty <= 0) continue;
      const text = lineText({ dish, unit: key, qty });
      if (price) {
        const lineCents = Math.round(price * 100) * qty;
        cents += lineCents;
        lines.push(`${text} ($${(lineCents / 100).toFixed(2)})`);
      } else {
        allPriced = false;
        lines.push(text);
      }
    }
  }
  const extra = String(form.Extra ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const total = lines.length && allPriced && !extra.length ? (cents / 100).toFixed(2) : null;
  return { items: [...lines, ...extra].join("\n"), total };
}

// What's still needed before saving, as the boxes' names.
export function weekendFormMissing(form, menu = weekendMenu()) {
  const missing = [];
  if (!form.Name.trim()) missing.push("Name");
  if (!form.Contact.trim()) missing.push("Contact");
  if (!form.DueDate) missing.push("DueDate");
  if (form.Service === "Delivery" && !form.Address.trim()) missing.push("Address");
  if (!weekendFormItems(form, menu).items) missing.push("Items");
  if (!String(form.Cost).trim()) missing.push("Cost");
  if (!form.Payment) missing.push("Payment");
  return missing;
}

// The Orders row the form saves (Date/Time, Deposit and DepositDue are set
// by the page: stamped for a new order, kept on an edit).
export function weekendFormToOrder(form, menu = weekendMenu()) {
  const delivery = form.Service === "Delivery";
  const { items } = weekendFormItems(form, menu);
  const place = form.Place.trim();
  return {
    Name: form.Name.trim(),
    Contact: form.Contact.trim(),
    Address: delivery ? form.Address.trim() : place ? `Pick-up at ${place}` : "Pick-up",
    PickupDelivery: delivery ? WEEKEND_DELIVERY : WEEKEND_PICKUP,
    Holiday: REGULAR_ORDER,
    Items: items,
    Quantity: getTotalQuantity(items),
    Cost: String(form.Cost).trim(),
    Payment: form.Payment,
    DueDate: form.DueDate ? formatDate(form.DueDate) : "",
    DueTime: form.DueTime ? time12Hour(form.DueTime) : "",
    Notes: form.Notes.trim(),
  };
}

const pad = (n) => String(n).padStart(2, "0");

// The next Saturday (6) or Sunday (0) on or after today, as "YYYY-MM-DD".
export function nextWeekday(day, today = new Date()) {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  while (d.getDay() !== day) d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// "2026-12-19" -> 6 (Saturday). null when not a date.
export function weekdayOf(input) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(input ?? ""));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay() : null;
}

// A half-typed weekend order, kept in sessionStorage (this tab only) like
// the customer order form's draft, with the website order code it came
// from (saving marks that weekend order "Orden #<id>").
export const weekendDraftKey = () => (isDemo() ? "pim-weekend-draft-demo" : "pim-weekend-draft");

export function readWeekendDraft() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(weekendDraftKey()));
    if (saved?.form && !isBlankWeekendForm(saved.form)) return { form: { ...BLANK_WEEKEND_FORM, ...saved.form }, code: saved.code || null };
  } catch {
    // Storage blocked or corrupt draft.
  }
  return null;
}

export function writeWeekendDraft(form, code = null) {
  try {
    if (isBlankWeekendForm(form)) sessionStorage.removeItem(weekendDraftKey());
    else sessionStorage.setItem(weekendDraftKey(), JSON.stringify({ form, code }));
  } catch {
    // Storage blocked: the form still works, just without a draft.
  }
}
