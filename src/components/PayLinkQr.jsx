import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { getCardPaymentsForInvoice, getShareToken } from "../api/sheetdb.js";
import { formatMoney } from "../lib/format.js";
import { friendlyMessage } from "../lib/errors.js";

// Pay with Card → Pay Invoice → QR pay: a QR of the invoice's pay link
// (the same page "Send pay link" sends). The customer scans it and pays on
// their phone: the credit card fee is added for credit cards only, they can
// pick the deposit or the full balance, and the server saves the payment.
//
// This screen checks the invoice's card payments now and then to show
// "Paid" by itself. Each check is one sheet read, so it checks every 20 s
// and stops after 10 minutes (then "Check if paid" does it by hand).
const POLL_MS = 20000;
const POLL_FOR_MS = 10 * 60 * 1000;

export function payLinkUrl(invoiceId, token, origin = window.location.origin) {
  return `${origin}/pay?share=1&id=${encodeURIComponent(invoiceId)}&token=${encodeURIComponent(token)}`;
}

// The first payment in `rows` that wasn't in `knownIds`, or null.
export function newPayment(rows, knownIds) {
  return (rows || []).find((p) => p.PaymentIntentId && !knownIds.has(String(p.PaymentIntentId))) || null;
}

// makeUrl: how to get the link (default: the invoice's pay link). Charge
// Amount passes its walk-up pay page instead.
const invoicePayUrl = async (invoiceId) => payLinkUrl(invoiceId, await getShareToken(invoiceId));

export default function PayLinkQr({ invoiceId, amountCents, knownPayments, onPaid, onCancel, makeUrl = invoicePayUrl, walkup = false }) {
  const [state, setState] = useState({ phase: "making", qr: "", error: "", checking: false, stopped: false });
  const known = useRef(new Set((knownPayments || []).map((p) => String(p.PaymentIntentId || ""))));
  const latest = useRef(onPaid);
  latest.current = onPaid;
  const done = useRef(false);

  const check = async () => {
    if (done.current) return;
    setState((s) => ({ ...s, checking: true }));
    try {
      const paid = newPayment(await getCardPaymentsForInvoice(invoiceId), known.current);
      if (paid && !done.current) {
        done.current = true;
        latest.current(paid);
        return;
      }
    } catch (err) {
      console.warn("Couldn't check the pay link payment:", err);
    }
    setState((s) => ({ ...s, checking: false }));
  };

  useEffect(() => {
    let live = true;
    let timer;
    const started = Date.now();
    (async () => {
      try {
        const url = await makeUrl(invoiceId);
        const qr = await QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 1, width: 560 });
        if (!live) return;
        setState((s) => ({ ...s, phase: "open", qr }));
        const tick = async () => {
          if (!live || done.current) return;
          if (Date.now() - started > POLL_FOR_MS) {
            setState((s) => ({ ...s, stopped: true }));
            return;
          }
          await check();
          if (live) timer = setTimeout(tick, POLL_MS);
        };
        timer = setTimeout(tick, POLL_MS);
      } catch (err) {
        if (live) setState((s) => ({ ...s, phase: "error", error: friendlyMessage(err, "The QR code couldn't be made.") }));
      }
    })();
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // A new QR only for another invoice.
  }, [invoiceId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state.phase === "error") {
    return <p className="glass-panel p-3 text-sm text-center">{state.error}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl bg-white text-neutral-900 p-4 flex flex-col items-center gap-2 text-center shadow-lg">
        <p className="text-sm font-semibold">{walkup ? "Scan with your phone camera to pay" : `Scan with your phone camera to pay invoice #${invoiceId}`}</p>
        <p className="text-3xl font-bold">{formatMoney(amountCents / 100)}</p>
        {state.qr ? (
          <img src={state.qr} alt={walkup ? `QR code to pay ${formatMoney(amountCents / 100)}` : `QR code to pay invoice #${invoiceId}`} className="w-full max-w-[280px] aspect-square" />
        ) : (
          <div className="w-full max-w-[280px] aspect-square flex items-center justify-center text-neutral-500" role="status">
            <i className="fa-solid fa-spinner fa-spin mr-2" aria-hidden="true"></i> Making QR code…
          </div>
        )}
        <p className="text-xs">
          {walkup ? "Credit cards add the card fee; debit cards don't. The QR works for 30 minutes." : "Opens the invoice's pay page: deposit or full balance. Credit cards add the card fee; debit cards don't."}
        </p>
      </div>
      <p className="glass-panel p-3 text-sm text-center" role="status" aria-live="polite">
        {state.stopped ? (
          <>Stopped checking. Tap Check if paid once the customer is done.</>
        ) : (
          <>
            <i className="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Waiting for the customer to pay… It records by itself.
          </>
        )}
      </p>
      <button type="button" className="btn-3d justify-center disabled:opacity-60" onClick={check} disabled={state.checking || state.phase !== "open"}>
        <i className="fa-solid fa-rotate-right" aria-hidden="true"></i> {state.checking ? "Checking…" : "Check if paid"}
      </button>
      <button type="button" className="btn-3d justify-center !bg-none !bg-transparent border border-brand-navy/40 text-brand-navy" onClick={onCancel}>
        Close QR code
      </button>
    </div>
  );
}
