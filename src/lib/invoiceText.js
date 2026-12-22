// The invoice's words in Spanish and English. The invoice always opens in
// Spanish; the EN/ES switch on the page changes it for that visit only.
// Printing and Save as Image use whichever language is showing.

export const INVOICE_LANGS = ["es", "en"];
export const DEFAULT_INVOICE_LANG = "es";

const MONTHS_ES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// "11/15/2026" → "15 de noviembre de 2026" / "November 15, 2026".
// Anything else comes back as it was.
export function invoiceDate(saved, lang) {
  const text = String(saved || "").trim();
  const m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const i = m ? Number(m[1]) - 1 : -1;
  if (!m || i < 0 || i > 11) return text;
  return lang === "es" ? `${Number(m[2])} de ${MONTHS_ES[i]} de ${m[3]}` : `${MONTHS_EN[i]} ${Number(m[2])}, ${m[3]}`;
}

// The order form's choices (lib/orderOptions.js) in Spanish. Older or
// hand-typed values that aren't listed show as they were saved.
const ORDER_TYPES_ES = {
  Delivery: "Entrega a domicilio",
  "Pick-up": "Para recoger",
  "Catering - Drop-off": "Catering - Entrega",
  "Catering - Setup & pickup later": "Catering - Montaje y recogida después",
  Catering: "Catering",
  "Weekend - Pick-up": "Fin de semana - Para recoger",
  "Weekend - Delivery": "Fin de semana - Entrega a domicilio",
};
const HOLIDAYS_ES = {
  "New Year's Day": "Año Nuevo",
  "Día de Reyes": "Día de Reyes",
  "Valentine's Day": "San Valentín",
  "Super Bowl": "Super Bowl",
  Easter: "Pascua",
  "Cinco de Mayo": "Cinco de Mayo",
  "Mother's Day": "Día de las Madres",
  "Memorial Day": "Memorial Day",
  "Father's Day": "Día del Padre",
  "4th of July": "4 de Julio",
  "Labor Day": "Día del Trabajo",
  "Mexican Independence Day": "Día de la Independencia de México",
  Halloween: "Halloween",
  "Día de los Muertos": "Día de los Muertos",
  Thanksgiving: "Día de Acción de Gracias",
  "Virgen de Guadalupe": "Virgen de Guadalupe",
  "Christmas Eve": "Nochebuena",
  Christmas: "Navidad",
  "New Year's Eve": "Fin de Año",
  "Other holiday": "Otro día festivo",
};

export function orderTypeIn(type, lang) {
  const text = String(type ?? "").trim();
  return lang === "es" ? ORDER_TYPES_ES[text] || text : text;
}

// How the order is paid (the order form's Payment choice), in Spanish.
// Older or hand-typed values show as they were saved.
const PAYMENTS_ES = { Cash: "Efectivo", Zelle: "Zelle", Card: "Tarjeta", Pending: "Pendiente de pago" };
const PAYMENTS_EN = { Pending: "Not paid yet" };
export function paymentIn(payment, lang) {
  const text = String(payment ?? "").trim();
  return (lang === "es" ? PAYMENTS_ES[text] : PAYMENTS_EN[text]) || text;
}

export function holidayIn(holiday, lang) {
  const text = String(holiday ?? "").trim();
  return lang === "es" ? HOLIDAYS_ES[text] || text : text;
}

