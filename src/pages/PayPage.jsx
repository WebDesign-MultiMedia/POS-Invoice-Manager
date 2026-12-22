import { useEffect, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Elements } from "@stripe/react-stripe-js";
import Swal from "sweetalert2";
import Layout, { PageHeader } from "../components/Layout.jsx";
import { SiteNav } from "../components/NavFab.jsx";
import CardPaymentForm from "../components/CardPaymentForm.jsx";
import DemoCardForm from "../components/DemoCardForm.jsx";
import { fetchAllCardPayments, fetchAllOrders, getInvoiceById, getCardPaymentsForInvoice, getShareToken, recordCardPayment } from "../api/sheetdb.js";
import RecentCardPayments from "../components/RecentCardPayments.jsx";
import { useAuth } from "../lib/auth.jsx";
import { cardPaymentsNewestFirst } from "../lib/recentOrder.js";
import { toNumber, formatMoney, formatCardLabel, getCurrentDateTime } from "../lib/format.js";
import { getStripe } from "../lib/stripeClient.js";
import { getTheme } from "../lib/theme.js";
import { getBrand } from "../lib/brand.js";
import { copyText } from "../lib/clipboard.js";
import { friendlyMessage } from "../lib/errors.js";
import { depositOwed, invoiceBalance, toCents } from "../lib/totals.js";
import CardPrices from "../components/CardPrices.jsx";
import QrPayPanel from "../components/QrPayPanel.jsx";
import { calcSurcharge } from "../lib/surcharge.js";
import PayLinkQr, { payLinkUrl } from "../components/PayLinkQr.jsx";
import { cancelQrPayment } from "../api/qrPay.js";
import { STRIPE_APP_STORE_URL, STRIPE_SHORTCUT_NAME, isAppleMobile, stripeAppUrl, tapPaymentResult } from "../lib/tapToPay.js";

