import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockReq, mockRes, cookieFrom } from "./helpers.js";
import { weekendItemsText, weekendDueDate, weekendToOrderForm, weekendStatus, weekendDay } from "../src/lib/weekendOrders.js";

// The website's weekend orders: their own sheet (WEEKEND_SHEETDB_ID), the
// restaurant owner's login only. Throwaway test values only.
vi.mock("stripe", () => ({
  default: vi.fn(function Stripe() {
    return { paymentMethods: { retrieve: vi.fn() }, paymentIntents: { create: vi.fn(), retrieve: vi.fn() } };
  }),
}));
vi.mock("twilio", () => ({ default: vi.fn(() => ({ messages: { create: vi.fn() } })) }));

const { hashPassword } = await import("../api/_lib/auth.js");
const auth = (await import("../api/auth.js")).default;
const sheets = (await import("../api/sheets.js")).default;

const STAFF_PASSWORD = "a long staff test password";
const WEB_PASSWORD = "a long web design test password";
const BASE = "https://sheetdb.io/api/v1/weekend-sheet";
let rows;
const fetchMock = vi.fn();

function sheetFetch(url, init = {}) {
  const u = String(url);
  const json = (payload, status = 200) => ({ ok: status < 400, status, json: async () => payload, text: async () => "", clone: () => ({ text: async () => "" }) });
  if (!u.startsWith(BASE)) return json([]);
  const method = init.method || "GET";
  if (method === "GET") return json(rows);
  if (method === "PATCH") {
    const code = decodeURIComponent(u.slice(BASE.length).split("/")[2].split("?")[0]);
    const row = rows.find((r) => r.Pedido === code);
    if (!row) return json({ updated: 0 });
    Object.assign(row, JSON.parse(init.body).data);
    return json({ updated: 1 });
  }
  return json({}, 405);
}

async function loginAs(identifier, password) {
  const res = mockRes();
  await auth(mockReq({ method: "POST", url: "/api/auth", body: { action: "login", identifier, password } }), res);
  return cookieFrom(res);
}

async function call(cookie, { method = "GET", url = "/api/sheets?action=weekendOrders", body } = {}) {
  const res = mockRes();
  await sheets(mockReq({ method, url, body, cookie }), res);
  return res;
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "test-session-secret");
  vi.stubEnv("STAFF_ACCOUNTS", JSON.stringify({ "staff@example.com": hashPassword(STAFF_PASSWORD) }));
  vi.stubEnv("WEB_ACCOUNTS", JSON.stringify({ "web@example.com": hashPassword(WEB_PASSWORD) }));
  vi.stubEnv("SHEETDB_ID", "restaurant-sheet");
  vi.stubEnv("WEEKEND_SHEETDB_ID", `${BASE}`);
  rows = [
    { Fecha: "2026-12-10 09:00", Pedido: "OLD111", Dia: "Sábado (1 Test St)", Platillos: "Test Dish: 2", Nombre: "First", Estado: "Nuevo", Extra: "not sent" },
    { Fecha: "2026-12-17 10:00", Pedido: "NEW222", Dia: "Domingo (2 Test St)", Platillos: "Test Dish: 1 lb", Nombre: "Second", Estado: "Nuevo" },
  ];
  fetchMock.mockReset().mockImplementation(sheetFetch);
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("weekend orders API", () => {
  it("gives the owner's login the rows, newest first, from its own sheet and tab", async () => {
    const res = await call(await loginAs("staff@example.com", STAFF_PASSWORD));
    expect(res.statusCode).toBe(200);
    expect(res.body.orders.map((r) => r.Pedido)).toEqual(["NEW222", "OLD111"]);
    expect(res.body.orders[0]).not.toHaveProperty("Extra");
    expect(String(fetchMock.mock.calls[0][0])).toBe(`${BASE}?sheet=Pedidos`);
  });

  it("refuses no login and the Web Design login", async () => {
    expect((await call("")).statusCode).toBe(401);
    expect((await call(await loginAs("web@example.com", WEB_PASSWORD))).statusCode).toBe(403);
    expect(fetchMock.mock.calls.some(([u]) => String(u).startsWith(BASE))).toBe(false);
  });

  it("sets only allowed statuses on the row with that code", async () => {
    const cookie = await loginAs("staff@example.com", STAFF_PASSWORD);
    const ok = await call(cookie, { method: "POST", url: "/api/sheets", body: { action: "updateWeekendOrder", pedido: "NEW222", estado: "Orden #714" } });
    expect(ok.statusCode).toBe(200);
    expect(rows[1].Estado).toBe("Orden #714");
    const bad = await call(cookie, { method: "POST", url: "/api/sheets", body: { action: "updateWeekendOrder", pedido: "NEW222", estado: "=HACK()" } });
    expect(bad.statusCode).toBe(400);
    const missing = await call(cookie, { method: "POST", url: "/api/sheets", body: { action: "updateWeekendOrder", pedido: "NOPE99", estado: "Cancelado" } });
    expect(missing.statusCode).toBe(404);
  });

  it("says so when the sheet isn't connected", async () => {
    vi.stubEnv("WEEKEND_SHEETDB_ID", "");
    const res = await call(await loginAs("staff@example.com", STAFF_PASSWORD));
    expect(res.statusCode).toBe(500);
    expect(res.body.error).toMatch(/WEEKEND_SHEETDB_ID/);
  });
});

