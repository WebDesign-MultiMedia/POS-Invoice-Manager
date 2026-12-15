// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import CardPrices from "../src/components/CardPrices.jsx";

// Before a card is charged, both prices are shown in dollars: debit /
// prepaid / cash with no fee, and the full credit card price.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root;
let el;
afterEach(() => {
  act(() => root?.unmount());
  el?.remove();
});
function show(cents) {
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
  act(() => root.render(h(CardPrices, { baseAmountCents: cents })));
  return el.textContent;
}

describe("CardPrices", () => {
  it("shows the debit price and the full credit card price with its fee", () => {
    const text = show(172000);
    expect(text).toContain("Debit card, prepaid or cash");
    expect(text).toContain("$1,720.00");
    expect(text).toContain("$1,771.60");
    expect(text).toContain("Amount due$1,720.00");
    expect(text).toContain("Card Processing Fee (3.0%)+ $51.60");
    expect(text).toContain("Credit card total$1,771.60");
  });

  it("shows nothing when there's no amount yet", () => {
    expect(show(0)).toBe("");
  });
});
