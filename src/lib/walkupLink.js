// Pay with Card → Charge Amount → QR pay: the walk-up pay page's link.
// The server signs it (action "walkup-link" in api/create-payment-intent.js)
// over the order id, amount in cents, expiry, name and note.

export function walkupUrl({ id, amt, exp, name = "", note = "", token }, origin = window.location.origin) {
  const q = new URLSearchParams({ share: "1", walkup: "1", id, amt: String(amt), exp: String(exp) });
  if (name) q.set("n", name);
  if (note) q.set("note", note);
  q.set("token", token);
  return `${origin}/pay?${q.toString()}`;
}

// The link's fields from the page's address, or null if it's not one.
export function readWalkupLink(params) {
  const id = params.get("id") || "";
  const amt = Number(params.get("amt"));
  const exp = Number(params.get("exp"));
  const token = params.get("token") || "";
  if (!/^CP-\d{6}-\d{6}$/.test(id) || !Number.isInteger(amt) || amt < 50 || !Number.isFinite(exp) || !token) return null;
  return { id, amt, exp, name: params.get("n") || "", note: params.get("note") || "", token };
}
