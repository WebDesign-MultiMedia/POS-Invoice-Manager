import { describe, expect, it } from "vitest";
import { tapPaymentResult } from "../src/lib/tapToPay.js";
import { invoiceBalance } from "../src/lib/totals.js";

describe("Tap to Pay (Stripe app)", () => {
  it("records the amount with no card fee, and it comes off the invoice", () => {
    const r = tapPaymentResult(172000, 1766300000000);
    expect(r).toMatchObject({ id: "tap_1766300000000", baseAmountCents: 172000, surchargeCents: 0, totalCents: 172000, cardLabel: "Tap to Pay" });
    expect(r.id).toMatch(/^[A-Za-z0-9_]{1,80}$/);
    const row = { Amount: (r.baseAmountCents / 100).toFixed(2) };
    expect(invoiceBalance({ Cost: "1720", Deposit: "0" }, [row]).balanceDue).toBe(0);
  });
});
