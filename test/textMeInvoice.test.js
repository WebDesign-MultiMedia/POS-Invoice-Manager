// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import TextMeInvoice from "../src/components/TextMeInvoice.jsx";

// "Text me the invoice" opens the customer's own Messages with the signed
// invoice link ready (nothing is sent by the business).
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root;
let el;
afterEach(() => {
  act(() => root?.unmount());
  el?.remove();
});
function show(props) {
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
  act(() => root.render(h(TextMeInvoice, props)));
  return el.querySelector("a");
}

describe("TextMeInvoice", () => {
  it("opens Messages with the invoice link, in the page's language", () => {
    const a = show({ invoiceId: "708", token: "abc123", lang: "es", brandName: "Demo Café" });
    expect(a.textContent).toContain("Enviarme la factura por texto");
    const href = a.getAttribute("href");
    expect(href.startsWith("sms:?&body=")).toBe(true);
    const body = decodeURIComponent(href.slice("sms:?&body=".length));
    expect(body).toBe(`Factura #708 de Demo Café: ${window.location.origin}/invoice?id=708&token=abc123&share=1`);
  });

  it("English when the page is in English", () => {
    const a = show({ invoiceId: "708", token: "abc123", lang: "en", brandName: "Demo Café" });
    expect(a.textContent).toContain("Text me the invoice");
    expect(decodeURIComponent(a.getAttribute("href"))).toContain("Invoice #708 from Demo Café");
  });

  it("shows nothing without a signed link", () => {
    expect(show({ invoiceId: "708", token: "" })).toBeNull();
  });
});
