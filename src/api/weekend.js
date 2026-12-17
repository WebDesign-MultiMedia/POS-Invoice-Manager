// The website's weekend orders, through /api/sheets (api/_lib/weekend.js).
// The server holds that sheet's SheetDB id; the browser never sees it.
// In demo mode everything is answered from made-up sample orders.
import { reportIfLoggedOut } from "../lib/auth.jsx";
import { isDemo, DEMO_RESET_EVENT } from "../lib/demo.js";
import { apiErrorFrom, ApiError } from "../lib/errors.js";
import { DEMO_WEEKEND_ORDERS } from "../lib/weekendOrders.js";

const SHEETS_API = "/api/sheets";

async function check(res) {
  if (!res.ok) {
    reportIfLoggedOut(res);
    throw await apiErrorFrom(res);
  }
  return res.json();
}

// ---------- demo (in memory only; starts over with each demo) ----------
let demoRows = null;
const demoList = () => (demoRows ||= DEMO_WEEKEND_ORDERS.map((r) => ({ ...r })));
if (typeof window !== "undefined") window.addEventListener(DEMO_RESET_EVENT, () => (demoRows = null));
const later = (v) => new Promise((resolve) => setTimeout(() => resolve(JSON.parse(JSON.stringify(v))), 250));

// Newest first.
export async function fetchWeekendOrders() {
  if (isDemo()) return (await later({ orders: demoList() })).orders;
  return (await check(await fetch(`${SHEETS_API}?action=weekendOrders`))).orders;
}

// estado: "Nuevo", "Cancelado" or "Orden #<id>".
export async function setWeekendStatus(pedido, estado) {
  if (isDemo()) {
    const row = demoList().find((r) => r.Pedido === pedido);
    if (!row) throw new ApiError(404, "That weekend order isn't in the list any more.");
    row.Estado = estado;
    return later({ ok: true, Estado: estado });
  }
  return check(
    await fetch(SHEETS_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "updateWeekendOrder", pedido, estado }),
    })
  );
}
