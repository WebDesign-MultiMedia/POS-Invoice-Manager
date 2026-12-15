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

export function holidayIn(holiday, lang) {
  const text = String(holiday ?? "").trim();
  return lang === "es" ? HOLIDAYS_ES[text] || text : text;
}

export const INVOICE_TEXT = {
  es: {
    receipt: "Recibo #",
    orderType: "Tipo de pedido",
    holidayOrder: "Pedido de día festivo",
    dueDate: "Fecha de entrega",
    time: "Hora",
    billTo: "Cliente",
    qty: "Cant.",
    description: "Descripción",
    amount: "Importe",
    notes: "Notas",
    subtotal: "Subtotal",
    deposit: "Depósito",
    creditPayment: "Pago con tarjeta de crédito",
    debitPayment: "Pago con tarjeta de débito",
    chargedWithFee: (total, fee) => `Cobrado ${total} (incluye ${fee} de cargo por tarjeta)`,
    chargedNoFee: (total) => `Cobrado ${total} (sin cargo por tarjeta)`,
    balanceDue: "Saldo pendiente",
    totalDue: "Saldo pendiente",
    terms: "Términos y condiciones",
    termsText: "El saldo restante se paga al momento de la entrega o recogida.",
    thanksOrder: "¡Gracias por su pedido!",
    thanksBusiness: "¡Gracias por su preferencia!",
    review: "“Pequeño negocio, grandes gracias: ¡su reseña significa el mundo para nosotros!”",
    smsTitle: "¡Reciba nuestras ofertas por texto!",
    smsText: "Reciba nuestras ofertas de fin de semana por mensaje de texto. ",
    smsScan: "Escanee o visite ",
    smsOptional: "(opcional).",
    demoNote: "Gracias por probar la demo: esta factura es de un negocio inventado.",
    viewOnly: (name) => `Solo lectura • pida a ${name} cualquier cambio`,
    printing: "Preparando la factura para imprimir…",
  },
  en: {
    receipt: "Receipt #",
    orderType: "Order type",
    holidayOrder: "Holiday order",
    dueDate: "Due date",
    time: "Time",
    billTo: "Bill to",
    qty: "Qty",
    description: "Description",
    amount: "Amount",
    notes: "Notes",
    subtotal: "Subtotal",
    deposit: "Deposit",
    creditPayment: "Credit card payment",
    debitPayment: "Debit card payment",
    chargedWithFee: (total, fee) => `Charged ${total} (incl. ${fee} card processing fee)`,
    chargedNoFee: (total) => `Charged ${total} (no card fee)`,
    balanceDue: "Balance Due",
    totalDue: "Balance Due",
    terms: "Terms & Conditions",
    termsText: "Any remaining balance is due at delivery or pick-up.",
    thanksOrder: "Thank you for your order!",
    thanksBusiness: "Thank you for your business!",
    review: "“Small business, big thanks: your review means the world to us!”",
    smsTitle: "Get our specials by text!",
    smsText: "Get our weekend specials by text. ",
    smsScan: "Scan or visit ",
    smsOptional: "(optional).",
    demoNote: "Thanks for trying the demo — this invoice belongs to a made-up business.",
    viewOnly: (name) => `View only • ask ${name} for any changes`,
    printing: "Getting the invoice ready to print…",
  },
};
