// Tap to Pay on iPhone runs only in native apps, so Pay with Card hands
// off to Stripe's own app (the Stripe Dashboard app), then records the
// payment when staff confirm it went through.

// Stripe has no link that opens its app, so on iPhone/iPad the button runs
// a Shortcut named "Open Stripe" (made once in the Shortcuts app with the
// "Open App → Stripe" action), which opens the real Stripe app. Other
// devices get Stripe's website.
export const STRIPE_SHORTCUT_NAME = "Open Stripe";
export const STRIPE_SHORTCUT_URL = `shortcuts://run-shortcut?name=${encodeURIComponent(STRIPE_SHORTCUT_NAME)}`;
export const STRIPE_WEB_URL = "https://dashboard.stripe.com/";
export function isAppleMobile(ua = typeof navigator !== "undefined" ? navigator.userAgent : "", touchPoints = typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0) {
  // iPadOS reports itself as a Mac, but with a touch screen.
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1);
}
export function stripeAppUrl(ua, touchPoints) {
  return isAppleMobile(ua, touchPoints) ? STRIPE_SHORTCUT_URL : STRIPE_WEB_URL;
}
export const STRIPE_APP_STORE_URL = "https://apps.apple.com/us/app/stripe-dashboard/id978516833";

// The Card column for these payments; the invoice shows it as the type.
export const TAP_TO_PAY_LABEL = "Tap to Pay";

// A CardPayments row for a Tap to Pay charge, in the same shape as a card
// form result. feeCents: the credit card fee when staff picked Credit card
// (the Stripe app charges the price copied, amount + fee). A "tap_" id,
// since Stripe's own id stays in the Stripe app.
export function tapPaymentResult(baseAmountCents, feeCents = 0, cardType = "", now = Date.now()) {
  return {
    id: `tap_${now}`,
    funding: cardType === "credit" || cardType === "debit" ? cardType : "unknown",
    cardBrand: "",
    cardLast4: "",
    cardLabel: TAP_TO_PAY_LABEL,
    baseAmountCents,
    surchargeCents: feeCents,
    totalCents: baseAmountCents + feeCents,
    receiptUrl: null,
  };
}
