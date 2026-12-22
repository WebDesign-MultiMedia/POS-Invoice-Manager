import Stripe from "stripe";
import { calcSurcharge } from "../src/lib/surcharge.js";
import { isValidShareToken, requireAccess } from "./_lib/auth.js";
import { can } from "./_lib/permissions.js";
import { sheetdbBase, sheetdbFetch, sheetdbHeaders } from "./_lib/sheetdb.js";
import { orderStamp } from "./_lib/stamp.js";
import { depositOwed, invoiceBalance, toCents } from "../src/lib/totals.js";
import { formatCardLabel } from "../src/lib/format.js";
import { paymentAlertText, textOwner } from "./_lib/ownerAlert.js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Sanity ceiling on one charge ($25,000), well above any real catering
// order. The amount is typed by staff, so this catches a slipped decimal or
// an extra zero before it reaches a customer's card.
export const MAX_CHARGE_CENTS = 2_500_000;

// Card problems (declined, expired, wrong CVC…) come back from Stripe with a
// message written for the cardholder, so staff see it as-is. Anything else
// (bad API key, network trouble, a Stripe bug) gets a generic message; the
// details go to the server log only.
function publicError(err) {
  if (err?.type === "StripeCardError") return { status: 402, error: err.message || "The card was declined." };
  return { status: 500, error: "The payment couldn't be processed. No charge was made. Please try again." };
}

// Vercel serverless function: POST { paymentMethodId, baseAmountCents, invoiceId, email }
// Runs server-side only (STRIPE_SECRET_KEY never reaches the browser) and is
// the sole place the surcharge is actually applied — the client-side number
// shown before this call is a preview, not the charge.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // The customer's invoice link (no login, a signed token instead): pay the
  // invoice's balance by card. See "Pay from the invoice link" below.
  const action = req.body?.action;
  if (action === "share-pay") return sharePay(req, res);
  if (action === "share-record") return shareRecord(req, res);

  // Everything else: logged-in only, with Pay with Card or Event Sales; an
  // open charge endpoint lets fraudsters test stolen cards.
  const session = await requireAccess(req, res, ["pay", "event"]);
  if (!session) return;

  // Pay by QR (Event Sales): the customer pays on their own phone.
  if (action === "qr-create") return qrCreate(req, res, session);
  if (action === "qr-status" || action === "qr-cancel") return qrCheck(req, res, action === "qr-cancel");

  const { paymentMethodId, baseAmountCents, invoiceId, email, description, note } = req.body || {};

  // With only Event Sales, card payments must be for an event sale (EV-…).
  if (!can(session, "pay") && !/^EV-\d{6}-\d{6}$/.test(String(invoiceId || ""))) {
    return res.status(403).json({ error: "You can only take card payments for event sales." });
  }

  if (typeof paymentMethodId !== "string" || !Number.isInteger(baseAmountCents) || baseAmountCents <= 0) {
    return res.status(400).json({ error: "Missing or invalid payment details" });
  }
  if (baseAmountCents > MAX_CHARGE_CENTS) {
    return res.status(400).json({ error: `Amounts over $${(MAX_CHARGE_CENTS / 100).toLocaleString("en-US")} can't be charged here. Check the amount.` });
  }

  try {
    // Authoritative card-funding lookup — a client could claim "debit" to
    // dodge the surcharge, so the funding type is re-read from Stripe here,
    // never trusted from the request body.
    const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);
    const funding = paymentMethod.card?.funding; // "credit" | "debit" | "prepaid" | "unknown"

    const { surchargeCents, totalCents } = calcSurcharge(baseAmountCents, funding);

    // The fee is only known here, after the funding lookup, so its receipt
    // line is added server-side. Card rules require the surcharge to be
    // itemized on the customer's receipt. Order: items, fee, then the note,
    // set apart by a blank line (Stripe's receipt keeps it).
    const feeLine =
      surchargeCents > 0
        ? `Card Processing Fee (${((surchargeCents / baseAmountCents) * 100).toFixed(1)}%) — $${(surchargeCents / 100).toFixed(2)}`
        : "";
    const noteLine = typeof note === "string" && note.trim() ? `Note: ${note.trim()}` : "";
    const receiptDescription = [[description, feeLine].filter(Boolean).join("\n"), noteLine].filter(Boolean).join("\n\n");

    const paymentIntent = await stripe.paymentIntents.create({
      amount: totalCents,
      currency: "usd",
      payment_method: paymentMethodId,
      payment_method_types: ["card"],
      confirm: true,
      receipt_email: email || undefined,
      description: receiptDescription || undefined,
      // Expanded so the receipt link can be handed back for texting.
      expand: ["latest_charge"],
      metadata: {
        card_funding: funding || "unknown",
        invoice_no: invoiceId || "",
        base_amount_cents: String(baseAmountCents),
        surcharge_cents: String(surchargeCents),
        card_processing_fee: `$${(surchargeCents / 100).toFixed(2)}`,
        fee_percentage: surchargeCents > 0 ? `${((surchargeCents / baseAmountCents) * 100).toFixed(1)}%` : "0.0%",
        fee_calculation_method: surchargeCents > 0 ? "dynamic_pass_through_capped_3pct" : "exempt",
      },
    });

    return res.status(200).json({
      id: paymentIntent.id,
      clientSecret: paymentIntent.client_secret,
      status: paymentIntent.status,
      funding: funding || "unknown",
      // Brand + last 4 only — the full card number never reaches this app.
      cardBrand: paymentMethod.card?.brand || "",
      cardLast4: paymentMethod.card?.last4 || "",
      baseAmountCents,
      surchargeCents,
      totalCents,
      // Stripe-hosted, unguessable URL; null if the charge needed 3D Secure
      // (no charge exists yet at this point in that flow).
      receiptUrl: paymentIntent.latest_charge?.receipt_url || null,
    });
  } catch (err) {
    console.error("create-payment-intent error:", err?.type, err?.code, err?.message);
    const { status, error } = publicError(err);
    return res.status(status).json({ error });
  }
}