// Two entry points into the same card-payment flow:
//  - "amount": staff types a dollar figure on the spot (pop-up/street
//    vending — there's no invoice for a walk-up sale).
//  - "invoice": pulls up an existing order's balance due, for customers who
//    already have a receipt number.
// Landing here via a share/invoice link (?id=...) jumps straight to the
// invoice tab pre-loaded; otherwise "amount" is the default since that's
// the more common vending-table case.
// Walk-up charges have no order row, so they get their own order number.
// The "CP-" prefix keeps them out of the plain-numeric order Id sequence
// that the Pay Invoice lookup searches. Format: CP-YYMMDD-HHMMSS.
function newCardPaymentId() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `CP-${p(d.getFullYear() % 100)}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// Normalizes US numbers to 347-555-0100 so the sheet stays consistent no
// matter how it was typed; anything else (e.g. international) is kept as-is.
function formatPhone(raw) {
  const digits = raw.replace(/\D/g, "");
  const local = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (local.length === 10) return `${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}`;
  return raw.trim();
}

export default function PayPage() {
  const { name: sellerName, can = () => true } = useAuth() || {};
  const [searchParams] = useSearchParams();
  const preselectedId = searchParams.get("id");

  const [mode, setMode] = useState(preselectedId ? "invoice" : "amount");

  const [invoice, setInvoice] = useState(null);
  // Earlier card payments on this invoice; their base Amount comes off the balance.
  const [invoicePayments, setInvoicePayments] = useState([]);
  const [lookupValue, setLookupValue] = useState(preselectedId || "");
  const [loadingInvoice, setLoadingInvoice] = useState(false);

  const [amountInput, setAmountInput] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [note, setNote] = useState("");
  // { [menuItemId]: qty } — tapped items from the quick-pick menu.
  const [cardPaymentId, setCardPaymentId] = useState(newCardPaymentId);

  const [email, setEmail] = useState("");
  // Prefills the sms: link and is logged to the CardPayments sheet; never
  // sent to the payment server or Stripe.
  const [phone, setPhone] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [theme, setTheme] = useState(getTheme());
  // How the customer pays: "card" (typed here), "qr" (scans a QR and pays
  // on their phone) or "tap" (Tap to Pay in the Stripe app on this phone).
  const [payWith, setPayWith] = useState("card");
  // Charge Amount's QR: ask the customer first. "credit" puts the credit
  // card fee in the QR, "debit" doesn't; null shows the two choices.
  const [qrCardType, setQrCardType] = useState(null);
  const settledQr = useRef(new Set());

  const loadInvoice = async (id) => {
    const value = id.trim();
    if (!value) return;
    setLoadingInvoice(true);
    try {
      const row = await getInvoiceById(value);
      if (!row) {
        Swal.fire({ title: "Invoice not found", text: `No invoice matches #${value}`, icon: "warning", theme: "dark", timer: 2000, showConfirmButton: false });
        return;
      }
      // Fetched before the invoice is shown so the charge can never be the
      // full balance while earlier card payments are still loading. If this
      // fails, the catch below blocks the charge rather than risk a double one.
      const payments = await getCardPaymentsForInvoice(row.Id);
      setInvoicePayments(payments);
      setInvoice(row);
      setReceipt(null);
    } catch (err) {
      console.error("loadInvoice failed:", err);
      Swal.fire({ title: "Couldn't load invoice", text: friendlyMessage(err, "The invoice couldn't be loaded."), icon: "error", theme: "dark" });
    } finally {
      setLoadingInvoice(false);
    }
  };

  useEffect(() => {
    if (preselectedId) loadInvoice(preselectedId);
  }, [preselectedId]);

  // ThemeToggle flips the `dark` class straight on <html> (see lib/theme.js),
  // not through React state, so this page has to watch for it directly to
  // keep the Stripe Element's hardcoded colors in sync if it's toggled here.
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(getTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const switchMode = (next) => {
    setMode(next);
    setReceipt(null);
    setPayWith("card");
    setQrCardType(null);
  };

  // Card payments taken, newest first. Hidden so the page is just the
  // payment; "Recent card payments" at the bottom opens them (and only
  // then reads them from the sheet).
  const [showRecent, setShowRecent] = useState(false);
  const [recentPayments, setRecentPayments] = useState({ payments: [], loading: true, error: false });
  useEffect(() => {
    if (!showRecent) return;
    let live = true;
    // Card payment rows don't store the order type (Delivery, Pick-up,
    // Catering), so it comes from each payment's order. If the orders
    // can't load, the list still shows, just without the type.
    Promise.all([fetchAllCardPayments(), fetchAllOrders().catch(() => [])])
      .then(([rows, orders]) => {
        const types = new Map(orders.map((o) => [String(o.Id ?? ""), o.PickupDelivery || ""]));
        const payments = cardPaymentsNewestFirst(rows).map((p) => ({ ...p, OrderType: types.get(String(p.InvoiceId ?? "")) || "" }));
        if (live) setRecentPayments({ payments, loading: false, error: false });
      })
      .catch((err) => {
        console.error("Couldn't load recent card payments:", err);
        if (live) setRecentPayments({ payments: [], loading: false, error: true });
      });
    return () => {
      live = false;
    };
  }, [showRecent]);

  const invoiceTotals = invoice ? invoiceBalance(invoice, invoicePayments) : null;
  const invoiceTotalDue = invoiceTotals ? invoiceTotals.balanceDue : 0;

  const brand = getBrand();

  // Item-by-item sales are rung up on Event Sales; here a walk-up charge is
  // just an amount (with an optional name and note). Stripe's receipt gets
  // the Order ID set apart on top; the trailing "\n" leaves a blank line
  // before the fee line the server appends.
  const receiptDescription = `Order ID: ${cardPaymentId}\n`;

  const customAmount = toNumber(amountInput) || 0;
  const totalDue = mode === "invoice" ? invoiceTotalDue : customAmount;
  // The exact cents sent to the server; the Pay button shows this same number.
  const baseAmountCents = toCents(totalDue);
  const readyToCharge = mode === "invoice" ? !!invoice && invoiceTotalDue > 0 : customAmount > 0;
  const payLabel = mode === "invoice" ? invoice?.Name || "" : customerName;
  const payInvoiceId = mode === "invoice" ? invoice?.Id : cardPaymentId;

  // Logs every completed charge to the "CardPayments" sheet tab before
  // showing the receipt. Sheet logging is best-effort: a failure here must
  // never block the customer from seeing their (already successful) receipt.
  // "Send pay link": a link the customer opens on their own phone to pay
  // this order by card (CustomerPayPage, /pay?share=1&id=…&token=…). On
  // phones it opens the share sheet (Messages, WhatsApp…); otherwise it's
  // copied. The server charges the order's real balance from the sheet,
  // with the credit card fee, and saves the payment to Card Payments.
  const [sendingLink, setSendingLink] = useState(false);
  const sendPayLink = async () => {
    if (!invoice?.Id || sendingLink) return;
    setSendingLink(true);
    try {
      const token = await getShareToken(invoice.Id);
      const url = payLinkUrl(invoice.Id, token);
      const message = `${brand.name}: puede pagar su pedido #${invoice.Id} con tarjeta aquí / you can pay your order #${invoice.Id} by card here: ${url}`;
      const demoNote = brand.demo ? " (Demo: this link only opens in this browser.)" : "";
      if (navigator.share && /iphone|ipad|android/i.test(navigator.userAgent)) {
        try {
          await navigator.share({ text: message });
          return;
        } catch (err) {
          if (err?.name === "AbortError") return;
        }
      }
      if (await copyText(message)) {
        Swal.fire({ title: "Pay link copied!", text: `Paste it in a text or email to the customer.${demoNote}\n\n${url}`, icon: "success", theme: "dark" });
      } else {
        Swal.fire({ title: "Send this link to the customer", text: url + demoNote, icon: "info", theme: "dark" });
      }
    } catch (err) {
      Swal.fire({ title: "Couldn't make the pay link", text: friendlyMessage(err, "Check your connection and try again."), icon: "error", theme: "dark" });
    } finally {
      setSendingLink(false);
    }
  };

  const handlePaid = async (result) => {
    const { date, time } = getCurrentDateTime();
    let row;
    try {
      row = {
        Date: date,
        Time: time,
        Amount: (result.baseAmountCents / 100).toFixed(2),
        Fee: (result.surchargeCents / 100).toFixed(2),
        Total: (result.totalCents / 100).toFixed(2),
        Funding: result.funding,
        Card: result.cardLabel || formatCardLabel(result.cardBrand, result.cardLast4),
        PaymentIntentId: result.id || "",
        Name: mode === "invoice" ? invoice?.Name || "" : customerName,
        Email: email,
        Phone: formatPhone(phone),
        InvoiceId: payInvoiceId || "",
        Items: "",
        Note: mode === "amount" ? note.trim() : "",
        // Shown right away; the server stamps the real SoldBy itself.
        SoldBy: sellerName || "",
      };
      await recordCardPayment(row);
      setRecentPayments((r) => ({ ...r, payments: [{ ...row, OrderType: mode === "invoice" ? invoice?.PickupDelivery || "" : "" }, ...r.payments] }));
    } catch (err) {
      // The charge already went through, so the receipt still shows; staff
      // just need to know the sheet is missing this row.
      console.error("recordCardPayment failed:", err);
      Swal.fire({
        title: "Paid, but not added to the sheet",
        text: `The card payment went through. Write down Order ID ${payInvoiceId || ""} and add it to the sheet later.`,
        icon: "warning",
        theme: "dark",
      });
    }
    setReceipt(result);
  };

  // QR paid (or paid just as it was closed): saved once.
  const handleQrPaid = (result, id) => {
    if (settledQr.current.has(id)) return;
    settledQr.current.add(id);
    handlePaid(result);
  };
  // Pay Invoice's QR is the invoice's pay link; the server saved the
  // payment, so this only shows it (no second sheet row).
  const handlePayLinkPaid = (row) => {
    setInvoicePayments((list) => [...list, row]);
    setRecentPayments((r) => ({ ...r, payments: [{ ...row, OrderType: invoice?.PickupDelivery || "" }, ...r.payments] }));
    setReceipt({
      id: row.PaymentIntentId,
      funding: row.Funding,
      cardLabel: row.Card,
      baseAmountCents: toCents(toNumber(row.Amount) || 0),
      surchargeCents: toCents(toNumber(row.Fee) || 0),
      totalCents: toCents(toNumber(row.Total) || 0),
      receiptUrl: null,
    });
  };

  const closeQr = async (id) => {
    try {
      const r = await cancelQrPayment(id);
      if (r.status === "paid") handleQrPaid(r, id);
    } catch (err) {
      console.warn("Couldn't close the QR payment:", err);
    }
  };

  // Tap to Pay: copies the amount, then opens the Stripe app, where the
  // customer taps their card or phone on this iPhone. Stripe can't tell
  // the app when it's done, so staff press "Customer paid" after.
  const openStripeApp = async () => {
    await copyText((baseAmountCents / 100).toFixed(2));
    window.location.href = stripeAppUrl();
  };
  const recordTapPayment = async () => {
    const ok = await Swal.fire({
      title: `Paid ${formatMoney(baseAmountCents / 100)}?`,
      text: "Only press Yes once the Stripe app showed the payment went through.",
      icon: "question",
      theme: "dark",
      showCancelButton: true,
      confirmButtonText: "Yes, it's paid",
      cancelButtonText: "Not yet",
    });
    if (ok.isConfirmed) handlePaid(tapPaymentResult(baseAmountCents));
  };

  // Copies the Stripe receipt link (fallback for desktops where sms: does
  // nothing) and opens Messages prefilled; staff still has to press Send.
  // "?&body=" is the form both iOS and Android accept.
  const textReceipt = async () => {
    const orderId = payInvoiceId ? ` (Order ID: ${payInvoiceId})` : "";
    const message = `Thank you from ${brand.name}! Here is your receipt${orderId}: ${receipt.receiptUrl}`;
    // Clipboard can be blocked or stall; the prefilled message still has the link.
    const copied = await copyText(message);
    // Laptops may have no texting app for sms: (e.g. Windows), so they get
    // told the message is on the clipboard. Phones jump straight to Messages.
    if (copied && !window.matchMedia("(pointer: coarse)").matches) {
      Swal.fire({
        title: "Receipt message copied",
        text: "If Messages doesn't open, paste it into your texting app.",
        icon: "success",
        theme: "dark",
        timer: 2500,
        showConfirmButton: false,
      });
    }
    const number = phone.replace(/[^\d+]/g, "");
    window.location.href = `sms:${number}?&body=${encodeURIComponent(message)}`;
  };

  return (
    <Layout blobs={["bg-brand-teal w-72 h-72 -top-10 -right-10 animate-float-slow", "bg-brand-gold w-80 h-80 top-1/2 -left-16 animate-float"]}>
      <SiteNav className="mb-6" />

      <PageHeader title="Pay with Card" subtitle={brand.name} />

      <div className="w-full max-w-md sm:max-w-xl glass-card p-6 sm:p-8 stagger-in">
        {/* The restaurant's flag stripe; the sample café doesn't have one. */}
        {!brand.demo && (
          <div className="h-1.5 w-full rounded-full overflow-hidden flex mb-6">
            <span className="flex-1 bg-[#006837]"></span>
            <span className="flex-1 bg-white"></span>
            <span className="flex-1 bg-[#CE1126]"></span>
          </div>
        )}

        {!receipt && (
          <div className="flex glass-panel p-1 mb-6 text-sm font-semibold">
            <button
              type="button"
              aria-pressed={mode === "amount"}
              className={`flex-1 py-2 rounded-xl transition-colors ${mode === "amount" ? "bg-brand-gold text-white" : "text-brand-navydeep/80"}`}
              onClick={() => switchMode("amount")}
            >
              Charge Amount
            </button>
            <button
              type="button"
              aria-pressed={mode === "invoice"}
              className={`flex-1 py-2 rounded-xl transition-colors ${mode === "invoice" ? "bg-brand-gold text-white" : "text-brand-navydeep/80"}`}
              onClick={() => switchMode("invoice")}
            >
              Pay Invoice
            </button>
          </div>
        )}

        {!receipt && mode === "amount" && (
          <div className="flex flex-col gap-4">
            <div className="field-group">
              <label htmlFor="pay-amount" className="field-label">
                <i className="fa-solid fa-dollar-sign" aria-hidden="true"></i> Amount to charge
              </label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                className="input-3d text-lg"
                id="pay-amount"
                placeholder="0.00"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
              />
            </div>
            {can("event") && (
              <p className="text-xs text-center text-brand-navydeep/75">
                Selling menu items one by one? Use{" "}
                <Link to="/event" className="underline font-semibold">
                  Event Sales
                </Link>
                .
              </p>
            )}
            <div className="field-group">
              <label htmlFor="pay-name" className="field-label">
                <i className="fa-solid fa-user" aria-hidden="true"></i> Customer name (optional)
              </label>
              <input
                type="text"
                className="input-3d"
                id="pay-name"
                placeholder="e.g. Maria"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor="pay-note" className="field-label">
                <i className="fa-solid fa-note-sticky" aria-hidden="true"></i> Note (optional)
              </label>
              <input
                type="text"
                className="input-3d"
                id="pay-note"
                placeholder="e.g. street vending"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>
        )}

        {!receipt && mode === "invoice" && !invoice && (
          <div className="flex flex-col gap-4">
            <div className="field-group">
              <label htmlFor="pay-invoice" className="field-label">
                <i className="fa-solid fa-hashtag" aria-hidden="true"></i> Invoice / Receipt #
              </label>
              <input
                type="text"
                className="input-3d"
                id="pay-invoice"
                placeholder="e.g. 1042"
                value={lookupValue}
                onChange={(e) => setLookupValue(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !loadingInvoice && loadInvoice(lookupValue)}
              />
            </div>
            <button type="button" className="btn-3d justify-center disabled:opacity-60" onClick={() => loadInvoice(lookupValue)} disabled={loadingInvoice} aria-busy={loadingInvoice}>
              {loadingInvoice ? "Looking up…" : "Find invoice"}
            </button>
          </div>
        )}

        {!receipt && mode === "invoice" && invoice && (
          <div className="flex flex-col gap-2">
            <p className="text-xs uppercase tracking-widest text-brand-teal font-semibold mb-1">Paying for</p>
            <p className="font-form text-lg">{invoice.Name}</p>
            <p className="text-sm text-brand-navydeep/80 mb-2">Receipt #{invoice.Id}</p>
            {invoiceTotalDue <= 0 && (
              <p className="glass-panel p-3 text-sm font-semibold text-emerald-600">
                <i className="fa-solid fa-circle-check"></i> This invoice is already paid in full.
              </p>
            )}
            <button className="text-xs text-brand-navydeep/75 underline self-start" onClick={() => setInvoice(null)}>
              Not the right invoice? Look up another
            </button>
          </div>
        )}

        {!receipt && readyToCharge && (
          <div className="flex flex-col gap-6 mt-6">
            <div className="glass-panel p-4 text-sm">
              {/* For an invoice, show how the amount due was worked out, so it
                  matches the Cost in the sheet at a glance. */}
              {mode === "invoice" && invoiceTotals && (invoiceTotals.hasDeposit || invoiceTotals.cardPaid > 0) && (
                <div className="mb-1 border-b border-brand-navydeep/15 pb-1 tabular-nums">
                  <div className="flex justify-between py-1">
                    <span className="text-brand-navydeep/80">Order total</span>
                    <span>{formatMoney(invoiceTotals.cost)}</span>
                  </div>
                  {invoiceTotals.hasDeposit && (
                    <div className="flex justify-between py-1">
                      <span className="text-brand-navydeep/80">Deposit</span>
                      <span>−{formatMoney(invoiceTotals.deposit)}</span>
                    </div>
                  )}
                  {invoiceTotals.cardPaid > 0 && (
                    <div className="flex justify-between py-1">
                      <span className="text-brand-navydeep/80">Paid by card</span>
                      <span>−{formatMoney(invoiceTotals.cardPaid)}</span>
                    </div>
                  )}
                  {toNumber(invoice?.DepositDue) > 0 && (
                    <div className="flex justify-between py-1 text-brand-navydeep/80">
                      <span>
                        Deposit due {formatMoney(invoice.DepositDue)}
                        {depositOwed(invoice, invoicePayments) > 0 ? ` · still owed ${formatMoney(depositOwed(invoice, invoicePayments))}` : " · covered"}
                      </span>
                    </div>
                  )}
                </div>
              )}
              <div className="flex justify-between py-1">
                <span className="text-brand-navydeep/80">Amount due</span>
                <span className="font-semibold">{formatMoney(totalDue)}</span>
              </div>
              <CardPrices baseAmountCents={baseAmountCents} className="mt-2" />
              {mode === "invoice" && invoice && baseAmountCents >= 50 && (
                <button type="button" className="btn-3d justify-center w-full mt-3 disabled:opacity-60" onClick={sendPayLink} disabled={sendingLink}>
                  <i className="fa-solid fa-paper-plane" aria-hidden="true"></i> {sendingLink ? "Making the link…" : "Send pay link to the customer"}
                </button>
              )}
            </div>

            {/* How the customer pays. */}
            <div className="flex glass-panel p-1 text-sm font-semibold" role="group" aria-label="How the customer pays">
              {[
                ["card", "fa-credit-card", "Card"],
                ["qr", "fa-qrcode", "QR pay"],
                ["tap", "fa-mobile-screen-button", "Tap to Pay"],
              ].map(([key, icon, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={payWith === key}
                  className={`flex-1 py-2 px-1 rounded-xl transition-colors whitespace-nowrap ${payWith === key ? "bg-brand-gold text-white" : "text-brand-navydeep/80"}`}
                  onClick={() => setPayWith(key)}
                >
                  <i className={`fa-solid ${icon} mr-1`} aria-hidden="true"></i>
                  {label}
                </button>
              ))}
            </div>

            {payWith === "qr" && mode === "invoice" && invoice?.Id && baseAmountCents >= 50 && (
              <PayLinkQr key={invoice.Id} invoiceId={invoice.Id} amountCents={baseAmountCents} knownPayments={invoicePayments} onPaid={handlePayLinkPaid} onCancel={() => setPayWith("card")} />
            )}

            {/* Charge Amount: ask debit or credit first; credit puts the
                card fee in the QR. */}
            {payWith === "qr" && mode === "amount" && baseAmountCents >= 50 && !qrCardType && (
              <div className="flex flex-col gap-3">
                <p className="text-sm font-semibold text-center">Ask the customer: debit or credit card?</p>
                <button type="button" className="btn-3d justify-between !px-4" onClick={() => setQrCardType("debit")}>
                  <span>
                    <i className="fa-solid fa-building-columns mr-1.5" aria-hidden="true"></i> Debit card <span className="font-normal opacity-80">· no fee</span>
                  </span>
                  <span className="tabular-nums">{formatMoney(baseAmountCents / 100)}</span>
                </button>
                <button type="button" className="btn-3d justify-between !px-4" onClick={() => setQrCardType("credit")}>
                  <span>
                    <i className="fa-solid fa-credit-card mr-1.5" aria-hidden="true"></i> Credit card <span className="font-normal opacity-80">· + {formatMoney(calcSurcharge(baseAmountCents, "credit").surchargeCents / 100)} fee</span>
                  </span>
                  <span className="tabular-nums">{formatMoney(calcSurcharge(baseAmountCents, "credit").totalCents / 100)}</span>
                </button>
              </div>
            )}

            {payWith === "qr" && mode === "amount" &&
              (baseAmountCents < 50 ? (
                <p className="glass-panel p-3 text-sm text-center">QR pay needs at least $0.50.</p>
              ) : !qrCardType ? null : (
                <QrPayPanel
                  key={`${payInvoiceId}-${baseAmountCents}-${qrCardType}`}
                  cardType={qrCardType}
                  baseAmountCents={baseAmountCents}
                  invoiceId={payInvoiceId}
                  description={mode === "amount" ? receiptDescription : `Invoice #${payInvoiceId}`}
                  note={mode === "amount" ? note.trim() || undefined : undefined}
                  onStart={() => {}}
                  onPaid={handleQrPaid}
                  onCancel={() => setQrCardType(null)}
                  onLeave={closeQr}
                />
              ))}

            {payWith === "tap" && (
              <div className="flex flex-col gap-3 text-center">
                <div className="glass-panel p-4 flex flex-col gap-1">
                  <p className="text-sm text-brand-navydeep/80">Charge in the Stripe app</p>
                  <p className="text-3xl font-bold tabular-nums">{formatMoney(baseAmountCents / 100)}</p>
                  <p className="text-xs text-brand-navydeep/75">The amount is copied, so you can paste it in the app. The customer taps their card or phone on your iPhone.</p>
                </div>
                <button type="button" className="btn-3d justify-center" onClick={openStripeApp}>
                  <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i> Open the Stripe app
                </button>
                <button type="button" className="btn-3d justify-center !bg-none !bg-transparent border border-brand-navy/40 text-brand-navy" onClick={recordTapPayment}>
                  <i className="fa-solid fa-circle-check" aria-hidden="true"></i> Customer paid, record it
                </button>
                {isAppleMobile() && (
                  <details className="glass-panel p-3 text-left text-xs text-brand-navydeep/85">
                    <summary className="font-semibold cursor-pointer">First time on this iPhone? Set up the button (1 minute)</summary>
                    <ol className="mt-2 ml-4 list-decimal flex flex-col gap-1">
                      <li>Open the <b>Shortcuts</b> app and tap <b>+</b>.</li>
                      <li>
                        Tap <b>Add Action</b>, search <b>Open App</b>, tap it, then tap <b>App</b> and pick <b>Stripe</b>.
                      </li>
                      <li>
                        Tap the name at the top and call it exactly <b>{STRIPE_SHORTCUT_NAME}</b>. Tap <b>Done</b>.
                      </li>
                      <li>Come back here and tap Open the Stripe app. The first time, iPhone may ask to allow it: tap Allow.</li>
                    </ol>
                  </details>
                )}
                <a href={STRIPE_APP_STORE_URL} target="_blank" rel="noopener noreferrer" className="text-xs underline text-brand-navydeep/75">
                  Don&apos;t have the Stripe app? Get it from the App Store
                </a>
              </div>
            )}

            {payWith === "card" && (
            <>
            <div className="field-group">
              <label htmlFor="pay-email" className="field-label">
                <i className="fa-solid fa-envelope" aria-hidden="true"></i> Email for receipt (optional)
              </label>
              <input
                type="email"
                className="input-3d"
                id="pay-email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label htmlFor="pay-phone" className="field-label">
                <i className="fa-solid fa-mobile-screen" aria-hidden="true"></i> Phone for text receipt (optional)
              </label>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="off"
                className="input-3d"
                id="pay-phone"
                placeholder="e.g. 347-555-0100"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            {brand.demo ? (
              <DemoCardForm baseAmountCents={baseAmountCents} onPaid={handlePaid} />
            ) : (
              <Elements stripe={getStripe()}>
                <CardPaymentForm
                  baseAmountCents={baseAmountCents}
                  invoiceId={payInvoiceId}
                  email={email}
                  description={mode === "amount" ? receiptDescription : undefined}
                  note={mode === "amount" ? note.trim() : undefined}
                  theme={theme}
                  onPaid={handlePaid}
                />
              </Elements>
            )}
            </>
            )}
          </div>
        )}

        {receipt && (
          <div className="flex flex-col items-center gap-3 text-center">
            <i className="fa-solid fa-circle-check text-4xl text-emerald-600"></i>
            <p className="font-form text-xl">Payment successful</p>
            {payLabel && <p className="text-sm text-brand-navydeep/80">{payLabel}</p>}
            {payInvoiceId && <p className="text-xs text-brand-navydeep/75">Order ID: {payInvoiceId}</p>}
            <div className="glass-panel p-4 text-sm w-full text-left">
              <div className="flex justify-between py-1">
                <span className="text-brand-navydeep/80">Subtotal</span>
                <span>{formatMoney(receipt.baseAmountCents / 100)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-brand-navydeep/80">
                  Card Processing Fee
                  {receipt.surchargeCents > 0
                    ? ` (${((receipt.surchargeCents / receipt.baseAmountCents) * 100).toFixed(1)}%)`
                    : " (Exempt)"}
                </span>
                <span>{formatMoney(receipt.surchargeCents / 100)}</span>
              </div>
              <div className="flex justify-between py-2 mt-1 border-t border-brand-navydeep/20 font-bold">
                <span>Total charged</span>
                <span>{formatMoney(receipt.totalCents / 100)}</span>
              </div>
              {(receipt.cardLast4 || receipt.cardLabel) && (
                <div className="flex justify-between pt-1 text-xs text-brand-navydeep/75">
                  <span>Paid with</span>
                  <span>
                    {receipt.cardLabel || formatCardLabel(receipt.cardBrand, receipt.cardLast4)}
                    {receipt.funding === "debit" ? " · Debit" : receipt.funding === "credit" ? " · Credit" : ""}
                  </span>
                </div>
              )}
            </div>
            {/* Stacked full-width on phones (easy thumb targets), side by side from sm up. */}
            <div className={`grid grid-cols-1 gap-3 w-full mt-2 ${receipt.receiptUrl ? "sm:grid-cols-2" : ""}`}>
              {/* The same Stripe link Text receipt sends, so staff can check it
                  first. Full row on top; "Receipt" when paying an order, since
                  that flow already has a View invoice button for the order. */}
              {receipt.receiptUrl && (
                <a
                  href={receipt.receiptUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-3d justify-center !px-4 whitespace-nowrap sm:col-span-2"
                >
                  <i className="fa-solid fa-receipt"></i> {mode === "invoice" ? "View receipt" : "View invoice"}
                </a>
              )}
              {mode === "invoice" && invoice?.Id && !(can("orders") || can("search")) ? null : mode === "invoice" && invoice?.Id ? (
                <Link to={`/invoice?id=${encodeURIComponent(invoice.Id)}`} className="btn-3d justify-center !px-4 whitespace-nowrap">
                  <i className="fa-solid fa-file-invoice"></i> View invoice
                </Link>
              ) : (
                <button
                  className="btn-3d justify-center !px-4 whitespace-nowrap"
                  onClick={() => {
                    setReceipt(null);
                    setAmountInput("");
                    setCustomerName("");
                    setNote("");
                    setCardPaymentId(newCardPaymentId());
                    setQrCardType(null);
                    // Cleared so the next customer's receipt can't go to
                    // the previous customer's email or phone.
                    setEmail("");
                    setPhone("");
                  }}
                >
                  <i className="fa-solid fa-credit-card"></i> Charge another
                </button>
              )}
              {receipt.receiptUrl && (
                <button className="btn-3d justify-center !px-4 whitespace-nowrap" onClick={textReceipt}>
                  <i className="fa-solid fa-comment-sms"></i> Text receipt
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        className="mt-6 text-sm text-brand-navydeep/75 underline underline-offset-4"
        aria-expanded={showRecent}
        onClick={() => setShowRecent((v) => !v)}
      >
        <i className={`fa-solid ${showRecent ? "fa-chevron-up" : "fa-clock-rotate-left"} mr-1`} aria-hidden="true"></i>
        {showRecent ? "Hide recent card payments" : "Recent card payments"}
      </button>
      {showRecent && recentPayments.loading && <p className="mt-3 text-sm text-brand-navydeep/75" role="status">Loading…</p>}
      {showRecent && (
      <RecentCardPayments
        {...recentPayments}
        className="max-w-md sm:max-w-xl"
        onUpdated={(id, fields) =>
          setRecentPayments((r) => ({ ...r, payments: r.payments.map((p) => (p.PaymentIntentId === id ? { ...p, ...fields } : p)) }))
        }
        onDeleted={(id) => setRecentPayments((r) => ({ ...r, payments: r.payments.filter((p) => p.PaymentIntentId !== id) }))}
      />
      )}
    </Layout>
  );
}
