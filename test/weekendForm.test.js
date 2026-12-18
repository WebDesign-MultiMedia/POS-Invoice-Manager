// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  BLANK_WEEKEND_FORM,
  isBlankWeekendForm,
  nextWeekday,
  orderToWeekendForm,
  readWeekendDraft,
  weekdayOf,
  weekendFormItems,
  weekendFormMissing,
  weekendFormToOrder,
  weekendMenu,
  weekendRowToForm,
  writeWeekendDraft,
} from "../src/lib/weekendForm.js";
import { isWeekendOrder } from "../src/lib/orderOptions.js";
import { getTotalQuantity } from "../src/lib/format.js";

// Made-up dishes and prices only.
const PRICES = {
  Tamales: { unit: 3 },
  Brisket: { lb: 15, media: 60, entera: null },
};
const menu = weekendMenu(PRICES);
const filled = (over = {}) => ({ ...BLANK_WEEKEND_FORM, Name: "Pat", Contact: "555-0100", DueDate: "2026-12-19", Cost: "36", ...over });

afterEach(() => sessionStorage.clear());

describe("weekend order form", () => {
  it("lists each dish with its sizes and prices", () => {
    expect(menu).toEqual([
      { dish: "Tamales", units: [{ key: "unit", label: "Each", price: 3 }] },
      {
        dish: "Brisket",
        units: [
          { key: "lb", label: "lb", price: 15 },
          { key: "media", label: "Half tray", price: 60 },
          { key: "entera", label: "Full tray", price: null },
        ],
      },
    ]);
  });

  it("writes priced lines and adds them up", () => {
    const form = filled({ Qty: { "Tamales|unit": 2, "Brisket|lb": 2, "Brisket|media": 0 } });
    expect(weekendFormItems(form, menu)).toEqual({ items: "2x Tamales ($6.00)\n2x Brisket (lb) ($30.00)", total: "36.00" });
    expect(getTotalQuantity(weekendFormItems(form, menu).items)).toBe(4);
  });

  it("has no total when a dish has no price or there are other items", () => {
    expect(weekendFormItems(filled({ Qty: { "Brisket|entera": 1 } }), menu)).toEqual({ items: "1x Brisket (full tray)", total: null });
    expect(weekendFormItems(filled({ Qty: { "Tamales|unit": 1 }, Extra: "2x Tortillas\n" }), menu)).toEqual({ items: "1x Tamales ($3.00)\n2x Tortillas", total: null });
  });

  it("says what's missing", () => {
    expect(weekendFormMissing({ ...BLANK_WEEKEND_FORM }, menu)).toEqual(["Name", "Contact", "DueDate", "Items", "Cost"]);
    expect(weekendFormMissing(filled({ Service: "Delivery", Qty: { "Tamales|unit": 1 } }), menu)).toEqual(["Address"]);
  });

  it("saves as a weekend order type, apart from customer orders", () => {
    const pickup = weekendFormToOrder(filled({ Place: "1 Test St", Qty: { "Tamales|unit": 2 }, DueTime: "13:30" }), menu);
    expect(pickup).toMatchObject({ PickupDelivery: "Weekend - Pick-up", Address: "Pick-up at 1 Test St", DueDate: "12/19/2026", DueTime: "1:30 PM", Payment: "Pending", Items: "2x Tamales ($6.00)", Holiday: "Regular" });
    expect(isWeekendOrder(pickup)).toBe(true);
    const delivery = weekendFormToOrder(filled({ Service: "Delivery", Address: "9 Home Rd", Qty: { "Tamales|unit": 1 } }), menu);
    expect(delivery).toMatchObject({ PickupDelivery: "Weekend - Delivery", Address: "9 Home Rd" });
    expect(isWeekendOrder({ PickupDelivery: "Pick-up" })).toBe(false);
    expect(isWeekendOrder({ PickupDelivery: "Catering - Drop-off" })).toBe(false);
  });

  it("fills in from a website order, counting the dishes it knows", () => {
    const form = weekendRowToForm(
      { Fecha: "2026-12-17 10:00", Pedido: "ABC123", Dia: "Sábado (1 Test St)", Servicio: "Para llevar", Pago: "Tarjeta", Platillos: "Tamales: 4\nBrisket: 1 media charola\nMystery: 2", Nombre: "Pat" },
      menu
    );
    expect(form).toMatchObject({ Name: "Pat", DueDate: "2026-12-19", Service: "Pick-up", Place: "1 Test St", Qty: { "Tamales|unit": 4, "Brisket|media": 1 }, Extra: "2x Mystery", Cost: "" });
    expect(form.Notes).toMatch(/ABC123/);
    const priced = weekendRowToForm({ Dia: "Domingo (x)", Servicio: "Entrega a domicilio", Direccion: "9 Home Rd", Platillos: "Tamales: 2" }, menu);
    expect(priced).toMatchObject({ Service: "Delivery", Address: "9 Home Rd", Place: "", Cost: "6.00" });
  });

  it("reads a saved weekend order back to edit it", () => {
    const saved = weekendFormToOrder(filled({ Place: "1 Test St", Qty: { "Tamales|unit": 2, "Brisket|entera": 1 }, Extra: "2x Tortillas", DueTime: "09:05", Notes: "Hi" }), menu);
    const back = orderToWeekendForm(saved, menu);
    expect(back).toMatchObject({ Qty: { "Tamales|unit": 2, "Brisket|entera": 1 }, Extra: "2x Tortillas", Place: "1 Test St", DueDate: "2026-12-19", DueTime: "09:05", Service: "Pick-up", Notes: "Hi" });
    expect(weekendFormToOrder(back, menu).Items).toBe(saved.Items);
  });

  it("finds this weekend's days", () => {
    const thursday = new Date(2026, 11, 17);
    expect(nextWeekday(6, thursday)).toBe("2026-12-19");
    expect(nextWeekday(0, thursday)).toBe("2026-12-20");
    expect(nextWeekday(6, new Date(2026, 11, 19))).toBe("2026-12-19");
    expect(weekdayOf("2026-12-19")).toBe(6);
    expect(weekdayOf("")).toBe(null);
  });

  it("keeps its own draft with the website order code", () => {
    expect(isBlankWeekendForm(BLANK_WEEKEND_FORM)).toBe(true);
    expect(isBlankWeekendForm({ ...BLANK_WEEKEND_FORM, Qty: { "Tamales|unit": 0 } })).toBe(true);
    writeWeekendDraft(filled(), "ABC123");
    expect(readWeekendDraft()).toMatchObject({ form: { Name: "Pat" }, code: "ABC123" });
    expect(sessionStorage.getItem("pim-order-draft")).toBeNull();
    writeWeekendDraft(BLANK_WEEKEND_FORM);
    expect(readWeekendDraft()).toBeNull();
  });
});
