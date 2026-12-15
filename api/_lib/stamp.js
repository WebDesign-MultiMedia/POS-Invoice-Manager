// When something happened, as the sheet writes it: "11/18/2026" and
// "4:26 PM" in the restaurant's time zone (ORDER_TIME_ZONE, default New York).
export const ORDER_TIME_ZONE = process.env.ORDER_TIME_ZONE || "America/New_York";

export function orderStamp(now = new Date(), timeZone = ORDER_TIME_ZONE) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "numeric", minute: "2-digit", hour12: true })
      .formatToParts(now)
      .map((p) => [p.type, p.value])
  );
  return { Date: `${parts.month}/${parts.day}/${parts.year}`, Time: `${parts.hour}:${parts.minute} ${parts.dayPeriod.toUpperCase()}` };
}
