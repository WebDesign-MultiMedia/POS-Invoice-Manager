import { describe, expect, it } from "vitest";
import { newPayment, payLinkUrl } from "../src/components/PayLinkQr.jsx";

describe("Pay Invoice QR = the pay link", () => {
  it("points at the customer's pay page for that invoice", () => {
    expect(payLinkUrl("713", "abc/123", "https://pos.example.com")).toBe("https://pos.example.com/pay?share=1&id=713&token=abc%2F123");
  });

  it("notices only a payment that wasn't there when the QR showed", () => {
    const known = new Set(["pi_old"]);
    expect(newPayment([{ PaymentIntentId: "pi_old" }], known)).toBeNull();
    expect(newPayment([{ PaymentIntentId: "pi_old" }, { PaymentIntentId: "pi_new", Amount: "100.00" }], known)).toMatchObject({ PaymentIntentId: "pi_new" });
    expect(newPayment([], known)).toBeNull();
  });
});
