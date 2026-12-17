// Weekend orders: the Saturday/Sunday orders customers send from the
// restaurant website's weekend page (the "blfm-weekend-orders" Vercel
// project saves each one as a row in its sheet's "Pedidos" tab). Here the
// restaurant owner sees them and turns each one into a regular order, which
// then gets its invoice and payment like any other order.
//
// That sheet has its own SheetDB API, set in this project's server env vars
// (never sent to the browser):
//   WEEKEND_SHEETDB_ID    the SheetDB API id (the bare id or the whole
//                         https://sheetdb.io/api/v1/<id> address)
//   WEEKEND_SHEETDB_TAB   optional, default "Pedidos"
//   WEEKEND_SHEETDB_USER  } only if Basic Auth is on for that API
//   WEEKEND_SHEETDB_PASS  }
//
// Reached through /api/sheets (no new serverless function):
//   GET  ?action=weekendOrders                       every row, newest first
//   POST { action: "updateWeekendOrder", pedido, estado }
//        sets the row's Estado: "Nuevo", "Cancelado" or "Orden #<id>"
//
// Only the restaurant owner's login (role "staff") may use it: not
// employees, and never the Web Design account.
//
// The tab's headers (written by the website):
//   Fecha | Pedido | Enviado | Dia | Servicio | Pago | Platillos | Direccion | Nombre | Notas | Idioma | Estado | Telefono
// (Telefono: the phone a card customer types; older rows may not have it)

import { readSessionInfo } from "./auth.js";
import { SHEETDB_LIMIT_MESSAGE, sheetdbFetch } from "./sheetdb.js";

export const WEEKEND_ACTIONS = ["weekendOrders", "updateWeekendOrder"];

export const WEEKEND_FIELDS = ["Fecha", "Pedido", "Enviado", "Dia", "Servicio", "Pago", "Platillos", "Direccion", "Nombre", "Notas", "Idioma", "Estado", "Telefono"];

const ORDER_CODE = /^[A-Z0-9]{4,8}$/;

// Accept the bare id or the whole SheetDB address, like the website does.
export function weekendSheetId() {
  return String(process.env.WEEKEND_SHEETDB_ID || "")
    .trim()
    .replace(/^.*sheetdb\.io\/api\/v1\//i, "")
    .replace(/[/?#].*$/, "");
}

export const weekendTab = () => String(process.env.WEEKEND_SHEETDB_TAB || "Pedidos").trim() || "Pedidos";

export function weekendHeaders() {
  const h = { "Content-Type": "application/json" };
  const { WEEKEND_SHEETDB_USER: user, WEEKEND_SHEETDB_PASS: pass } = process.env;
  if (user && pass) h.Authorization = `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`;
  return h;
}

// Only the known columns, as trimmed text.
export function cleanWeekendRow(row) {
  const out = {};
  for (const f of WEEKEND_FIELDS) out[f] = String(row?.[f] ?? "").trim();
  return out;
}

// The Estado values the app may write.
export function isValidEstado(value) {
  return value === "Nuevo" || value === "Cancelado" || /^Orden #\d{1,7}$/.test(value);
}

async function failed(response, res) {
  console.error("weekend: SheetDB responded", response.status, await response.text().catch(() => ""));
  if (response.status === 429) return res.status(429).json({ error: SHEETDB_LIMIT_MESSAGE });
  return res.status(502).json({ error: "Couldn't reach the weekend orders sheet. Try again in a moment." });
}

export async function handleWeekend(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const session = await readSessionInfo(req);
  if (!session) return res.status(401).json({ error: "Please log in" });
  if (session.role !== "staff") return res.status(403).json({ error: "Weekend orders are only on the restaurant owner's login." });
  const id = weekendSheetId();
  if (!id) {
    console.error("weekend: WEEKEND_SHEETDB_ID is not set");
    return res.status(500).json({ error: "The weekend orders sheet isn't connected yet (WEEKEND_SHEETDB_ID in Vercel)." });
  }
  const base = `https://sheetdb.io/api/v1/${encodeURIComponent(id)}`;
  const sheet = `sheet=${encodeURIComponent(weekendTab())}`;

  try {
    if (req.method === "GET") {
      const response = await sheetdbFetch(`${base}?${sheet}`, { headers: weekendHeaders() });
      if (!response.ok) return failed(response, res);
      const rows = await response.json();
      const orders = (Array.isArray(rows) ? rows : [])
        .map(cleanWeekendRow)
        .filter((r) => r.Platillos || r.Nombre)
        .reverse();
      return res.status(200).json({ orders });
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "Method not allowed" });
    }
    const pedido = String(req.body?.pedido ?? "").trim();
    const estado = String(req.body?.estado ?? "").trim();
    if (!ORDER_CODE.test(pedido)) return res.status(400).json({ error: "Missing or invalid order code" });
    if (!isValidEstado(estado)) return res.status(400).json({ error: "Invalid status" });
    const response = await sheetdbFetch(`${base}/Pedido/${encodeURIComponent(pedido)}?${sheet}`, {
      method: "PATCH",
      headers: weekendHeaders(),
      body: JSON.stringify({ data: { Estado: estado } }),
    });
    if (response.status === 404) return res.status(404).json({ error: "That weekend order isn't in the sheet any more." });
    if (!response.ok) return failed(response, res);
    const payload = await response.json().catch(() => null);
    if (!Number(payload?.updated)) return res.status(404).json({ error: "That weekend order isn't in the sheet any more." });
    return res.status(200).json({ ok: true, Estado: estado });
  } catch (err) {
    console.error("weekend: request failed", err);
    return res.status(502).json({ error: "Couldn't reach the weekend orders sheet. Try again in a moment." });
  }
}
