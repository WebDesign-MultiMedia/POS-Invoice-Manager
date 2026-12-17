// Card payment for a website weekend order, asked for by the restaurant
// website's server (Vercel project "blfm-weekend-orders"), never by a
// browser. When a customer picks "Tarjeta" and sends their weekend order,
// the website saves the row in its "Pedidos" tab, then calls this once.
// We make it a regular order, priced from WEEKEND_PRICES (never from the
// request), and answer with the customer's signed pay link and invoice
// link. The pay page then charges the order's real balance from the sheet.
//
//   POST /api/sheets { action: "weekendCheckout", ts, payload, sig }
//     payload  a JSON string: { "pedido": "K7Q2", "fecha": "2026-12-17 10:12" }
//     ts       Unix seconds when it was sent
//     sig      hex HMAC-SHA256 of `${ts}.${payload}` with WEEKEND_LINK_SECRET
//              (the same secret is set in both Vercel projects)
//
// This is the one request into the POS without a login, so it does little:
// it needs a valid signature less than 5 minutes old, it only reads the
// order from the weekend sheet itself (nothing in the payload but the code
// and time), only for orders that chose card, and asking twice for the
// same order returns the same order instead of making another.
//
// Answers:
//   200 { id, payUrl, invoiceUrl }
//   409 { code: "no_prices" }    some dish has no price yet (WEEKEND_PRICES)
//   409 { code: "not_card" }     the order isn't paying by card
//   409 { code: "cancelled" }    the owner cancelled it
//   401 bad or old signature, 404 no such weekend order, 500 not set up

import crypto from "node:crypto";
import { shareTokenFor } from "./auth.js";
import { SHEETDB_LIMIT_MESSAGE, sheetdbFetch, sheetdbHeaders } from "./sheetdb.js";
import { orderStamp } from "./stamp.js";
import { weekendHeaders, weekendSheetId, weekendTab, cleanWeekendRow } from "./weekend.js";
import { WEEKEND_PRICES } from "./weekendPrices.js";
import { priceWeekendOrder, weekendStatus, weekendToOrderForm } from "../../src/lib/weekendOrders.js";
import { formatDate, getTotalQuantity } from "../../src/lib/format.js";
import { REGULAR_ORDER } from "../../src/lib/orderOptions.js";

const MAX_AGE_SECONDS = 5 * 60;
const ORDER_CODE = /^[A-Z0-9]{4,8}$/;

// Light per-instance limit, like the website's own.
const RATE_MAX = 60;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > RATE_MAX;
}

export function signWeekendCheckout(secret, ts, payload) {
  return crypto.createHmac("sha256", secret).update(`${ts}.${payload}`).digest("hex");
}

// True when sig is this payload's signature and ts is recent.
export function isValidWeekendSignature(secret, { ts, payload, sig }, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!secret || typeof payload !== "string" || typeof sig !== "string" || !/^[0-9a-f]{64}$/.test(sig)) return false;
  const when = Number(ts);
  if (!Number.isInteger(when) || Math.abs(nowSeconds - when) > MAX_AGE_SECONDS) return false;
  const expected = Buffer.from(signWeekendCheckout(secret, when, payload), "hex");
  return crypto.timingSafeEqual(expected, Buffer.from(sig, "hex"));
}

