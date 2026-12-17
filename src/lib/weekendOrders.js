// Weekend orders from the restaurant website (see api/_lib/weekend.js):
// how a "Pedidos" row reads, and how it fills in the order form.

// "Nuevo" (or empty) = still to do; "Orden #714" = made into order 714;
// "Cancelado" = won't be made.
export function weekendStatus(row) {
  const estado = String(row?.Estado ?? "").trim();
  const made = /^Orden #(\d+)$/.exec(estado);
  if (made) return { key: "done", orderId: made[1] };
  if (estado === "Cancelado") return { key: "cancelled" };
  return { key: "new" };
}

// Platillos is one dish per line, written by the website as
// "Carnitas: 2 lb", "Consomé: 1 media charola", "... 3 charolas enteras"
// or "Consomé: 2". Each becomes an order line in the app's "Nx Item" form.
export function weekendItemsText(platillos) {
  return String(platillos ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = /^(.+?):\s*(.+)$/.exec(line);
      if (!m) return line;
      const dish = m[1].trim();
      const amount = m[2].trim();
      let n;
      if ((n = /^(\d+)\s*lbs?$/i.exec(amount))) return `${n[1]}x ${dish} (lb)`;
      if ((n = /^(\d+)\s+medias?\s+charolas?$/i.exec(amount))) return `${n[1]}x ${dish} (half tray)`;
      if ((n = /^(\d+)\s+charolas?\s+enteras?$/i.exec(amount))) return `${n[1]}x ${dish} (full tray)`;
      if ((n = /^(\d+)$/.exec(amount))) return `${n[1]}x ${dish}`;
      return `${dish} (${amount})`;
    })
    .join("\n");
}

const pad = (n) => String(n).padStart(2, "0");

// The Saturday or Sunday the order is for: the first one on or after the
// day it was sent. Fecha is "YYYY-MM-DD HH:MM" (New York time). Returns
// "YYYY-MM-DD" (what the order form's date box takes), or "" if unknown.
export function weekendDueDate(fecha, dia) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(fecha ?? "").trim());
  const day = /^s[aá]bado/i.test(String(dia ?? "").trim()) ? 6 : /^domingo/i.test(String(dia ?? "").trim()) ? 0 : null;
  if (!m || day === null) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  while (d.getUTCDay() !== day) d.setUTCDate(d.getUTCDate() + 1);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

// "Sábado (1980 Unionport Rd)" -> { label: "Saturday", place: "1980 Unionport Rd" }
export function weekendDay(dia) {
  const text = String(dia ?? "").trim();
  const place = /\(([^)]+)\)/.exec(text)?.[1]?.trim() || "";
  const label = /^s[aá]bado/i.test(text) ? "Saturday" : /^domingo/i.test(text) ? "Sunday" : text.replace(/\s*\(.*\)\s*$/, "");
  return { label, place };
}

export const isWeekendDelivery = (row) => /entrega|domicilio|delivery/i.test(String(row?.Servicio ?? ""));

const PAY_WORDS = { Efectivo: "Cash", Zelle: "Zelle", Tarjeta: "Card" };
export const weekendPayLabel = (pago) => PAY_WORDS[String(pago ?? "").trim()] || String(pago ?? "").trim();

// The order form, filled in from a weekend order. The website doesn't ask
// for a phone (the customer sends the order by WhatsApp or text) or show
// prices, so Contact and Cost are left for staff. Payment starts as
// Pending: the customer hasn't paid yet; how they said they'll pay goes in
// the notes.
export function weekendToOrderForm(row) {
  const delivery = isWeekendDelivery(row);
  const { label, place } = weekendDay(row.Dia);
  const pays = weekendPayLabel(row.Pago);
  const notes = [
    `Weekend order ${row.Pedido || ""} from the website, sent by ${row.Enviado || "message"}.`.replace("  ", " "),
    label && `${label}${!delivery && place ? ` pick-up at ${place}` : ""}.`,
    pays && `Will pay with ${pays}.`,
    row.Notas && `Customer note: ${row.Notas}`,
  ].filter(Boolean);
  return {
    Name: String(row.Nombre ?? "").trim(),
    Contact: "",
    Address: delivery ? String(row.Direccion ?? "").trim() : place ? `Pick-up at ${place}` : "Pick-up",
    PickupDelivery: delivery ? "Delivery" : "Pick-up",
    Cost: "",
    Payment: "Pending",
    Deposit: "0",
    Items: weekendItemsText(row.Platillos),
    DueDate: weekendDueDate(row.Fecha, row.Dia),
    Notes: notes.join(" "),
  };
}

// Made-up weekend orders for demo mode: Demo Café's own dishes and
// addresses, never the restaurant's.
export const DEMO_WEEKEND_ORDERS = [
  {
    Fecha: "2026-12-17 10:12",
    Pedido: "DEMO7Q2",
    Enviado: "WhatsApp",
    Dia: "Sábado (123 Example St)",
    Servicio: "Para llevar",
    Pago: "Zelle",
    Platillos: "Pancake Stack: 2\nBreakfast Burrito: 1 media charola",
    Direccion: "",
    Nombre: "Robin Park",
    Notas: "Extra syrup please",
    Idioma: "EN",
    Estado: "Nuevo",
  },
  {
    Fecha: "2026-12-16 18:40",
    Pedido: "DEMO4K8",
    Enviado: "Texto",
    Dia: "Domingo (45 Sample Ave)",
    Servicio: "Entrega a domicilio",
    Pago: "Efectivo",
    Platillos: "Pulled Pork: 3 lb\nMac & Cheese: 1 charola entera",
    Direccion: "88 Birch Rd, Anytown",
    Nombre: "Lee Morgan",
    Notas: "",
    Idioma: "ES",
    Estado: "Nuevo",
  },
  {
    Fecha: "2026-12-12 09:05",
    Pedido: "DEMO2B5",
    Enviado: "WhatsApp",
    Dia: "Sábado (123 Example St)",
    Servicio: "Para llevar",
    Pago: "Tarjeta",
    Platillos: "Garden Salad: 2 medias charolas",
    Direccion: "",
    Nombre: "Sam Patel",
    Notas: "",
    Idioma: "EN",
    Estado: "Orden #1003",
  },
];