// ── Pay by QR ────────────────────────────────────────────────────────────
// Event Sales shows a QR code for a Stripe-hosted checkout page; the
// customer scans it with their phone camera and pays there with Apple Pay,
// Google Pay or a card. The register asks for its status every few seconds
// and records the sale once it's paid.
// No card fee here: Stripe's page shows the price before the customer picks
// a card, so a fee that depends on credit vs debit can't be added.
const QR_SOURCE = "event_qr";
const EVENT_SALE_ID = /^EV-\d{6}-\d{6}$/;
const CHECKOUT_ID = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/;
// Just over Stripe's shortest allowed life for a checkout page (30 min).
const QR_LIFETIME_S = 30 * 60 + 30;
const QR_EXPAND = ["payment_intent.latest_charge"];

function siteOrigin(req) {
  const host = String(req.headers?.["x-forwarded-host"] || req.headers?.host || "");
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return null;
  const proto = /^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https";
  return `${proto}://${host}`;
}

// Pay with Card can show a QR too: for an invoice (its number) or a walk-up
// charge (CP-…). Staff with only Event Sales stay limited to event sales.
const QR_PAY_ID = /^(\d{1,12}|CP-\d{6}-\d{6})$/;

async function qrCreate(req, res, session) {
  const { baseAmountCents, invoiceId, email, description, note, cardType } = req.body || {};
  const qrId = String(invoiceId || "");
  if (!EVENT_SALE_ID.test(qrId) && !(can(session, "pay") && QR_PAY_ID.test(qrId))) return res.status(400).json({ error: "Pay by QR is only for event sales and Pay with Card." });
  if (!Number.isInteger(baseAmountCents) || baseAmountCents < 50) {
    return res.status(400).json({ error: "Pay by QR needs an amount of at least $0.50." });
  }
  if (baseAmountCents > MAX_CHARGE_CENTS) {
    return res.status(400).json({ error: `Amounts over $${(MAX_CHARGE_CENTS / 100).toLocaleString("en-US")} can't be charged here. Check the amount.` });
  }
  const noteLine = typeof note === "string" && note.trim() ? `Note: ${note.trim()}` : "";
  const receiptDescription = [typeof description === "string" ? description.trim() : "", noteLine].filter(Boolean).join("\n\n");
  const origin = siteOrigin(req);
  const mail = typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? email.trim() : undefined;
  // Staff asked the customer: "credit" adds the credit card fee to the QR
  // (the same fee Pay with Card's card form adds); "debit" or nothing
  // charges just the amount. If a "credit" QR is paid with a debit or
  // prepaid card after all, qr-status gives the fee back (see qrCheck).
  const credit = cardType === "credit";
  const { surchargeCents } = calcSurcharge(baseAmountCents, credit ? "credit" : "debit");
  const percent = ((surchargeCents / baseAmountCents) * 100).toFixed(1);
  const metadata = {
    source: QR_SOURCE,
    invoice_no: invoiceId,
    card_type: credit ? "credit" : "debit",
    base_amount_cents: String(baseAmountCents),
    surcharge_cents: String(surchargeCents),
    card_processing_fee: `$${(surchargeCents / 100).toFixed(2)}`,
    fee_percentage: surchargeCents > 0 ? `${percent}%` : "0.0%",
    fee_calculation_method: surchargeCents > 0 ? "qr_credit_card_dynamic_pass_through_capped_3pct" : "exempt_qr_checkout",
  };
  const feeLine = surchargeCents > 0 ? `Card Processing Fee (${percent}%) — $${(surchargeCents / 100).toFixed(2)}` : "";
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          quantity: 1,
          price_data: { currency: "usd", unit_amount: baseAmountCents, product_data: { name: `Order ${invoiceId}` } },
        },
        ...(surchargeCents > 0
          ? [{ quantity: 1, price_data: { currency: "usd", unit_amount: surchargeCents, product_data: { name: `Credit card processing fee (${percent}%)` } } }]
          : []),
      ],
      customer_email: mail,
      expires_at: Math.floor(Date.now() / 1000) + QR_LIFETIME_S,
      // A plain thank-you page; the customer isn't logged in to the app.
      success_url: origin ? `${origin}/paid.html` : undefined,
      metadata,
      payment_intent_data: {
        description: [receiptDescription, feeLine].filter(Boolean).join("\n\n").slice(0, 1000) || undefined,
        receipt_email: mail,
        metadata,
      },
    });
    return res.status(200).json({ id: session.id, url: session.url, expiresAt: session.expires_at * 1000 });
  } catch (err) {
    console.error("qr-create error:", err?.type, err?.code, err?.message);
    return res.status(500).json({ error: "The QR code couldn't be made. Try again, or take the card another way." });
  }
}

