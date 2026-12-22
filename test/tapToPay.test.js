import { describe, expect, it } from "vitest";
import { tapPaymentResult } from "../src/lib/tapToPay.js";
import { invoiceBalance } from "../src/lib/totals.js";

describe("Tap to Pay (Stripe app)", () => {
  it("records the amount with no card fee, and it comes off the invoice", () => {
    const r = tapPaymentResult(172000, 0, "debit", 1766300000000);
    expect(r).toMatchObject({ id: "tap_1766300000000", baseAmountCents: 172000, surchargeCents: 0, totalCents: 172000, cardLabel: "Tap to Pay" });
    expect(r.id).toMatch(/^[A-Za-z0-9_]{1,80}$/);
    const row = { Amount: (r.baseAmountCents / 100).toFixed(2) };
    expect(invoiceBalance({ Cost: "1720", Deposit: "0" }, [row]).balanceDue).toBe(0);
  });
});

describe("Open the Stripe app", () => {
  it("runs the Open Stripe shortcut on iPhone and iPad, and opens Stripe's website elsewhere", async () => {
    const { stripeAppUrl } = await import("../src/lib/tapToPay.js");
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
    const ipad = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.2 Safari/605.1.15";
    expect(stripeAppUrl(iphone, 5)).toBe("shortcuts://run-shortcut?name=Open%20Stripe");
    expect(stripeAppUrl(ipad, 5)).toBe("shortcuts://run-shortcut?name=Open%20Stripe");
    expect(stripeAppUrl(ipad, 0)).toBe("https://dashboard.stripe.com/");
    expect(stripeAppUrl("Mozilla/5.0 (Linux; Android 15)", 5)).toBe("https://dashboard.stripe.com/");
  });
});

describe("Tap to Pay with a credit card", () => {
  it("records the amount, the credit card fee and the total", () => {
    const r = tapPaymentResult(20000, 600, "credit", 1);
    expect(r).toMatchObject({ baseAmountCents: 20000, surchargeCents: 600, totalCents: 20600, funding: "credit" });
  });
});
