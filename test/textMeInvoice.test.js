// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import TextMeInvoice, { smsHref, smsNumber } from "../src/components/TextMeInvoice.jsx";

// "Text the invoice": the customer types a phone number, and their own
// Messages opens with that number and the signed invoice link filled in.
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
  return el;
}

describe("phone numbers for texting", () => {
  it("turns a typed US number into a texting address", () => {
    expect(smsNumber("(347) 555-0123")).toBe("+13475550123");
    expect(smsNumber("1 347 555 0123")).toBe("+13475550123");
    expect(smsNumber("555-0123")).toBeNull();
    expect(smsNumber("")).toBeNull();
  });

  it("builds the Messages link with the number and the note", () => {
    expect(smsHref("+13475550123", "Factura #708: https://x/invoice?id=708")).toBe("sms:+13475550123?&body=Factura%20%23708%3A%20https%3A%2F%2Fx%2Finvoice%3Fid%3D708");
  });
});

describe("TextMeInvoice", () => {
  it("has a phone box and a Send button, in the page's language", () => {
    const root = show({ invoiceId: "708", token: "abc123", lang: "es", brandName: "Demo Café" });
    expect(root.textContent).toContain("Enviar la factura por texto");
    expect(root.querySelector("input[type=tel]").placeholder).toBe("Teléfono");
    expect(root.querySelector("button").textContent).toContain("Enviar");
  });

  it("asks for a full number before opening Messages", () => {
    const root = show({ invoiceId: "708", token: "abc123", lang: "en", brandName: "Demo Café" });
    act(() => root.querySelector("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(root.querySelector("[role=alert]").textContent).toBe("Type a 10-digit phone number.");
  });

  it("shows nothing without a signed link", () => {
    expect(show({ invoiceId: "708", token: "" }).innerHTML).toBe("");
  });
});
