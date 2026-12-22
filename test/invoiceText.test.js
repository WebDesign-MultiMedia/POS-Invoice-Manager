import { describe, expect, it } from "vitest";
import { DEFAULT_INVOICE_LANG, INVOICE_TEXT, holidayIn, invoiceDate, orderTypeIn } from "../src/lib/invoiceText.js";
import { HOLIDAY_OPTIONS, ORDER_TYPES, REGULAR_ORDER } from "../src/lib/orderOptions.js";

describe("invoice in Spanish and English", () => {
  it("always opens in Spanish", () => {
    expect(DEFAULT_INVOICE_LANG).toBe("es");
  });

  it("both languages have every line", () => {
    expect(Object.keys(INVOICE_TEXT.es).sort()).toEqual(Object.keys(INVOICE_TEXT.en).sort());
  });

  it("dates read naturally in each language", () => {
    expect(invoiceDate("11/15/2026", "es")).toBe("15 de noviembre de 2026");
    expect(invoiceDate("01/05/2027", "en")).toBe("January 5, 2027");
    expect(invoiceDate("TBD", "es")).toBe("TBD");
    expect(invoiceDate("", "es")).toBe("");
  });

  it("every order type and holiday on the form has Spanish", () => {
    for (const type of ORDER_TYPES) expect(orderTypeIn(type, "es")).not.toBe(type);
    for (const h of HOLIDAY_OPTIONS.filter((h) => h !== REGULAR_ORDER)) expect(holidayIn(h, "es")).toBeTruthy();
    expect(holidayIn("Christmas Eve", "es")).toBe("Nochebuena");
    expect(orderTypeIn("Pick-up", "es")).toBe("Para recoger");
    expect(orderTypeIn("Weekend - Pick-up", "es")).toBe("Fin de semana - Para recoger");
    expect(orderTypeIn("Weekend - Delivery", "es")).toBe("Fin de semana - Entrega a domicilio");
  });

  it("English and unknown values stay as saved", () => {
    expect(orderTypeIn("Pick-up", "en")).toBe("Pick-up");
    expect(orderTypeIn("Something else", "es")).toBe("Something else");
    expect(holidayIn("My party", "es")).toBe("My party");
  });
});

describe("payment type on the invoice", () => {
  it("translates the order form's choices; others stay as saved", async () => {
    const { paymentIn } = await import("../src/lib/invoiceText.js");
    expect(paymentIn("Cash", "es")).toBe("Efectivo");
    expect(paymentIn("Card", "es")).toBe("Tarjeta");
    expect(paymentIn("Zelle", "es")).toBe("Zelle");
    expect(paymentIn("Pending", "es")).toBe("Pendiente de pago");
    expect(paymentIn("Pending", "en")).toBe("Not paid yet");
    expect(paymentIn("Cash", "en")).toBe("Cash");
    expect(paymentIn("Venmo", "es")).toBe("Venmo");
    expect(paymentIn("", "es")).toBe("");
  });
});

describe("Christmas message", () => {
  it("has the greeting in both languages, and the demo never names Lucy", async () => {
    const { INVOICE_TEXT } = await import("../src/lib/invoiceText.js");
    expect(INVOICE_TEXT.es.xmasGreeting).toBe("¡Feliz Navidad!");
    expect(INVOICE_TEXT.es.xmasFrom).toContain("su amiga Lucy");
    expect(INVOICE_TEXT.es.xmasThanks).toContain("que lo disfruten en familia");
    for (const lang of ["es", "en"]) {
      for (const key of ["xmasGreeting", "xmasFrom", "xmasFromDemo", "xmasThanks"]) expect(INVOICE_TEXT[lang][key]).toBeTruthy();
      expect(INVOICE_TEXT[lang].xmasFromDemo).not.toMatch(/Lucy|Lucia/i);
    }
  });
});

describe("We cater events line", () => {
  it("is in both languages, and the demo links to a made-up site", async () => {
    const { INVOICE_TEXT } = await import("../src/lib/invoiceText.js");
    const { DEMO_BRAND } = await import("../src/lib/demo.js");
    expect(INVOICE_TEXT.es.weCater).toBe("Hacemos Comida Para Eventos");
    expect(INVOICE_TEXT.en.weCater).toBeTruthy();
    expect(DEMO_BRAND.website.url).not.toMatch(/buffet|lucia/i);
  });
});
