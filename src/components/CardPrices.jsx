import { calcSurcharge } from "../lib/surcharge.js";
import { formatMoney } from "../lib/format.js";

// Both prices up front, in dollars, before a card is charged: debit,
// prepaid or cash (no fee) and credit card (with the Card Processing Fee).
// New York asks for the full credit card price, not just "up to 3%". Same
// math as the charge itself (lib/surcharge.js). Used on Pay with Card and
// the Event Sales card checkout.
export default function CardPrices({ baseAmountCents, className = "" }) {
  if (!(baseAmountCents > 0)) return null;
  const debit = calcSurcharge(baseAmountCents, "debit");
  const credit = calcSurcharge(baseAmountCents, "credit");
  const percent = ((credit.surchargeCents / baseAmountCents) * 100).toFixed(1);
  return (
    <div className={className}>
      <div className="rounded-xl border border-brand-navydeep/15 overflow-hidden text-sm text-brand-navydeep" aria-label="Price by card type">
        <div className="flex justify-between items-baseline gap-3 px-3 py-2">
          <span>
            <i className="fa-solid fa-money-bill-wave text-brand-cactus w-5" aria-hidden="true"></i> Debit card, prepaid or cash
            <span className="block text-xs text-brand-navydeep/70 pl-5">No fee</span>
          </span>
          <span className="font-bold text-lg tabular-nums whitespace-nowrap shrink-0">{formatMoney(debit.totalCents / 100)}</span>
        </div>
        {/* The credit card price, broken down: the regular amount, the fee
            added on top, and the total charged. */}
        <div className="px-3 py-2 border-t border-brand-navydeep/15">
          <p className="font-semibold">
            <i className="fa-solid fa-credit-card text-brand-teal w-5" aria-hidden="true"></i> Credit card
          </p>
          <div className="pl-5 mt-1 flex flex-col gap-0.5">
            <div className="flex justify-between gap-3">
              <span className="text-brand-navydeep/80">Amount due</span>
              <span className="tabular-nums whitespace-nowrap shrink-0">{formatMoney(baseAmountCents / 100)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-brand-navydeep/80">Card Processing Fee ({percent}%)</span>
              <span className="tabular-nums whitespace-nowrap shrink-0">+ {formatMoney(credit.surchargeCents / 100)}</span>
            </div>
            <div className="flex justify-between items-baseline gap-3 pt-1 mt-0.5 border-t border-brand-navydeep/15">
              <span className="font-semibold">Credit card total</span>
              <span className="font-bold text-lg tabular-nums whitespace-nowrap shrink-0">{formatMoney(credit.totalCents / 100)}</span>
            </div>
          </div>
        </div>
      </div>
      <p className="text-xs text-brand-navydeep/75 mt-2">
        The card is checked before anything is charged: credit cards pay the credit card price; debit and prepaid cards pay
        with no fee.
      </p>
    </div>
  );
}
