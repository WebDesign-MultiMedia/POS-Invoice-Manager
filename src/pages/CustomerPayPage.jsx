import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Elements } from "@stripe/react-stripe-js";
import Layout from "../components/Layout.jsx";
import ChristmasNight from "../components/ChristmasNight.jsx";
import CardPaymentForm from "../components/CardPaymentForm.jsx";
import DemoCardForm from "../components/DemoCardForm.jsx";
import CardPrices from "../components/CardPrices.jsx";
import TextMeInvoice from "../components/TextMeInvoice.jsx";
import { getSharedInvoice, recordCardPayment } from "../api/sheetdb.js";
import { formatMoney, formatCardLabel, getCurrentDateTime, splitItems, formatQty, itemPrice } from "../lib/format.js";
import { getStripe } from "../lib/stripeClient.js";
import { getBrand } from "../lib/brand.js";
import { friendlyMessage } from "../lib/errors.js";
import { depositOwed, invoiceBalance, toCents } from "../lib/totals.js";
import { DEFAULT_INVOICE_LANG, INVOICE_LANGS, INVOICE_TEXT } from "../lib/invoiceText.js";

// The customer's pay link, sent from Pay with Card ("Send pay link"):
// /pay?share=1&id=708&token=…. No login: the server-signed token lets this
// one order be seen and paid. It shows what's due, both prices (debit /
// credit card with its fee) and a card form. The server charges the
// order's real balance from the sheet (never an amount from this page) and
// saves the payment to Card Payments. Opens in Spanish, with an EN switch.
// Dressed like the invoice: the Christmas night behind (red sky, moon,
// Santa's sleigh, snow, the town with Santa's truck) and a light paper card
// with the red frame and gold line.
export default function CustomerPayPage() {
  const [searchParams] = useSearchParams();
  const id = searchParams.get("id") || "";
  const token = searchParams.get("token") || "";
  const brand = getBrand();
  const [lang, setLang] = useState(DEFAULT_INVOICE_LANG);
  const t = INVOICE_TEXT[lang];
  const [state, setState] = useState({ loading: true, error: "", invoice: null, cardPayments: [] });
  const [email, setEmail] = useState("");
  const [paid, setPaid] = useState(null);

  useEffect(() => {
    let live = true;
    getSharedInvoice(id, token)
      .then((shared) => {
        if (!live) return;
        if (!shared?.invoice) {
          setState({ loading: false, error: `This payment link isn't valid. Please ask ${brand.name} to send it again.`, invoice: null, cardPayments: [] });
          return;
        }
        setState({ loading: false, error: "", invoice: shared.invoice, cardPayments: shared.cardPayments || [] });
      })
      .catch((err) => live && setState({ loading: false, error: friendlyMessage(err, "This payment link couldn't be opened right now."), invoice: null, cardPayments: [] }));
    return () => {
      live = false;
    };
  }, [id, token, brand.name]);

  const { invoice, cardPayments } = state;
  const totals = invoice ? invoiceBalance(invoice, cardPayments) : null;
  const dueCents = totals ? toCents(totals.balanceDue) : 0;
  // With a "Deposit due" on the order, the customer picks the deposit still
  // owed or the full balance (the server works out both amounts itself).
  const depositCents = invoice ? toCents(depositOwed(invoice, cardPayments)) : 0;
  const canPayDeposit = depositCents >= 50 && depositCents < dueCents;
  const [choice, setChoice] = useState("deposit");
  const payingDeposit = canPayDeposit && choice === "deposit";
  const payCents = payingDeposit ? depositCents : dueCents;

  // The demo has no server: record the made-up payment in this browser.
  const handleDemoPaid = async (result) => {
    const { date, time } = getCurrentDateTime();
    await recordCardPayment({
      Date: date,
      Time: time,
      Amount: (result.baseAmountCents / 100).toFixed(2),
      Fee: (result.surchargeCents / 100).toFixed(2),
      Total: (result.totalCents / 100).toFixed(2),
      Funding: result.funding,
      Card: formatCardLabel(result.cardBrand, result.cardLast4),
      PaymentIntentId: result.id || "",
      Name: invoice?.Name || "",
      Email: email,
      InvoiceId: id,
      Note: "Paid from the pay link",
      SoldBy: "Customer (pay link)",
    }).catch(() => {});
    setPaid({ ...result, recorded: true, remainingCents: dueCents - result.baseAmountCents });
  };

  return (
    <Layout showTheme={false} backdrop={<ChristmasNight logo={brand.demo ? null : "/imgs/invoice/blfm-logo.png"} />}>
      <div className="w-full max-w-md flex flex-col gap-4">
        <div role="group" aria-label="Idioma / Language" className="self-center flex gap-1 p-1 rounded-full bg-white/90 shadow-depth-md">
          {INVOICE_LANGS.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              aria-pressed={lang === code}
              className={`min-w-[3.25rem] px-4 py-1.5 rounded-full text-sm font-bold tracking-wider transition-colors ${lang === code ? "bg-[#a22532] text-white" : "text-[#0e4452] hover:bg-[#0e4452]/10"}`}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>

        <section className="paper-card xmas-paper p-6 flex flex-col gap-4 text-brand-navydeep">
          <header className="text-center">
            <p className="text-sm uppercase tracking-widest text-brand-navydeep/70">{brand.demo ? brand.name : "Buffet Lucia’s Fiesta Mexicana"}</p>
            <h1 className="font-receipt-title receipt-title text-3xl mt-1">{t.payTitle}</h1>
            <p aria-hidden="true" className="receipt-flakes text-sm tracking-[0.6em] mt-1">
              ❅ ❆ ❅ ❆ ❅
            </p>
            {invoice && (
              <p className="text-sm mt-1">
                {t.receipt} {invoice.Id}
                {invoice.Name ? ` · ${invoice.Name}` : ""}
              </p>
            )}
          </header>

          {state.loading && <p className="text-center text-sm">…</p>}
          {state.error && (
            <p role="alert" className="text-center font-semibold text-brand-error">
              {state.error}
            </p>
          )}

          {paid && (
            <div role="status" className="text-center flex flex-col gap-2">
              <i className="fa-solid fa-circle-check text-4xl text-brand-cactus" aria-hidden="true"></i>
              <p className="text-lg font-semibold">{t.paidTitle}</p>
              <p>{t.paidText(formatMoney(paid.totalCents / 100))}</p>
              {paid.receiptUrl && (
                <a href={paid.receiptUrl} target="_blank" rel="noopener noreferrer" className="btn-3d justify-center">
                  <i className="fa-solid fa-receipt" aria-hidden="true"></i> {t.paidReceipt}
                </a>
              )}
              {paid.remainingCents >= 1 && <p className="text-sm">{t.paidRemaining(formatMoney(paid.remainingCents / 100))}</p>}
              {!paid.recorded && <p className="text-sm">{t.paidNotSaved}</p>}
            </div>
          )}

          {!paid && totals && (
            <>
              {splitItems(invoice.Items).length > 0 && (
                <ul className="text-sm divide-y divide-brand-navydeep/10" aria-label={t.description}>
                  {splitItems(invoice.Items).map((item, i) => {
                    const { text, amount } = itemPrice(item.text);
                    return (
                      <li key={i} className="flex gap-2 py-1">
                        <span className="min-w-[2rem] shrink-0 text-right font-semibold tabular-nums">{formatQty(item.qty)}×</span>
                        <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">{text}</span>
                        {amount !== null && <span className="shrink-0 tabular-nums">{formatMoney(amount)}</span>}
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="text-sm">
                <div className="flex justify-between py-1">
                  <span className="text-brand-navydeep/80">{t.subtotal}</span>
                  <span>{formatMoney(totals.cost)}</span>
                </div>
                {totals.hasDeposit && (
                  <div className="flex justify-between py-1">
                    <span className="text-brand-navydeep/80">{t.deposit}</span>
                    <span>−{formatMoney(totals.deposit)}</span>
                  </div>
                )}
                {totals.cardPaid > 0 && (
                  <div className="flex justify-between py-1">
                    <span className="text-brand-navydeep/80">{t.paidByCard}</span>
                    <span>−{formatMoney(totals.cardPaid)}</span>
                  </div>
                )}
                <div className="flex justify-between py-1 border-t border-brand-navydeep/15 mt-1 font-semibold">
                  <span>{totals.hasDeposit || totals.cardPaid > 0 ? t.balanceDue : t.totalDue}</span>
                  <span>{formatMoney(totals.balanceDue)}</span>
                </div>
              </div>

              {dueCents < 50 ? (
                <p className="text-center font-semibold">{t.nothingDue}</p>
              ) : (
                <>
                  {canPayDeposit && (
                    <fieldset className="flex flex-col gap-2">
                      <legend className="font-semibold mb-2">{t.payChoose}</legend>
                      {[
                        ["deposit", t.payDepositOption, depositCents],
                        ["full", t.payFullOption, dueCents],
                      ].map(([value, label, cents]) => (
                        <label
                          key={value}
                          className={`flex items-center justify-between gap-3 rounded-xl border-2 px-3 py-2.5 cursor-pointer ${choice === value ? "border-[#a22532] bg-[#a22532]/5" : "border-brand-navydeep/15"}`}
                        >
                          <span className="flex items-center gap-2">
                            <input type="radio" name="pay-choice" value={value} checked={choice === value} onChange={() => setChoice(value)} className="accent-[#a22532] w-4 h-4" />
                            {label}
                          </span>
                          <span className="font-bold tabular-nums">{formatMoney(cents / 100)}</span>
                        </label>
                      ))}
                    </fieldset>
                  )}
                  <CardPrices baseAmountCents={payCents} lang={lang} amountLabel={payingDeposit ? t.deposit : null} />
                  <div className="field-group">
                    <label htmlFor="pay-link-email" className="field-label">
                      <i className="fa-solid fa-envelope" aria-hidden="true"></i> {t.payEmail}
                    </label>
                    <input type="email" id="pay-link-email" className="input-3d" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  {brand.demo ? (
                    <DemoCardForm key={payCents} baseAmountCents={payCents} onPaid={handleDemoPaid} />
                  ) : (
                    <Elements stripe={getStripe()}>
                      <CardPaymentForm baseAmountCents={payCents} invoiceId={id} email={email.trim() || undefined} theme="light" onPaid={setPaid} shareToken={token} lang={lang} choice={payingDeposit ? "deposit" : "full"} />
                    </Elements>
                  )}
                </>
              )}
            </>
          )}
          {/* Always there once the order is loaded (and after paying). */}
          {invoice && <TextMeInvoice invoiceId={id} token={token} lang={lang} brandName={brand.demo ? brand.name : "Buffet Lucia’s Fiesta Mexicana"} className="w-full" outline />}
        </section>
      </div>
      {/* Room at the bottom so the snowy town behind the page shows. */}
      <div className="xmas-town-room" aria-hidden="true"></div>
    </Layout>
  );
}