describe("weekend order to order form", () => {
  it("turns the website's dish lines into Nx order lines", () => {
    expect(weekendItemsText("Carnitas: 2 lb\nConsomé: 1 media charola\nChivo: 3 charolas enteras\nConsomé: 2")).toBe(
      "2x Carnitas (lb)\n1x Consomé (half tray)\n3x Chivo (full tray)\n2x Consomé"
    );
  });

  it("finds the Saturday or Sunday on or after the day it was sent", () => {
    expect(weekendDueDate("2026-12-17 10:00", "Sábado (x)")).toBe("2026-12-19");
    expect(weekendDueDate("2026-12-17 10:00", "Domingo (x)")).toBe("2026-12-20");
    expect(weekendDueDate("2026-12-19 08:00", "Sábado (x)")).toBe("2026-12-19");
    expect(weekendDueDate("", "Sábado")).toBe("");
  });

  it("fills in the form for pick-up and delivery", () => {
    const pickup = weekendToOrderForm({ Fecha: "2026-12-17 10:00", Pedido: "ABC123", Enviado: "WhatsApp", Dia: "Sábado (1 Test St)", Servicio: "Para llevar", Pago: "Zelle", Platillos: "Test: 2", Nombre: "Pat", Notas: "No onion" });
    expect(pickup).toMatchObject({ Name: "Pat", Address: "Pick-up at 1 Test St", PickupDelivery: "Weekend - Pick-up", Payment: "Pending", Items: "2x Test", DueDate: "2026-12-19", Contact: "", Cost: "" });
    expect(weekendToOrderForm({ Telefono: " 555-555-0100 " }).Contact).toBe("555-555-0100");
    expect(pickup.Notes).toMatch(/ABC123.*WhatsApp.*Will pay with Zelle.*No onion/);
    const delivery = weekendToOrderForm({ Dia: "Domingo (2 Test St)", Servicio: "Entrega a domicilio", Direccion: "9 Home Rd", Platillos: "Test: 1 lb" });
    expect(delivery).toMatchObject({ Address: "9 Home Rd", PickupDelivery: "Weekend - Delivery" });
  });

  it("reads the status", () => {
    expect(weekendStatus({ Estado: "Nuevo" }).key).toBe("new");
    expect(weekendStatus({ Estado: "" }).key).toBe("new");
    expect(weekendStatus({ Estado: "Orden #714" })).toEqual({ key: "done", orderId: "714" });
    expect(weekendStatus({ Estado: "Cancelado" }).key).toBe("cancelled");
    expect(weekendDay("Domingo (2 Test St)")).toEqual({ label: "Sunday", place: "2 Test St" });
  });
});
