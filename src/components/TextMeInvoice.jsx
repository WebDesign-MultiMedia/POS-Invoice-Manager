import { useState } from "react";
import { INVOICE_TEXT } from "../lib/invoiceText.js";

// A phone number as a texting address: "(347) 555-0123" → "+13475550123".
// 10 digits (US) or 11 starting with 1; anything else is null.
export function smsNumber(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

// The Messages link: that number, with the note and invoice link ready.
// "sms:NUMBER?&body=" opens on both iPhone and Android.
export function smsHref(number, body) {
  return `sms:${number}?&body=${encodeURIComponent(body)}`;
}

// "Text the invoice" on the customer's pages (pay link, invoice link): the
// customer types a phone number (their own, or anyone's) and taps Send;
// their own Messages app opens with that number and a short note with the
// invoice link filled in, so they just press Send there. Free: nothing goes
// through the business's texting account. The link is the read-only invoice
// link, signed with the same token the customer already has.
// outline: a lighter button (on the pay page, where Pay is the main one).
export default function TextMeInvoice({ invoiceId, token, lang = "es", brandName, className = "", outline = false }) {
  const [phone, setPhone] = useState("");
  const [error, setError] = useState(false);
  if (!invoiceId || !token) return null;
  const t = INVOICE_TEXT[lang] || INVOICE_TEXT.es;
  const url = `${window.location.origin}/invoice?id=${encodeURIComponent(invoiceId)}&token=${encodeURIComponent(token)}&share=1`;
  const send = (e) => {
    e.preventDefault();
    const number = smsNumber(phone);
    if (!number) {
      setError(true);
      return;
    }
    setError(false);
    window.location.href = smsHref(number, t.textMeBody(brandName, invoiceId, url));
  };
  const fieldId = `text-invoice-${invoiceId}`;
  return (
    <form onSubmit={send} className={`flex flex-col gap-2 ${className}`.trim()} noValidate>
      <label htmlFor={fieldId} className="field-label">
        <i className="fa-solid fa-comment-sms" aria-hidden="true"></i> {t.textMe}
      </label>
      <div className="flex gap-2">
        <input
          id={fieldId}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          className="input-3d flex-1 min-w-0"
          placeholder={t.textMePhone}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={error || undefined}
          aria-describedby={error ? `${fieldId}-error` : undefined}
        />
        <button type="submit" className={`btn-3d shrink-0 justify-center ${outline ? "xmas-outline-btn" : "xmas-btn"}`}>
          <i className="fa-solid fa-paper-plane" aria-hidden="true"></i> {t.textMeSend}
        </button>
      </div>
      {error && (
        <p id={`${fieldId}-error`} role="alert" className="text-sm font-semibold text-[#a22532]">
          {t.textMeBadPhone}
        </p>
      )}
    </form>
  );
}
