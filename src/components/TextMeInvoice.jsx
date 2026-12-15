import { INVOICE_TEXT } from "../lib/invoiceText.js";

// "Text me the invoice" on the customer's pages (pay link, invoice link):
// opens the customer's own Messages app with a short note and the invoice
// link ready, so they can send it to themselves (or anyone). Free: nothing
// goes through the business's texting account. "sms:?&body=" is the form
// both iPhone and Android accept. The link is the read-only invoice link,
// signed with the same token the customer already has.
// outline: a lighter button (on the pay page, where Pay is the main one).
export default function TextMeInvoice({ invoiceId, token, lang = "es", brandName, className = "", outline = false }) {
  if (!invoiceId || !token) return null;
  const t = INVOICE_TEXT[lang] || INVOICE_TEXT.es;
  const url = `${window.location.origin}/invoice?id=${encodeURIComponent(invoiceId)}&token=${encodeURIComponent(token)}&share=1`;
  const href = `sms:?&body=${encodeURIComponent(t.textMeBody(brandName, invoiceId, url))}`;
  return (
    <a href={href} className={`btn-3d justify-center ${outline ? "xmas-outline-btn" : "xmas-btn"} ${className}`.trim()}>
      <i className="fa-solid fa-comment-sms" aria-hidden="true"></i> {t.textMe}
    </a>
  );
}
