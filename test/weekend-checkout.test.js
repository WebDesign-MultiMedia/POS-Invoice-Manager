import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockReq, mockRes } from "./helpers.js";

// The website's server asking for a card weekend order's pay link
// (api/_lib/weekendCheckout.js): signed, priced on the server only, made
// once. Throwaway test values only.
const prices = vi.hoisted(() => ({
  "Test Meat": { lb: null, media: null, entera: null },
  "Test Soup": { unit: null },
}));
vi.mock("../api/_lib/weekendPrices.js", () => ({ WEEKEND_PRICES: prices }));
vi.mock("stripe", () => ({
  default: vi.fn(function Stripe() {
    return { paymentMethods: { retrieve: vi.fn() }, paymentIntents: { create: vi.fn(), retrieve: vi.fn() } };
  }),
}));
vi.mock("twilio", () => ({ default: vi.fn(() => ({ messages: { create: vi.fn() } })) }));

const sheets = (await import("../api/sheets.js")).default;
const { signWeekendCheckout, isValidWeekendSignature } = await import("../api/_lib/weekendCheckout.js");
const { isValidShareToken } = await import("../api/_lib/auth.js");
const { itemPrice } = await import("../src/lib/format.js");
const { priceWeekendOrder } = await import("../src/lib/weekendOrders.js");

const SECRET = "test-weekend-link-secret";
const WEEKEND = "https://sheetdb.io/api/v1/weekend-sheet";
const ORDERS = "https://sheetdb.io/api/v1/restaurant-sheet";
let weekendRows;
let orders;
const fetchMock = vi.fn();

const json = (payload, status = 200) => ({ ok: status < 400, status, json: async () => payload, text: async () => "", clone: () => ({ text: async () => "" }) });

function sheetFetch(url, init = {}) {
  const u = new URL(String(url));
  const method = init.method || "GET";
  if (String(url).startsWith(WEEKEND)) {
    if (method === "GET") return json(weekendRows.filter((r) => r.Pedido === u.searchParams.get("Pedido")));
    if (method === "PATCH") {
      const code = decodeURIComponent(u.pathname.split("/").pop());
      const hit = weekendRows.filter((r) => r.Pedido === code);
      hit.forEach((r) => Object.assign(r, JSON.parse(init.body).data));
      return json({ updated: hit.length });
    }
  }
  if (String(url).startsWith(ORDERS)) {
    if (method === "POST") {
      for (const row of JSON.parse(init.body).data) orders.push({ ...row, Id: String(700 + orders.length + 1) });
      return json({ created: 1 });
    }
    if (method === "GET") return json(orders.filter((r) => r.Date === u.searchParams.get("Date") && r.Time === u.searchParams.get("Time")));
  }
  return json({}, 404);
}

function signedBody(data, { secret = SECRET, ts = Math.floor(Date.now() / 1000) } = {}) {
  const payload = JSON.stringify(data);
  return { action: "weekendCheckout", ts, payload, sig: signWeekendCheckout(secret, ts, payload) };
}

async function checkout(body) {
  const res = mockRes();
  await sheets(mockReq({ method: "POST", url: "/api/sheets", body, headers: { host: "pos.example.com" } }), res);
  return res;
}

