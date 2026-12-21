import { toNumber } from "./format.js";
import { DEALS } from "./menu.js";

// Money math shared by the Invoice and Pay pages, kept here so both show the
// same numbers and it can be unit-tested.

// What's still owed on an order: Cost minus a Deposit (when one was taken)
// minus earlier card payments' base Amount. The card processing fee was paid
// on top of each charge and never counts toward the order. Never negative.
export function invoiceBalance(order, cardPayments = []) {
  const cost = order ? toNumber(order.Cost) || 0 : 0;
  const depositRaw = order ? toNumber(order.Deposit) : NaN;
  const hasDeposit = !isNaN(depositRaw) && depositRaw > 0;
  const deposit = hasDeposit ? depositRaw : 0;
  const cardPaid = (cardPayments || []).reduce((sum, p) => sum + (toNumber(p.Amount) || 0), 0);
  const balanceDue = Math.max(roundCents(cost - deposit - cardPaid), 0);
  return { cost, deposit, hasDeposit, cardPaid: roundCents(cardPaid), balanceDue };
}

// Delivery fee. The sheet's Cost is always the order's total (what the
// balance, pay link and reports use); DeliveryFee is the part of it that's
// the delivery fee, so the invoice can show it on its own line.
export function deliveryFee(order) {
  const fee = order ? toNumber(order.DeliveryFee) : NaN;
  return !isNaN(fee) && fee > 0 ? roundCents(fee) : 0;
}
// The food / items part of the order: Cost less the delivery fee.
export function itemsCost(order) {
  const cost = order ? toNumber(order.Cost) || 0 : 0;
  return Math.max(roundCents(cost - deliveryFee(order)), 0);
}
// The Cost to save from the order form: what was typed for the food plus
// the delivery fee. With no fee, the typed Cost is saved as it is.
export function costWithFee(cost, fee) {
  const f = toNumber(fee);
  if (isNaN(f) || f <= 0) return String(cost ?? "");
  const c = toNumber(cost);
  return isNaN(c) ? String(cost ?? "") : roundCents(c + f).toFixed(2);
}

// What each card payment on an order was for, in the same order as given:
// "full" (paid the whole order at once), "deposit" (the first payment, not
// all of it), "balance" (paid off what was left after the deposit / earlier
// payments) or "payment" (a part payment in between). Worked out in the
// order the payments were made, so the invoice can label them by itself.
function paymentStamp(p) {
  const [m, d, y] = String(p?.Date || "").split("/").map(Number);
  const t = String(p?.Time || "").match(/(\d+):(\d+)\s*([AP]M)?/i);
  let h = t ? Number(t[1]) % 12 : 0;
  if (t && /p/i.test(t[3] || "")) h += 12;
  return (y || 0) * 1e8 + (m || 0) * 1e6 + (d || 0) * 1e4 + h * 100 + (t ? Number(t[2]) : 0);
}
export function cardPaymentKinds(order, cardPayments = []) {
  const list = cardPayments || [];
  const { cost, deposit } = invoiceBalance(order, []);
  const kinds = new Array(list.length);
  let paid = deposit;
  list
    .map((p, i) => ({ p, i }))
    .sort((a, b) => paymentStamp(a.p) - paymentStamp(b.p) || a.i - b.i)
    .forEach(({ p, i }) => {
      const amount = toNumber(p.Amount) || 0;
      const clears = roundCents(cost - paid - amount) <= 0;
      kinds[i] = clears ? (paid > 0 ? "balance" : "full") : paid > 0 ? "payment" : "deposit";
      paid = roundCents(paid + amount);
    });
  return kinds;
}

// The deposit still owed on an order: its "Deposit due" (DepositDue, the
// deposit asked for) less what's been paid so far (Deposit received + card
// payments), never more than the balance. 0 when no deposit was asked for
// or it's covered. The pay link offers this or the full balance.
export function depositOwed(order, cardPayments = []) {
  const asked = order ? toNumber(order.DepositDue) || 0 : 0;
  if (asked <= 0) return 0;
  const { deposit, cardPaid, balanceDue } = invoiceBalance(order, cardPayments);
  return Math.min(Math.max(roundCents(asked - deposit - cardPaid), 0), balanceDue);
}

// Mix-and-match deals applied to a cart: for each deal key, how many full
// sets were bought and how much they save. The priciest units go into the
// sets first, so the customer always gets the better price.
//   → [{ key, label, sets, savings }]  (only deals that apply)
export function cartDeals(cart, menuItems, deals = DEALS) {
  const units = {};
  for (const [id, qty] of Object.entries(cart || {})) {
    const item = menuItems[id];
    if (!item?.deal || !deals[item.deal] || item.unit === "lb") continue;
    for (let i = 0; i < Math.floor(qty); i++) (units[item.deal] ||= []).push(item.price);
  }
  return Object.entries(units)
    .map(([key, prices]) => {
      const deal = deals[key];
      const sets = Math.floor(prices.length / deal.qty);
      const regular = prices
        .sort((a, b) => b - a)
        .slice(0, sets * deal.qty)
        .reduce((sum, p) => sum + p, 0);
      return { key, label: deal.label, sets, savings: roundCents(Math.max(regular - sets * deal.price, 0)) };
    })
    .filter((d) => d.sets > 0 && d.savings > 0);
}

// Sum of a quick-pick cart, { [menuItemId]: qty }, priced from `menuItems`
// ({ [id]: { price } }) with any deals taken off. Items no longer on the
// menu are ignored.
export function cartTotal(cart, menuItems, deals = DEALS) {
  const total = Object.entries(cart || {}).reduce((sum, [id, qty]) => {
    const item = menuItems[id];
    return item ? sum + item.price * qty : sum;
  }, 0);
  const savings = cartDeals(cart, menuItems, deals).reduce((sum, d) => sum + d.savings, 0);
  return roundCents(total - savings);
}

// Dollars → whole cents, the unit Stripe charges in.
export function toCents(dollars) {
  return Math.round((Number(dollars) || 0) * 100);
}

// Rounds to the cent so float noise (0.1 + 0.2) never shows up on screen.
function roundCents(dollars) {
  return Math.round(dollars * 100) / 100;
}
