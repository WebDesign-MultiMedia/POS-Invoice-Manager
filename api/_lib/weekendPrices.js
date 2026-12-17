// Prices for the website's weekend orders, in dollars, used only on the
// server to price a card order (api/_lib/weekendCheckout.js). The website
// never sends a price. null = not set yet: until every dish in an order
// has its price, a card order is saved like a cash one and the customer is
// told the restaurant will send the payment link.
//
// Dish names must match the website's DISHES (api/weekend-order.js in the
// website repo). Sizes: lb = per pound, media = half tray, entera = full
// tray, unit = each. Example: Carnitas: { lb: 15, media: 60, entera: 110 }.
export const WEEKEND_PRICES = {
  "Barbacoa de Chivo": { lb: null, media: null, entera: null },
  Carnitas: { lb: null, media: null, entera: null },
  "Consomé": { unit: null },
};