// qr-status → { status: "open" | "paid" | "expired", …card details when paid }.
// qr-cancel closes the page so it can't be paid any more; if the customer
// had already paid, it answers "paid" like qr-status, so the sale is kept.
async function qrCheck(req, res, cancel) {
  const id = String(req.body?.id || "");
  if (!CHECKOUT_ID.test(id)) return res.status(400).json({ error: "Unknown QR payment." });
  try {
    let session = await stripe.checkout.sessions.retrieve(id, { expand: QR_EXPAND });
    if (session.metadata?.source !== QR_SOURCE) return res.status(404).json({ error: "Unknown QR payment." });
    if (cancel && session.status === "open") {
      try {
        await stripe.checkout.sessions.expire(id);
        return res.status(200).json({ status: "expired" });
      } catch (err) {
        // Paid in that same moment: read it again and report that instead.
        console.warn("qr-cancel expire failed:", err?.code, err?.message);
        session = await stripe.checkout.sessions.retrieve(id, { expand: QR_EXPAND });
      }
    }
    if (session.payment_status !== "paid") return res.status(200).json({ status: session.status === "open" ? "open" : "expired" });
    const intent = session.payment_intent;
    const charge = intent?.latest_charge;
    const card = charge?.payment_method_details?.card || {};
    let surchargeCents = Number(session.metadata?.surcharge_cents) || 0;
    let totalCents = session.amount_total || 0;
    let feeRefunded = false;
    // The credit card fee is only for credit cards: a "credit" QR paid with
    // a debit or prepaid card gets the fee back, right away.
    if (surchargeCents > 0 && intent?.id && card.funding && card.funding !== "credit") {
      try {
        if ((charge?.amount_refunded || 0) < surchargeCents) {
          await stripe.refunds.create(
            { payment_intent: intent.id, amount: surchargeCents, metadata: { reason: "card_fee_not_for_debit" } },
            { idempotencyKey: `qr-fee-refund-${intent.id}` },
          );
        }
        totalCents -= surchargeCents;
        surchargeCents = 0;
        feeRefunded = true;
      } catch (err) {
        console.error("qr-status: couldn't give back the debit card fee:", intent.id, err?.code, err?.message);
      }
    }
    return res.status(200).json({
      status: "paid",
      id: intent?.id || "",
      invoiceId: session.metadata?.invoice_no || "",
      funding: card.funding || "unknown",
      cardBrand: card.brand || "",
      cardLast4: card.last4 || "",
      // "apple_pay", "google_pay", "link"…, or "" for a typed card.
      wallet: card.wallet?.type || "",
      baseAmountCents: Number(session.metadata?.base_amount_cents) || session.amount_total || 0,
      surchargeCents,
      totalCents,
      feeRefunded,
      receiptUrl: charge?.receipt_url || null,
    });
  } catch (err) {
    console.error("qr-status error:", err?.type, err?.code, err?.message);
    if (err?.code === "resource_missing") return res.status(404).json({ error: "Unknown QR payment." });
    return res.status(500).json({ error: "Couldn't check the QR payment." });
  }
}