function links(req, id) {
  const configured = String(process.env.POS_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  const origin = configured || (host ? `https://${host}` : "");
  const q = `id=${encodeURIComponent(id)}&token=${encodeURIComponent(shareTokenFor(id))}&share=1`;
  return { id: String(id), payUrl: `${origin}/pay?${q}`, invoiceUrl: `${origin}/invoice?${q}` };
}

class SheetError extends Error {
  constructor(status) {
    super("Sheet request failed");
    this.status = status;
  }
}

async function getJson(url, headers) {
  const response = await sheetdbFetch(url, { headers });
  if (!response.ok) throw new SheetError(response.status);
  return response.json();
}

export async function handleWeekendCheckout(req, res, ordersBase) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const secret = process.env.WEEKEND_LINK_SECRET;
  const weekendId = weekendSheetId();
  if (!secret || !weekendId) {
    console.error("weekendCheckout: WEEKEND_LINK_SECRET or WEEKEND_SHEETDB_ID is not set");
    return res.status(500).json({ error: "Not set up" });
  }
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) return res.status(429).json({ error: "Too many requests" });
  if (!isValidWeekendSignature(secret, req.body || {})) return res.status(401).json({ error: "Bad signature" });

  let payload;
  try {
    payload = JSON.parse(req.body.payload);
  } catch {
    return res.status(400).json({ error: "Bad payload" });
  }
  const pedido = String(payload?.pedido ?? "").trim();
  const fecha = String(payload?.fecha ?? "").trim();
  if (!ORDER_CODE.test(pedido)) return res.status(400).json({ error: "Bad order code" });

  const weekendBase = `https://sheetdb.io/api/v1/${encodeURIComponent(weekendId)}`;
  const sheet = `sheet=${encodeURIComponent(weekendTab())}`;
  try {
    // The order as the website saved it. Codes are short and may repeat
    // over the weeks, so the time it was saved picks the right row.
    const found = await getJson(`${weekendBase}/search?Pedido=${encodeURIComponent(pedido)}&${sheet}`, weekendHeaders());
    const rows = (Array.isArray(found) ? found : []).map(cleanWeekendRow);
    const sameTime = fecha ? rows.filter((r) => r.Fecha === fecha) : [];
    const row = (sameTime.length ? sameTime : rows).pop();
    if (!row) return res.status(404).json({ error: "Not found" });

    const status = weekendStatus(row);
    if (status.key === "done") return res.status(200).json(links(req, status.orderId));
    if (status.key === "cancelled") return res.status(409).json({ code: "cancelled", error: "This order was cancelled." });
    if (row.Pago !== "Tarjeta") return res.status(409).json({ code: "not_card", error: "This order isn't paying by card." });

    const priced = priceWeekendOrder(row.Platillos, WEEKEND_PRICES);
    if (priced.missing) return res.status(409).json({ code: "no_prices", error: "Prices aren't set yet." });

    const form = weekendToOrderForm(row);
    const { Date: day, Time: time } = orderStamp();
    const order = {
      Date: day,
      Time: time,
      Name: form.Name || "Website customer",
      Contact: form.Contact,
      Address: form.Address,
      PickupDelivery: form.PickupDelivery,
      Holiday: REGULAR_ORDER,
      Items: priced.items,
      Quantity: getTotalQuantity(priced.items),
      Cost: priced.total,
      Deposit: "0",
      Payment: "Pending",
      DueDate: form.DueDate ? formatDate(form.DueDate) : "",
      Notes: `${form.Notes} Card payment link sent from the website.`,
      TakenBy: "Website",
    };
    const created = await sheetdbFetch(ordersBase, { method: "POST", headers: sheetdbHeaders(), body: JSON.stringify({ data: [order] }) });
    if (!created.ok) throw new SheetError(created.status);

    // The sheet numbers new orders itself (Id column formula): find ours
    // by its stamp and the weekend code in its notes.
    const same = await getJson(`${ordersBase}/search?Date=${encodeURIComponent(day)}&Time=${encodeURIComponent(time)}`, sheetdbHeaders());
    const ours = (Array.isArray(same) ? same : []).filter((r) => String(r.Notes ?? "").includes(`Weekend order ${pedido} `) && /^\d+$/.test(String(r.Id ?? "")));
    const id = ours.map((r) => Number(r.Id)).sort((a, b) => b - a)[0];
    if (!id) {
      console.error("weekendCheckout: order saved but its Id wasn't found", pedido);
      return res.status(502).json({ error: "Order saved, link not ready" });
    }

    const marked = await sheetdbFetch(`${weekendBase}/Pedido/${encodeURIComponent(pedido)}?${sheet}`, {
      method: "PATCH",
      headers: weekendHeaders(),
      body: JSON.stringify({ data: { Estado: `Orden #${id}` } }),
    });
    if (!marked.ok) console.error("weekendCheckout: couldn't mark the weekend order", pedido, marked.status);
    return res.status(200).json(links(req, id));
  } catch (err) {
    console.error("weekendCheckout failed:", err);
    if (err instanceof SheetError && err.status === 429) return res.status(429).json({ error: SHEETDB_LIMIT_MESSAGE });
    return res.status(502).json({ error: "Sheet request failed" });
  }
}
