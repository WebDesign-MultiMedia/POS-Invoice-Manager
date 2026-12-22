import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockReq, mockRes } from "./helpers.js";

// Paying from the customer's invoice link: no login, a signed token, and
// the amount always comes from the sheet. Stripe and SheetDB are mocked.
const stripeMock = vi.hoisted(() => ({
  paymentMethods: { retrieve: vi.fn() },
  paymentIntents: { create: vi.fn(), retrieve: vi.fn() },
  checkout: { sessions: { create: vi.fn(), retrieve: vi.fn(), expire: vi.fn() } },
}));
const twilioSend = vi.hoisted(() => vi.fn());
vi.mock("twilio", () => ({
  default: vi.fn(() => ({ messages: { create: twilioSend } })),
}));
vi.mock("stripe", () => ({
  default: vi.fn(function Stripe() {
    return stripeMock;
  }),
}));

const { default: handler, resetShareTries } = await import("../api/create-payment-intent.js");
const { shareTokenFor, walkupTokenFor } = await import("../api/_lib/auth.js");

let invoice;
let payments;
let posted;
const fetchMock = vi.fn();
let ip = 0;

beforeEach(() => {
  resetShareTries();
  vi.stubEnv("SESSION_SECRET", "test-session-secret");
  vi.stubEnv("SHEETDB_ID", "test-sheet");
  invoice = { Id: "708", Name: "Pat", Cost: "1720", Deposit: "0", Deleted: "" };
  payments = [];
  posted = [];
  fetchMock.mockReset().mockImplementation(async (url, init = {}) => {
    const u = String(url);
    const json = (payload) => ({ ok: true, status: 200, json: async () => payload });
    if ((init.method || "GET") === "POST") {
      posted.push(JSON.parse(init.body));
      return json({ created: 1 });
    }
    if (u.includes("sheet=CardPayments")) return json(payments);
    if (u.includes("/search?Id=")) return json([invoice]);
    return json([]);
  });
  vi.stubGlobal("fetch", fetchMock);
  stripeMock.paymentMethods.retrieve.mockReset().mockResolvedValue({ card: { funding: "credit", brand: "visa", last4: "4242" } });
  stripeMock.paymentIntents.create.mockReset().mockImplementation(async (params) => ({
    id: "pi_3ShareAbc123456",
    client_secret: "secret",
    status: "succeeded",
    amount: params.amount,
    metadata: params.metadata,
    receipt_email: params.receipt_email || null,
    latest_charge: { receipt_url: "https://pay.stripe.com/receipts/x", payment_method_details: { card: { brand: "visa", last4: "4242", funding: "credit" } } },
  }));
  stripeMock.paymentIntents.retrieve.mockReset();
  twilioSend.mockReset().mockResolvedValue({ sid: "SM1" });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Each call from its own connection, so the per-connection try limit
// doesn't get in the way (one test checks the limit itself).
function post(body, sameIp = false) {
  const res = mockRes();
  const req = mockReq({ method: "POST", body, headers: { "x-forwarded-for": sameIp ? "9.9.9.9" : `10.0.0.${++ip}` } });
  return handler(req, res).then(() => res);
}
const pay = (extra = {}) => post({ action: "share-pay", invoiceId: "708", token: shareTokenFor("708"), paymentMethodId: "pm_1", ...extra });

describe("pay from the invoice link", () => {
  it("refuses a wrong or missing token, without touching Stripe or the sheet", async () => {
    for (const token of ["", "nope", shareTokenFor("709")]) {
      expect((await post({ action: "share-pay", invoiceId: "708", token, paymentMethodId: "pm_1" })).statusCode).toBe(404);
    }
    expect(stripeMock.paymentIntents.create).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("charges the balance from the sheet, plus the credit card fee, whatever the browser sends", async () => {
    const res = await pay({ baseAmountCents: 1 });
    expect(res.statusCode).toBe(200);
    const params = stripeMock.paymentIntents.create.mock.calls[0][0];
    expect(params.amount).toBe(177160); // $1,720.00 + $51.60
    expect(params.metadata).toMatchObject({ source: "invoice_link", invoice_no: "708", base_amount_cents: "172000", surcharge_cents: "5160" });
    expect(res.body).toMatchObject({ totalCents: 177160, recorded: true });
  });

  it("takes the deposit and earlier card payments off, and debit cards pay no fee", async () => {
    invoice.Deposit = "400";
    payments = [{ InvoiceId: "708", Amount: "320.00", PaymentIntentId: "pi_old" }];
    stripeMock.paymentMethods.retrieve.mockResolvedValue({ card: { funding: "debit", brand: "visa", last4: "1111" } });
    await pay();
    expect(stripeMock.paymentIntents.create.mock.calls[0][0].amount).toBe(100000);
  });

  it("charges just the deposit still owed when the customer picks the deposit", async () => {
    invoice.DepositDue = "1400";
    payments = [{ InvoiceId: "708", Amount: "300.00", PaymentIntentId: "pi_old" }];
    const res = await pay({ choice: "deposit", baseAmountCents: 1 });
    expect(res.statusCode).toBe(200);
    const params = stripeMock.paymentIntents.create.mock.calls[0][0];
    expect(params.metadata).toMatchObject({ payment_kind: "deposit", base_amount_cents: "110000" });
    expect(params.amount).toBe(113300); // $1,100.00 + 3% credit card fee
    expect(res.body.remainingCents).toBe(142000 - 110000);
    expect(posted[0].Note).toBe("Deposit paid from the invoice link");
  });

  it("refuses the deposit choice when there's no deposit left to pay", async () => {
    invoice.DepositDue = "";
    expect((await pay({ choice: "deposit" })).statusCode).toBe(409);
    invoice.DepositDue = "200";
    payments = [{ InvoiceId: "708", Amount: "250.00" }];
    expect((await pay({ choice: "deposit" })).statusCode).toBe(409);
    expect(stripeMock.paymentIntents.create).not.toHaveBeenCalled();
  });

  it("saves the payment to the CardPayments tab so it comes off the balance", async () => {
    await pay({ email: "pat@example.com" });
    expect(posted).toHaveLength(1);
    expect(posted[0]).toMatchObject({ InvoiceId: "708", Name: "Pat", Amount: "1720.00", Fee: "51.60", Total: "1771.60", Funding: "credit", Card: "Visa •••• 4242", PaymentIntentId: "pi_3ShareAbc123456", SoldBy: "Customer (invoice link)" });
    expect(posted[0].Date).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  });

  it("won't charge an invoice that's already paid (or deleted)", async () => {
    payments = [{ InvoiceId: "708", Amount: "1720.00" }];
    expect((await pay()).statusCode).toBe(409);
    payments = [];
    invoice.Deleted = "12/15/2026 9:00 AM by Ana";
    expect((await pay()).statusCode).toBe(404);
    expect(stripeMock.paymentIntents.create).not.toHaveBeenCalled();
  });

  it("after the bank's extra check, saves the payment once it really went through", async () => {
    stripeMock.paymentIntents.retrieve.mockResolvedValue({
      id: "pi_3ShareAbc123456",
      status: "succeeded",
      amount: 177160,
      metadata: { source: "invoice_link", invoice_no: "708", base_amount_cents: "172000", surcharge_cents: "5160", card_funding: "credit" },
      latest_charge: { receipt_url: "https://pay.stripe.com/receipts/x", payment_method_details: { card: { brand: "visa", last4: "4242" } } },
    });
    const record = (body) => post({ action: "share-record", invoiceId: "708", token: shareTokenFor("708"), paymentIntentId: "pi_3ShareAbc123456", ...body });
    expect((await record()).statusCode).toBe(200);
    expect(posted).toHaveLength(1);
    // Already saved: not saved twice.
    payments = [{ InvoiceId: "708", PaymentIntentId: "pi_3ShareAbc123456", Amount: "1720.00" }];
    expect((await record()).statusCode).toBe(200);
    expect(posted).toHaveLength(1);
    // Another invoice's payment can't be recorded through this link.
    stripeMock.paymentIntents.retrieve.mockResolvedValue({ id: "pi_3ShareAbc123456", status: "succeeded", metadata: { source: "invoice_link", invoice_no: "709" } });
    expect((await record()).statusCode).toBe(404);
  });

  it("limits tries from one connection", async () => {
    let last;
    for (let i = 0; i < 10; i++) last = await post({ action: "share-pay", invoiceId: "708", token: shareTokenFor("708"), paymentMethodId: "pm_1" }, true);
    expect(last.statusCode).toBe(429);
  });

  describe("text to the owner", () => {
    beforeEach(() => {
      vi.stubEnv("OWNER_ALERT_PHONES", "718-555-0100, (917) 555-0101");
      vi.stubEnv("TWILIO_ACCOUNT_SID", "AC_test");
      vi.stubEnv("TWILIO_AUTH_TOKEN", "test");
      vi.stubEnv("TWILIO_PHONE_NUMBER", "+15555550000");
    });

    it("texts every owner phone when a customer pays from the link", async () => {
      invoice.Deposit = "200";
      expect((await pay()).statusCode).toBe(200);
      expect(twilioSend).toHaveBeenCalledTimes(2);
      expect(twilioSend.mock.calls.map((c) => c[0].to)).toEqual(["+17185550100", "+19175550101"]);
      const body = twilioSend.mock.calls[0][0].body;
      expect(body).toContain("card payment received! $1565.60 from Pat for invoice #708 (payment, paid in full)");
      expect(body).toContain("Visa ending 4242");
      expect(body).toContain("Remaining balance: $0.00");
      expect(body).not.toMatch(/[^\x20-\x7E]/);
    });

    it("says deposit and what's left when the deposit is paid", async () => {
      invoice.DepositDue = "400";
      await pay({ choice: "deposit" });
      const body = twilioSend.mock.calls[0][0].body;
      expect(body).toContain("(deposit)");
      expect(body).toContain("Remaining balance: $1320.00");
    });

    it("texts once per payment, not again when the bank check records it", async () => {
      stripeMock.paymentIntents.retrieve.mockResolvedValue({
        id: "pi_3ShareAbc123456",
        status: "succeeded",
        amount: 177160,
        metadata: { source: "invoice_link", invoice_no: "708", base_amount_cents: "172000", customer_name: "Pat" },
        latest_charge: { payment_method_details: { card: { brand: "visa", last4: "4242" } } },
      });
      const record = () => post({ action: "share-record", invoiceId: "708", token: shareTokenFor("708"), paymentIntentId: "pi_3ShareAbc123456" });
      await record();
      expect(twilioSend).toHaveBeenCalledTimes(2);
      payments = [{ InvoiceId: "708", PaymentIntentId: "pi_3ShareAbc123456", Amount: "1720.00" }];
      await record();
      expect(twilioSend).toHaveBeenCalledTimes(2);
    });

    it("still finishes the payment if the text fails, and sends nothing with no phone set", async () => {
      twilioSend.mockRejectedValue(new Error("twilio down"));
      expect((await pay()).statusCode).toBe(200);
      vi.stubEnv("OWNER_ALERT_PHONES", "");
      twilioSend.mockClear();
      expect((await pay()).statusCode).toBe(200);
      expect(twilioSend).not.toHaveBeenCalled();
    });
  });

  describe("walk-up QR pay page (Charge Amount)", () => {
    const fields = () => ({ id: "CP-261222-101500", amt: 2000, exp: Date.now() + 10 * 60 * 1000, name: "Maria", note: "tacos" });
    const payWalkup = (f, extra = {}) =>
      post({ action: "share-pay", invoiceId: f.id, token: walkupTokenFor(f), paymentMethodId: "pm_1", walkup: { amt: f.amt, exp: f.exp, name: f.name, note: f.note }, ...extra });

    it("charges the signed amount plus the credit card fee and saves it once", async () => {
      const f = fields();
      const res = await payWalkup(f);
      expect(res.statusCode).toBe(200);
      const params = stripeMock.paymentIntents.create.mock.calls[0][0];
      expect(params.amount).toBe(2060);
      expect(params.metadata).toMatchObject({ source: "walkup_link", invoice_no: f.id, surcharge_cents: "60" });
      expect(posted).toEqual([expect.objectContaining({ InvoiceId: f.id, Amount: "20.00", Fee: "0.60", Total: "20.60", Name: "Maria", Note: "tacos", SoldBy: "Customer (QR)" })]);
    });

    it("debit cards pay no fee", async () => {
      stripeMock.paymentMethods.retrieve.mockResolvedValue({ card: { funding: "debit", brand: "visa", last4: "5556" } });
      await payWalkup(fields());
      expect(stripeMock.paymentIntents.create.mock.calls[0][0].amount).toBe(2000);
    });

    it("refuses a changed amount, a bad token, an expired QR, or a second payment", async () => {
      const f = fields();
      const tampered = await post({ action: "share-pay", invoiceId: f.id, token: walkupTokenFor(f), paymentMethodId: "pm_1", walkup: { ...f, amt: 50 } });
      expect(tampered.statusCode).toBe(404);
      expect((await payWalkup(f, { token: "nope" })).statusCode).toBe(404);
      const old = { ...fields(), exp: Date.now() - 1000 };
      expect((await payWalkup(old)).statusCode).toBe(410);
      payments = [{ InvoiceId: f.id, PaymentIntentId: "pi_3Earlier12345678" }];
      expect((await payWalkup(f)).statusCode).toBe(409);
      expect(stripeMock.paymentIntents.create).not.toHaveBeenCalled();
    });
  });
});
