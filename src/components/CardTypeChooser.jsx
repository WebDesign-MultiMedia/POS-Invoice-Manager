import { formatMoney } from "../lib/format.js";
import { calcSurcharge } from "../lib/surcharge.js";

// "Ask the customer: debit or credit card?" Two buttons with each price:
// debit (no fee) and credit (amount + the credit card fee). Used before a
// QR or Tap to Pay, which can't check the card type before charging.
//   onPick("debit" | "credit")
export default function CardTypeChooser({ baseAmountCents, onPick }) {
  const { surchargeCents, totalCents } = calcSurcharge(baseAmountCents, "credit");
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-semibold text-center">Ask the customer: debit or credit card?</p>
      <button type="button" className="btn-3d justify-between !px-4" onClick={() => onPick("debit")}>
        <span>
          <i className="fa-solid fa-building-columns mr-1.5" aria-hidden="true"></i> Debit card <span className="font-normal opacity-80">· no fee</span>
        </span>
        <span className="tabular-nums">{formatMoney(baseAmountCents / 100)}</span>
      </button>
      <button type="button" className="btn-3d justify-between !px-4" onClick={() => onPick("credit")}>
        <span>
          <i className="fa-solid fa-credit-card mr-1.5" aria-hidden="true"></i> Credit card <span className="font-normal opacity-80">· + {formatMoney(surchargeCents / 100)} fee</span>
        </span>
        <span className="tabular-nums">{formatMoney(totalCents / 100)}</span>
      </button>
    </div>
  );
}