// ── Pay from the invoice link ────────────────────────────────────────────
// The customer's read-only invoice link (/invoice?share=1&id=…&token=…)
// has a "Pay by card" form. No login there, so this is guarded instead by:
//   - the link's server-signed token for that one invoice (the same one
//     that lets them see it);
//   - the amount: the invoice's balance (cost − deposit − card payments),
//     or, when the customer picks "deposit", the deposit still owed (the
//     order's DepositDue less what's been paid), both worked out here from
//     the sheet. The browser only says which of the two; it can't change
//     either amount, and a paid invoice can't be charged again;
//   - a small limit on tries per invoice and per connection, against
//     someone testing stolen cards on a link.
// The credit card fee is applied exactly like Pay with Card (the funding
// type is read from Stripe), and the payment is saved to the CardPayments
// tab here, so it comes off the balance like any other card payment.
const SHARE_SOURCE = "invoice_link";
const ORDER_ID = /^\d{1,12}$/;
const PI_ID = /^pi_[A-Za-z0-9]{10,200}$/;
const SHARE_TRIES = 8;
const SHARE_WINDOW_MS = 15 * 60 * 1000;
const shareTries = new Map();
// For tests: start each one with no tries counted.
export const resetShareTries = () => shareTries.clear();

function tooManyTries(key) {
  const now = Date.now();
  const recent = (shareTries.get(key) || []).filter((t) => now - t < SHARE_WINDOW_MS);
  recent.push(now);
  shareTries.set(key, recent);
  if (shareTries.size > 5000) shareTries.clear();
  return recent.length > SHARE_TRIES;
}

function clientIp(req) {
  return String(req.headers?.["x-forwarded-for"] || "").split(",")[0].trim() || req.socket?.remoteAddress || "unknown";
}

async function sheetJson(url, init) {
  const response = await sheetdbFetch(url, { headers: sheetdbHeaders(), ...init });
  if (!response.ok) throw new Error(`SheetDB ${response.status}`);
  return response.json();
}

// The invoice (not deleted) and its card payments, or null.
async function loadSharedInvoice(id) {
  const base = sheetdbBase();
  if (!base) throw new Error("SHEETDB_ID is not set");
  const rows = await sheetJson(`${base}/search?Id=${encodeURIComponent(id)}`);
  const invoice = Array.isArray(rows) ? rows.find((r) => String(r.Id) === id) : null;
  if (!invoice || String(invoice.Deleted ?? "").trim()) return null;
  const payments = await sheetJson(`${base}/search?InvoiceId=${encodeURIComponent(id)}&sheet=CardPayments`);
  return { invoice, cardPayments: (Array.isArray(payments) ? payments : []).filter((p) => String(p.InvoiceId) === id) };
}

