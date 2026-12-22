import twilio from "twilio";

// Texts the owner when a customer pays by card on their own (the invoice
// pay link, which website weekend orders use too), so the owner knows the
// money came in without opening the app.
//
// The phone number(s) live only in the Vercel env var OWNER_ALERT_PHONES
// (comma-separated, e.g. "+17185550123,+19175550123"), never in the repo.
// Uses the same Twilio account / sender as the SMS broadcast. If anything
// is missing or Twilio fails, nothing is texted and the payment is not
// affected.

const SEND_TIMEOUT_MS = 6000;

export function ownerPhones(value = process.env.OWNER_ALERT_PHONES) {
  return String(value || "")
    .split(/[,;\n]+/)
    .map((raw) => {
      const digits = raw.replace(/\D/g, "");
      if (digits.length === 10) return `+1${digits}`;
      if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
      return "";
    })
    .filter(Boolean)
    .filter((n, i, all) => all.indexOf(n) === i);
}

const money = (cents) => `$${(Math.max(cents, 0) / 100).toFixed(2)}`;
const brandName = (brand) => (brand ? String(brand).replace(/^amex$/i, "Amex").replace(/^\w/, (c) => c.toUpperCase()) : "Card");

// The text itself. Plain letters only (no emoji or bullets), so it stays
// one cheap standard SMS segment where it can.
export function paymentAlertText({ invoiceId, name, totalCents, kind, brand, last4, remainingCents, saved = true }) {
  const card = last4 ? `${brandName(brand)} ending ${last4}` : brandName(brand);
  const what = kind === "deposit" ? "deposit" : remainingCents > 0 ? "payment" : "payment, paid in full";
  const lines = [
    `Buffet Lucia's: card payment received! ${money(totalCents)} from ${name || "a customer"} for invoice #${invoiceId} (${what}).`,
    `${card}.`,
    `Remaining balance: ${money(remainingCents)}.`,
  ];
  if (!saved) lines.push("It wasn't saved to the sheet, please add it in CardPayments.");
  return lines.join(" ");
}

// Sends the text to every owner phone. Never throws.
export async function textOwner(body) {
  const phones = ownerPhones();
  const sender = process.env.TWILIO_MESSAGING_SERVICE_SID || process.env.TWILIO_PHONE_NUMBER;
  if (!phones.length || !process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !sender) return { sent: 0 };
  try {
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    const from = process.env.TWILIO_MESSAGING_SERVICE_SID ? { messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID } : { from: process.env.TWILIO_PHONE_NUMBER };
    const sends = Promise.allSettled(phones.map((to) => client.messages.create({ ...from, to, body })));
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), SEND_TIMEOUT_MS);
    });
    const results = await Promise.race([sends, timeout]);
    clearTimeout(timer);
    if (!results) {
      console.error("owner alert: Twilio took too long");
      return { sent: 0 };
    }
    for (const r of results) if (r.status === "rejected") console.error("owner alert failed:", r.reason?.code, r.reason?.message);
    return { sent: results.filter((r) => r.status === "fulfilled").length };
  } catch (err) {
    console.error("owner alert error:", err?.code, err?.message);
    return { sent: 0 };
  }
}