function setPrices() {
  prices["Test Meat"] = { lb: 15, media: 60, entera: 110 };
  prices["Test Soup"] = { unit: 8.5 };
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "test-session-secret");
  vi.stubEnv("SHEETDB_ID", "restaurant-sheet");
  vi.stubEnv("WEEKEND_SHEETDB_ID", "weekend-sheet");
  vi.stubEnv("WEEKEND_LINK_SECRET", SECRET);
  prices["Test Meat"] = { lb: null, media: null, entera: null };
  prices["Test Soup"] = { unit: null };
  weekendRows = [
    { Fecha: "2026-12-17 10:12", Pedido: "K7Q2", Enviado: "WhatsApp", Dia: "Sábado (1 Test St)", Servicio: "Para llevar", Pago: "Tarjeta", Platillos: "Test Meat: 2 lb\nTest Meat: 1 media charola\nTest Soup: 2", Nombre: "Pat Test", Notas: "", Estado: "Nuevo", Telefono: "555-555-0100" },
    { Fecha: "2026-12-17 11:00", Pedido: "CASH", Pago: "Efectivo", Platillos: "Test Soup: 1", Nombre: "Cash Test", Estado: "Nuevo" },
  ];
  orders = [];
  fetchMock.mockReset().mockImplementation(sheetFetch);
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the signature", () => {
  it("accepts only a fresh, matching signature", () => {
    const now = 1_800_000_000;
    const body = { ts: now, payload: "{}", sig: signWeekendCheckout(SECRET, now, "{}") };
    expect(isValidWeekendSignature(SECRET, body, now)).toBe(true);
    expect(isValidWeekendSignature("other-secret", body, now)).toBe(false);
    expect(isValidWeekendSignature(SECRET, { ...body, payload: '{"x":1}' }, now)).toBe(false);
    expect(isValidWeekendSignature(SECRET, body, now + 6 * 60)).toBe(false);
    expect(isValidWeekendSignature(SECRET, { ...body, sig: "nope" }, now)).toBe(false);
  });

  it("refuses unsigned or wrongly signed requests before touching any sheet", async () => {
    setPrices();
    expect((await checkout({ action: "weekendCheckout", payload: '{"pedido":"K7Q2"}' })).statusCode).toBe(401);
    expect((await checkout(signedBody({ pedido: "K7Q2" }, { secret: "wrong" }))).statusCode).toBe(401);
    expect((await checkout(signedBody({ pedido: "K7Q2" }, { ts: Math.floor(Date.now() / 1000) - 600 }))).statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("weekend card checkout", () => {
  it("waits for prices: nothing is made until every dish has one", async () => {
    const res = await checkout(signedBody({ pedido: "K7Q2", fecha: "2026-12-17 10:12" }));
    expect(res.statusCode).toBe(409);
    expect(res.body.code).toBe("no_prices");
    expect(orders).toHaveLength(0);
  });

  it("makes a priced order, marks the weekend order and returns signed links", async () => {
    setPrices();
    const res = await checkout(signedBody({ pedido: "K7Q2", fecha: "2026-12-17 10:12" }));
    expect(res.statusCode).toBe(200);
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({
      Name: "Pat Test",
      Contact: "555-555-0100",
      Cost: "107.00",
      Payment: "Pending",
      PickupDelivery: "Weekend - Pick-up",
      DueDate: "12/19/2026",
      TakenBy: "Website",
      Items: "2x Test Meat (lb) ($30.00)\n1x Test Meat (half tray) ($60.00)\n2x Test Soup ($17.00)",
    });
    expect(orders[0]).not.toHaveProperty("Id", undefined);
    const id = orders[0].Id;
    expect(weekendRows[0].Estado).toBe(`Orden #${id}`);
    expect(res.body.id).toBe(id);
    const pay = new URL(res.body.payUrl);
    expect(pay.origin).toBe("https://pos.example.com");
    expect(pay.pathname).toBe("/pay");
    expect(isValidShareToken(id, pay.searchParams.get("token"))).toBe(true);
    expect(new URL(res.body.invoiceUrl).pathname).toBe("/invoice");
  });

  it("asking again for the same order returns the same order", async () => {
    setPrices();
    const body = { pedido: "K7Q2", fecha: "2026-12-17 10:12" };
    const first = await checkout(signedBody(body));
    const again = await checkout(signedBody(body));
    expect(again.statusCode).toBe(200);
    expect(again.body.id).toBe(first.body.id);
    expect(orders).toHaveLength(1);
  });

  it("only for card orders that exist and aren't cancelled", async () => {
    setPrices();
    expect((await checkout(signedBody({ pedido: "CASH" }))).body.code).toBe("not_card");
    expect((await checkout(signedBody({ pedido: "NONE" }))).statusCode).toBe(404);
    weekendRows[0].Estado = "Cancelado";
    expect((await checkout(signedBody({ pedido: "K7Q2" }))).body.code).toBe("cancelled");
    expect(orders).toHaveLength(0);
  });

  it("isn't set up without the shared secret", async () => {
    vi.stubEnv("WEEKEND_LINK_SECRET", "");
    expect((await checkout(signedBody({ pedido: "K7Q2" }))).statusCode).toBe(500);
  });
});

describe("priced lines", () => {
  it("reads a line's own amount", () => {
    expect(itemPrice("2x Test Meat (lb) ($30.00)")).toEqual({ text: "2x Test Meat (lb)", amount: 30 });
    expect(itemPrice("Deal (-$2.50)")).toEqual({ text: "Deal", amount: -2.5 });
    expect(itemPrice("Rice (half tray)").amount).toBeNull();
  });

  it("names what has no price", () => {
    expect(priceWeekendOrder("Test Meat: 2 lb", { "Test Meat": { lb: null } }).missing).toEqual(["Test Meat: 2 lb"]);
    expect(priceWeekendOrder("", {}).missing).toBeTruthy();
  });
});