function checkShareRequest(req, res) {
  const { invoiceId, token } = req.body || {};
  const id = String(invoiceId || "");
  if (!ORDER_ID.test(id) || !isValidShareToken(id, String(token || ""))) {
    res.status(404).json({ error: "This invoice link isn't valid." });
    return null;
  }
  if (tooManyTries(`ip:${clientIp(req)}`) || tooManyTries(`invoice:${id}`)) {
    res.status(429).json({ error: "Too many tries. Please wait a few minutes and try again." });
    return null;
  }
  return id;
}

// Texts the owner that a customer paid from their link (see ownerAlert.js).
// `saved` false adds a note that it still needs adding to the sheet.
async function alertOwner(intent, invoice, cardPayments, saved) {
  const md = intent.metadata || {};
  const card = intent.latest_charge?.payment_method_details?.card || {};
  const before = invoice ? toCents(invoiceBalance(invoice, cardPayments).balanceDue) : 0;
  await textOwner(
    paymentAlertText({
      invoiceId: md.invoice_no || "",
      name: md.customer_name || invoice?.Name || "",
      totalCents: intent.amount || 0,
      kind: md.payment_kind,
      brand: card.brand,
      last4: card.last4,
      remainingCents: Math.max(before - (Number(md.base_amount_cents) || 0), 0),
      saved,
    }),
  );
}

// Saves a paid invoice-link payment to the CardPayments tab, once.
// True when it was saved now, false when it was already there.
async function recordSharePayment(intent, existing) {
  if (existing.some((p) => String(p.PaymentIntentId) === intent.id)) return false;
  const md = intent.metadata || {};
  const charge = intent.latest_charge && typeof intent.latest_charge === "object" ? intent.latest_charge : null;
  const card = charge?.payment_method_details?.card || {};
  const { Date: day, Time: time } = orderStamp();
  const row = {
    Date: day,
    Time: time,
    Amount: (Number(md.base_amount_cents) / 100).toFixed(2),
    Fee: (Number(md.surcharge_cents) / 100).toFixed(2),
    Total: (intent.amount / 100).toFixed(2),
    Funding: md.card_funding || card.funding || "unknown",
    Card: formatCardLabel(card.brand, card.last4),
    PaymentIntentId: intent.id,
    Name: md.customer_name || "",
    Email: intent.receipt_email || "",
    Phone: "",
    InvoiceId: md.invoice_no || "",
    Items: "",
    Note: md.payment_kind === "deposit" ? "Deposit paid from the invoice link" : "Paid from the invoice link",
    SoldBy: "Customer (invoice link)",
  };
  const response = await sheetdbFetch(`${sheetdbBase()}?sheet=CardPayments`, {
    method: "POST",
    headers: sheetdbHeaders(),
    body: JSON.stringify(row),
  });
  if (!response.ok) throw new Error(`SheetDB ${response.status}`);
  return true;
}