export const INVOICE_TEXT = {
  es: {
    receipt: "Recibo #",
    orderType: "Tipo de pedido",
    holidayOrder: "Pedido de día festivo",
    paymentMethod: "Forma de pago",
    dueDate: "Fecha de entrega",
    time: "Hora",
    billTo: "Cliente",
    qty: "Cant.",
    description: "Descripción",
    amount: "Importe",
    notes: "Notas",
    subtotal: "Subtotal",
    deliveryFee: "Cargo por entrega",
    orderTotal: "Total",
    deposit: "Depósito",
    creditPayment: "Pago con tarjeta de crédito",
    debitPayment: "Pago con tarjeta de débito",
    // What a card payment paid (cardPaymentKinds) + the card type.
    cardKind: { deposit: "Depósito", balance: "Saldo restante", full: "Pago total", payment: "Pago" },
    creditCard: "Tarjeta de crédito",
    debitCard: "Tarjeta de débito",
    chargedWithFee: (total, fee) => `Cobrado ${total} (incluye ${fee} de cargo por tarjeta)`,
    chargedNoFee: (total) => `Cobrado ${total} (sin cargo por tarjeta)`,
    balanceDue: "Saldo restante",
    totalDue: "Saldo pendiente",
    terms: "Términos y condiciones",
    termsText: "El saldo restante se paga al momento de la entrega o recogida.",
    thanksOrder: "¡Gracias por su pedido!",
    // Christmas message at the bottom of the invoice.
    xmasGreeting: "¡Feliz Navidad!",
    xmasFrom: "Les desea su amiga Lucy.",
    xmasFromDemo: "Les desea todo el equipo del café.",
    xmasThanks: "Gracias por su compra, que lo disfruten en familia.",
    weCater: "Hacemos Comida Para Eventos",
    thanksBusiness: "¡Gracias por su preferencia!",
    review: "“Pequeño negocio, grandes gracias: ¡su reseña significa el mundo para nosotros!”",
    smsTitle: "¡Reciba nuestras ofertas por texto!",
    smsText: "Reciba nuestras ofertas de fin de semana por mensaje de texto. ",
    smsScan: "Escanee o visite ",
    smsOptional: "(opcional).",
    demoNote: "Gracias por probar la demo: esta factura es de un negocio inventado.",
    viewOnly: (name) => `Solo lectura • pida a ${name} cualquier cambio`,
    printing: "Preparando la factura para imprimir…",
    payTitle: "Pagar con tarjeta",
    walkupAmount: "Total a pagar",
    walkupOrder: "Orden",
    walkupExpired: "Este código QR ya venció. Pida uno nuevo, por favor.",
    walkupBad: "Este enlace de pago no es válido.",
    textMe: "Enviar la factura por texto",
    textMePhone: "Teléfono",
    textMeSend: "Enviar",
    textMeBadPhone: "Escriba un número de teléfono de 10 dígitos.",
    textMeBody: (brand, id, url) => `Factura #${id} de ${brand}: ${url}`,
    depositDue: "Depósito requerido",
    depositStillDue: (amount) => `Depósito pendiente: ${amount}`,
    payChoose: "¿Cuánto desea pagar?",
    payDepositOption: "Pagar el depósito",
    payFullOption: "Pagar el total",
    paidRemaining: (amount) => `Saldo restante: ${amount}. Puede usar este mismo enlace para pagar el resto.`,
    paidByCard: "Pagado con tarjeta",
    payIntro: "Pague el saldo pendiente con su tarjeta de forma segura.",
    payEmail: "Correo para el recibo (opcional)",
    payCard: "Datos de la tarjeta",
    payButton: (amount) => `Pagar ${amount}`,
    payProcessing: "Procesando…",
    payFailed: "El pago no se completó",
    payTryAgain: "No se pudo hacer el pago. No se cobró nada. Intente de nuevo.",
    paidTitle: "¡Pago recibido, gracias!",
    paidText: (total) => `Se cobró ${total} a su tarjeta.`,
    paidReceipt: "Ver recibo",
    paidNotSaved: "Su pago se hizo, pero no pudimos anotarlo en la factura. Por favor avísenos.",
    nothingDue: "Esta factura no tiene saldo pendiente.",
    pricesLabel: "Precio según la tarjeta",
    priceDebit: "Tarjeta de débito, prepagada o efectivo",
    priceNoFee: "Sin cargo",
    priceCredit: "Tarjeta de crédito",
    priceAmountDue: "Saldo pendiente",
    priceFee: (pct) => `Cargo por procesamiento de tarjeta (${pct}%)`,
    priceCreditTotal: "Total con tarjeta de crédito",
    priceNote: "La tarjeta se verifica antes de cobrar: las de crédito pagan el precio con tarjeta de crédito; las de débito y prepagadas pagan sin cargo.",
  },
  en: {
    receipt: "Receipt #",
    orderType: "Order type",
    holidayOrder: "Holiday order",
    paymentMethod: "Payment",
    dueDate: "Due date",
    time: "Time",
    billTo: "Bill to",
    qty: "Qty",
    description: "Description",
    amount: "Amount",
    notes: "Notes",
    subtotal: "Subtotal",
    deliveryFee: "Delivery fee",
    orderTotal: "Total",
    deposit: "Deposit",
    creditPayment: "Credit card payment",
    debitPayment: "Debit card payment",
    cardKind: { deposit: "Deposit", balance: "Remaining balance", full: "Paid in full", payment: "Payment" },
    creditCard: "Credit card",
    debitCard: "Debit card",
    chargedWithFee: (total, fee) => `Charged ${total} (incl. ${fee} card processing fee)`,
    chargedNoFee: (total) => `Charged ${total} (no card fee)`,
    balanceDue: "Remaining balance",
    totalDue: "Balance Due",
    terms: "Terms & Conditions",
    termsText: "Any remaining balance is due at delivery or pick-up.",
    thanksOrder: "Thank you for your order!",
    xmasGreeting: "Merry Christmas!",
    xmasFrom: "Warm wishes from your friend Lucy.",
    xmasFromDemo: "Warm wishes from all of us at the café.",
    xmasThanks: "Thank you for your purchase. Enjoy it with your family!",
    weCater: "We Cater Events",
    thanksBusiness: "Thank you for your business!",
    review: "“Small business, big thanks: your review means the world to us!”",
    smsTitle: "Get our specials by text!",
    smsText: "Get our weekend specials by text. ",
    smsScan: "Scan or visit ",
    smsOptional: "(optional).",
    demoNote: "Thanks for trying the demo — this invoice belongs to a made-up business.",
    viewOnly: (name) => `View only • ask ${name} for any changes`,
    printing: "Getting the invoice ready to print…",
    payTitle: "Pay by card",
    walkupAmount: "Amount to pay",
    walkupOrder: "Order",
    walkupExpired: "This QR code expired. Please ask for a new one.",
    walkupBad: "This payment link isn't valid.",
    textMe: "Text the invoice",
    textMePhone: "Phone number",
    textMeSend: "Send",
    textMeBadPhone: "Type a 10-digit phone number.",
    textMeBody: (brand, id, url) => `Invoice #${id} from ${brand}: ${url}`,
    depositDue: "Deposit due",
    depositStillDue: (amount) => `Deposit still due: ${amount}`,
    payChoose: "How much would you like to pay?",
    payDepositOption: "Pay the deposit",
    payFullOption: "Pay in full",
    paidRemaining: (amount) => `Remaining balance: ${amount}. You can use this same link to pay the rest.`,
    paidByCard: "Paid by card",
    payIntro: "Pay the balance due securely with your card.",
    payEmail: "Email for receipt (optional)",
    payCard: "Card details",
    payButton: (amount) => `Pay ${amount}`,
    payProcessing: "Processing…",
    payFailed: "Payment didn't go through",
    payTryAgain: "The payment couldn't be made. You weren't charged. Please try again.",
    paidTitle: "Payment received, thank you!",
    paidText: (total) => `${total} was charged to your card.`,
    paidReceipt: "View receipt",
    paidNotSaved: "Your payment went through, but we couldn't note it on the invoice. Please let us know.",
    nothingDue: "This invoice has no balance due.",
    pricesLabel: "Price by card type",
    priceDebit: "Debit card, prepaid or cash",
    priceNoFee: "No fee",
    priceCredit: "Credit card",
    priceAmountDue: "Amount due",
    priceFee: (pct) => `Card Processing Fee (${pct}%)`,
    priceCreditTotal: "Credit card total",
    priceNote: "The card is checked before anything is charged: credit cards pay the credit card price; debit and prepaid cards pay with no fee.",
  },
};
