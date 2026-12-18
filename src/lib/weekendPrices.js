// Prices for the website's weekend orders, in dollars: the server prices a
// card order with them (api/_lib/weekendCheckout.js, through
// api/_lib/weekendPrices.js), and the Weekend order form lists these dishes
// and adds up their prices. The website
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

// Demo mode's weekend menu: Demo Café's own made-up dishes and prices,
// never the restaurant's.
export const DEMO_WEEKEND_PRICES = {
  "Pancake Stack": { unit: 9 },
  "Breakfast Burrito": { unit: 8, media: 45, entera: 85 },
  "Pulled Pork": { lb: 14, media: 55, entera: 100 },
  "Mac & Cheese": { media: 35, entera: 65 },
  "Garden Salad": { media: 25, entera: 45 },
};