async function sharePay(req, res) {
  const id = checkShareRequest(req, res);
  if (!id) return;
  const { paymentMethodId, email, choice } = req.body || {};
  const payingDeposit = choice === "deposit";
  if (typeof paymentMethodId !== "string" || !paymentMethodId) return res.status(400).json({ error: "Missing card details." });
  try {
    const shared = await loadSharedInvoice(id);
    if (!shared) return res.status(404).json({ error: "This invoice link isn't valid." });
    const balanceCents = toCents(invoiceBalance(shared.invoice, shared.cardPayments).balanceDue);
    if (balanceCents < 50) return res.status(409).json({ error: "This invoice has nothing left to pay." });
    const baseAmountCents = payingDeposit ? toCents(depositOwed(shared.invoice, shared.cardPayments)) : balanceCents;
    if (baseAmountCents < 50) return res.status(409).json({ error: "There's no deposit left to pay. You can pay the full balance." });
    if (baseAmountCents > MAX_CHARGE_CENTS) return res.status(400).json({ error: "This invoice can't be paid online. Please contact us." });

    const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);
    const funding = paymentMethod.card?.funding;
    const { surchargeCents, totalCents } = calcSurcharge(baseAmountCents, funding);
    const percent = ((surchargeCents / baseAmountCents) * 100).toFixed(1);
    const feeLine = surchargeCents > 0 ? `Card Processing Fee (${percent}%) — $${(surchargeCents / 100).toFixed(2)}` : "";
    const mail = typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? email.trim() : undefined;

    const intent = await stripe.paymentIntents.create({
      amount: totalCents,
      currency: "usd",
      payment_method: paymentMethodId,
      payment_method_types: ["card"],
      confirm: true,
      receipt_email: mail,
      description: [`Invoice #${id}${payingDeposit ? " — deposit" : ""}`, feeLine].filter(Boolean).join("\n"),
      expand: ["latest_charge"],
      metadata: {
        source: SHARE_SOURCE,
        payment_kind: payingDeposit ? "deposit" : "full",
        card_funding: funding || "unknown",
        invoice_no: id,
        customer_name: String(shared.invoice.Name || "").slice(0, 200),
        base_amount_cents: String(baseAmountCents),
        surcharge_cents: String(surchargeCents),
        card_processing_fee: `$${(surchargeCents / 100).toFixed(2)}`,
        fee_percentage: surchargeCents > 0 ? `${percent}%` : "0.0%",
        fee_calculation_method: surchargeCents > 0 ? "dynamic_pass_through_capped_3pct" : "exempt",
      },
    });

    let recorded = false;
    if (intent.status === "succeeded") {
      let isNew = true;
      try {
        isNew = await recordSharePayment(intent, shared.cardPayments);
        recorded = true;
      } catch (err) {
        console.error("share-pay: paid, but not saved to the sheet:", intent.id, err?.message);
      }
      if (isNew) await alertOwner(intent, shared.invoice, shared.cardPayments, recorded);
    }
    return res.status(200).json({
      id: intent.id,
      clientSecret: intent.client_secret,
      status: intent.status,
      funding: funding || "unknown",
      cardBrand: paymentMethod.card?.brand || "",
      cardLast4: paymentMethod.card?.last4 || "",
      baseAmountCents,
      surchargeCents,
      totalCents,
      kind: payingDeposit ? "deposit" : "full",
      remainingCents: balanceCents - baseAmountCents,
      receiptUrl: intent.latest_charge?.receipt_url || null,
      recorded,
    });
  } catch (err) {
    console.error("share-pay error:", err?.type, err?.code, err?.message);
    const { status, error } = publicError(err);
    return res.status(status).json({ error });
  }
}

// After the bank's extra check (3D Secure) finishes in the customer's
// browser: confirm with Stripe that this invoice's payment really went
// through, then save it (once).
async function shareRecord(req, res) {
  const id = checkShareRequest(req, res);
  if (!id) return;
  const intentId = String(req.body?.paymentIntentId || "");
  if (!PI_ID.test(intentId)) return res.status(400).json({ error: "Unknown payment." });
  try {
    const intent = await stripe.paymentIntents.retrieve(intentId, { expand: ["latest_charge"] });
    if (intent.metadata?.source !== SHARE_SOURCE || intent.metadata?.invoice_no !== id) return res.status(404).json({ error: "Unknown payment." });
    if (intent.status !== "succeeded") return res.status(409).json({ error: "The payment wasn't completed." });
    const shared = await loadSharedInvoice(id);
    let isNew;
    try {
      isNew = await recordSharePayment(intent, shared?.cardPayments || []);
    } catch (err) {
      await alertOwner(intent, shared?.invoice, shared?.cardPayments || [], false);
      throw err;
    }
    if (isNew) await alertOwner(intent, shared?.invoice, shared?.cardPayments || [], true);
    return res.status(200).json({ recorded: true, receiptUrl: intent.latest_charge?.receipt_url || null });
  } catch (err) {
    console.error("share-record error:", err?.type, err?.code, err?.message);
    return res.status(500).json({ error: "Your payment went through, but we couldn't note it on the invoice. Please let us know." });
  }
}
