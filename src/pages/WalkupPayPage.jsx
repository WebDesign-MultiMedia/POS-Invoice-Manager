import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Elements } from "@stripe/react-stripe-js";
import Layout from "../components/Layout.jsx";
import ChristmasNight from "../components/ChristmasNight.jsx";
import CardPaymentForm from "../components/CardPaymentForm.jsx";
import DemoCardForm from "../components/DemoCardForm.jsx";
import CardPrices from "../components/CardPrices.jsx";
import { recordCardPayment } from "../api/sheetdb.js";
import { formatMoney, formatCardLabel, getCurrentDateTime } from "../lib/format.js";
import { getStripe } from "../lib/stripeClient.js";
import { getBrand } from "../lib/brand.js";
import { DEFAULT_INVOICE_LANG, INVOICE_LANGS, INVOICE_TEXT } from "../lib/invoiceText.js";
import { readWalkupLink } from "../lib/walkupLink.js";

// The customer's side of Pay with Card → Charge Amount → QR pay:
// /pay?share=1&walkup=1&id=CP-…&amt=…&exp=…&n=…&note=…&token=…
// One walk-up charge: the amount (signed by the server, so it can't be
// changed here), both prices (debit / credit with its fee) and the card
// form. The server charges it, adds the fee for credit cards and saves the
// payment. Same Christmas look as the invoice's pay link.
export default function WalkupPayPage() {
  const [searchParams] = useSearchParams();
  const link = readWalkupLink(searchParams);
  const brand = getBrand();
  const [lang, setLang] = useState(DEFAULT_INVOICE_LANG);
  const t = INVOICE_TEXT[lang];
  const [email, setEmail] = useState("");
  const [paid, setPaid] = useState(null);
  const expired = link && Date.now() > link.exp;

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
      Name: link.name,
      Email: email,
      InvoiceId: link.id,
      Note: link.note || "Paid by QR",
      SoldBy: "Customer (QR)",
    }).catch(() => {});
    setPaid({ ...result, recorded: true });
  };

  const business = brand.demo ? brand.name : "Buffet Lucia’s Fiesta Mexicana";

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
            <p className="text-sm uppercase tracking-widest text-brand-navydeep/70">{business}</p>
            <h1 className="font-receipt-title receipt-title text-3xl mt-1">{t.payTitle}</h1>
            <p aria-hidden="true" className="receipt-flakes text-sm tracking-[0.6em] mt-1">
              ❅ ❆ ❅ ❆ ❅
            </p>
            {link && (
              <p className="text-sm mt-1">
                {t.walkupOrder} {link.id}
                {link.name ? ` · ${link.name}` : ""}
              </p>
            )}
          </header>

          {!link && (
            <p role="alert" className="text-center font-semibold text-brand-error">
              {t.walkupBad}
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
              {!paid.recorded && <p className="text-sm">{t.paidNotSaved}</p>}
            </div>
          )}

          {link && !paid && expired && (
            <p role="alert" className="text-center font-semibold">
              {t.walkupExpired}
            </p>
          )}

          {link && !paid && !expired && (
            <>
              {link.note && <p className="text-sm text-center italic">{link.note}</p>}
              <div className="flex justify-between text-lg font-semibold border-b border-brand-navydeep/15 pb-2">
                <span>{t.walkupAmount}</span>
                <span className="tabular-nums">{formatMoney(link.amt / 100)}</span>
              </div>
              <CardPrices baseAmountCents={link.amt} lang={lang} amountLabel={t.walkupAmount} />
              <div className="field-group">
                <label htmlFor="walkup-email" className="field-label">
                  <i className="fa-solid fa-envelope" aria-hidden="true"></i> {t.payEmail}
                </label>
                <input type="email" id="walkup-email" className="input-3d" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              {brand.demo ? (
                <DemoCardForm baseAmountCents={link.amt} onPaid={handleDemoPaid} />
              ) : (
                <Elements stripe={getStripe()}>
                  <CardPaymentForm
                    baseAmountCents={link.amt}
                    invoiceId={link.id}
                    email={email.trim() || undefined}
                    theme="light"
                    onPaid={setPaid}
                    shareToken={link.token}
                    lang={lang}
                    walkup={{ amt: link.amt, exp: link.exp, name: link.name, note: link.note }}
                  />
                </Elements>
              )}
            </>
          )}
        </section>
      </div>
      <div className="xmas-town-room" aria-hidden="true"></div>
    </Layout>
  );
}
