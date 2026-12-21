// Tap to Pay on iPhone runs only in native apps, so Pay with Card hands
// off to Stripe's own app (the Stripe Dashboard app), then records the
// payment when staff confirm it went through.

// Opens the Stripe app when it's installed (Stripe's universal link),
// otherwise Stripe's website.
export const STRIPE_APP_URL = "https://dashboard.stripe.com/";
export const STRIPE_APP_STORE_URL = "https://apps.apple.com/us/app/stripe-dashboard/id978516833";

// The Card column for these payments; the invoice shows it as the type.
export const TAP_TO_PAY_LABEL = "Tap to Pay";

// A CardPayments row for a Tap to Pay charge, in the same shape as a card
// form result. No card fee (the Stripe app charges the amount typed), and
// a "tap_" id since Stripe's own id stays in the Stripe app.
export function tapPaymentResult(baseAmountCents, now = Date.now()) {
  return {
    id: `tap_${now}`,
    funding: "unknown",
    cardBrand: "",
    cardLast4: "",
    cardLabel: TAP_TO_PAY_LABEL,
    baseAmountCents,
    surchargeCents: 0,
    totalCents: baseAmountCents,
    receiptUrl: null,
  };
}
