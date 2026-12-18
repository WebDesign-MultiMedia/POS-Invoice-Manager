import { useState } from "react";
import Swal from "sweetalert2";
import { Link } from "react-router-dom";
import Layout, { PageHeader } from "../components/Layout.jsx";
import TiltCard from "../components/TiltCard.jsx";
import { SiteNav } from "../components/NavFab.jsx";
import { fetchAllOrders, fetchAllCardPayments } from "../api/sheetdb.js";
import ItemText from "../components/ItemText.jsx";
import { formatDate, formatLongDate, formatMoney, parseStoredDate, escapeRegex, splitItems, formatQty, toDateInput } from "../lib/format.js";
import { isWeekendOrder, orderDay, orderHoliday } from "../lib/orderOptions.js";
import { parseCardPaymentOrder } from "../lib/menu.js";
import { isDemo } from "../lib/demo.js";
import { friendlyMessage } from "../lib/errors.js";
import { ordersNewestFirst } from "../lib/recentOrder.js";
import OrderTypeTotals from "../components/OrderTypeTotals.jsx";

// Which orders the results show: all, only everyday customer orders, or
// only weekend orders (saved from the Weekend order form).
const KINDS = [
  { key: "all", label: "All" },
  { key: "customer", label: "Customer orders" },
  { key: "weekend", label: "Weekend orders" },
];
const ofKind = (orders, kind) => (kind === "all" ? orders : orders.filter((o) => isWeekendOrder(o) === (kind === "weekend")));

const SEARCH_FIELDS = {
  // The order's Id column: the number printed as Receipt # on the invoice.
  Id: { label: "Invoice #", icon: "fa-hashtag", type: "text", inputMode: "numeric", placeholder: "e.g. 1003" },
  Contact: { label: "Phone number", icon: "fa-phone", type: "text", placeholder: "e.g. 555-0100" },
  Name: { label: "Customer name", icon: "fa-user", type: "text", placeholder: "e.g. Jane Doe" },
  Address: { label: "Address", icon: "fa-location-dot", type: "text", placeholder: "e.g. 123 Main St" },
  Date: { label: "Due date", icon: "fa-calendar-days", type: "date", placeholder: "" },
  Month: { label: "Due month", icon: "fa-calendar", type: "month", placeholder: "" },
  Year: { label: "Due year", icon: "fa-calendar-week", type: "number", placeholder: "e.g. 2026" },
  // Searches the CardPayments tab instead of orders: matches the InvoiceId
  // column, which holds CP-… ids for walk-up sales and the order number for
  // invoice payments. Partial matches work, e.g. "210354".
  OrderId: { label: "Order ID", icon: "fa-receipt", type: "text", placeholder: "e.g. CP-261026-210354", source: "cardPayments" },
};

function filterOrders(data, field, query) {
  if (field === "Id") {
    // Exact match, so "100" doesn't also list 1001–1009. "#1003" works too.
    const id = query.replace(/^#/, "").trim();
    return data.filter((row) => String(row.Id ?? "").trim() === id);
  }
  if (field === "Date") {
    // Compared as YYYY-MM-DD, so "1/5/2025" and "01/05/2025" both match.
    const day = toDateInput(query);
    return data.filter((row) => toDateInput(orderDay(row)) === day);
  }
  if (field === "Month") {
    const [qYear, qMonth] = query.split("-").map(Number);
    return data.filter((row) => {
      const parsed = parseStoredDate(orderDay(row));
      return parsed && parsed.month === qMonth && parsed.year === qYear;
    });
  }
  if (field === "Year") {
    const qYear = Number(query);
    return data.filter((row) => {
      const parsed = parseStoredDate(orderDay(row));
      return parsed && parsed.year === qYear;
    });
  }
  const regex = new RegExp(escapeRegex(query), "i");
  const column = field === "OrderId" ? "InvoiceId" : field;
  return data.filter((row) => regex.test(row[column] || ""));
}

// Receipt links aren't stored in the sheet: View Receipt points at
// /api/receipt-url, which looks the receipt up from Stripe by
// PaymentIntentId and redirects — so every logged payment, old ones
// included, has a working receipt link.
export default function SearchPage() {
  const [field, setFieldName] = useState("Contact");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("idle"); // idle | loading | error
  const [results, setResults] = useState(null);
  const [errorText, setErrorText] = useState("");
  // Which sheet `results` came from, so the right card renders even if the
  // dropdown changes after a search.
  const [resultSource, setResultSource] = useState("orders");
  // Set when a totals card listed its orders, e.g. "Catering · 2026".
  const [resultsTitle, setResultsTitle] = useState("");
  const [kind, setKind] = useState("all");
  const shown = results && resultSource === "orders" ? ofKind(results, kind) : results;

  const showTypeOrders = (title, orders, { soonestFirst = false } = {}) => {
    // Latest due date first; same-day orders by order number.
    const byDate = ordersNewestFirst(orders).sort((x, y) => toDateInput(orderDay(y)).localeCompare(toDateInput(orderDay(x))));
    setResults(soonestFirst ? orders : byDate);
    setResultSource("orders");
    setResultsTitle(title);
    setStatus("idle");
    requestAnimationFrame(() => document.getElementById("searchResults")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const config = SEARCH_FIELDS[field];

  const handleFieldChange = (e) => {
    setFieldName(e.target.value);
    setQuery("");
  };

  const runSearch = async () => {
    if (status === "loading") return;
    const rawQuery = query.trim();
    if (!rawQuery) {
      Swal.fire({ title: `Enter a ${config.label.toLowerCase()}`, icon: "warning", theme: "dark", timer: 1400, showConfirmButton: false });
      return;
    }

    const effectiveQuery = field === "Date" ? formatDate(rawQuery) : rawQuery;

    setStatus("loading");
    try {
      const source = config.source || "orders";
      const data = source === "cardPayments" ? await fetchAllCardPayments() : await fetchAllOrders();
      setResults(filterOrders(data, field, effectiveQuery));
      setResultSource(source);
      setResultsTitle("");
      setStatus("idle");
    } catch (err) {
      console.error("Error fetching data:", err);
      setErrorText(friendlyMessage(err, "Couldn't load orders."));
      setStatus("error");
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") runSearch();
  };

  return (
    <Layout blobs={["bg-brand-teal w-72 h-72 -top-10 -right-10 animate-float-slow", "bg-brand-terracotta w-64 h-64 top-1/2 -left-16 animate-float"]}>
      <PageHeader title="Search Orders" subtitle="By invoice #, phone, name, address, date, month, year, or order ID" />

      <SiteNav className="mb-8" />

      <TiltCard maxDeg={3} wrapClassName="w-full max-w-lg stagger-in" className="glass-card p-5 flex flex-col sm:flex-row gap-3 sm:items-end">
        <div className="field-group w-full sm:w-36">
          <label htmlFor="searchField" className="field-label">
            <i className="fa-solid fa-filter"></i> Search by
          </label>
          <select id="searchField" className="input-3d text-center" value={field} onChange={handleFieldChange}>
            <option value="Id">Invoice #</option>
            <option value="Contact">Phone</option>
            <option value="Name">Name</option>
            <option value="Address">Address</option>
            <option value="Date">Date</option>
            <option value="Month">Month</option>
            <option value="Year">Year</option>
            <option value="OrderId">Order ID</option>
          </select>
        </div>
        <div className="flex-1 field-group">
          <label htmlFor="searchQuery" className="field-label">
            <i className={`fa-solid ${config.icon}`}></i> {config.label}
          </label>
          <input
            type={config.type}
            inputMode={config.inputMode}
            id="searchQuery"
            placeholder={config.placeholder}
            className="input-3d text-center"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
          />
        </div>
        <button id="searchBtn" className="btn-3d disabled:opacity-60" onClick={runSearch} disabled={status === "loading"} aria-busy={status === "loading"}>
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i> Search
        </button>
      </TiltCard>

      <OrderTypeTotals onShowOrders={showTypeOrders} />

      <div id="searchResults" className="w-full max-w-4xl mt-8 grid gap-4 sm:grid-cols-2 scroll-mt-4" aria-live="polite">
        {status === "idle" && resultsTitle && results !== null && (
          <div className="col-span-full flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-brand-navy">
              {resultsTitle} ({results.length})
            </h2>
            <button type="button" className="underline font-semibold text-sm text-brand-navy" onClick={() => { setResults(null); setResultsTitle(""); }}>
              Clear
            </button>
          </div>
        )}
        {status === "loading" && (
          <div className="col-span-full flex flex-col items-center gap-3 py-10 text-brand-muted/90">
            <i className="fa-solid fa-circle-notch fa-spin text-3xl text-brand-gold"></i>
            <p>Searching orders...</p>
          </div>
        )}

        {status === "error" && (
          <div role="alert" className="col-span-full flex flex-col items-center gap-3 py-10 text-center text-brand-coral">
            <i className="fa-solid fa-triangle-exclamation text-3xl" aria-hidden="true"></i>
            <p>{errorText}</p>
            <button type="button" className="btn-3d !py-2 text-sm" onClick={runSearch}>
              <i className="fa-solid fa-rotate-right" aria-hidden="true"></i> Try again
            </button>
          </div>
        )}

        {status === "idle" && results !== null && resultSource === "orders" && results.length > 0 && (
          <div className="col-span-full flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Which orders to show">
            {KINDS.map((k) => (
              <button
                key={k.key}
                type="button"
                aria-pressed={kind === k.key}
                onClick={() => setKind(k.key)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${kind === k.key ? "bg-brand-gold text-white" : "glass-panel text-brand-navydeep"}`}
              >
                {k.label} ({ofKind(results, k.key).length})
              </button>
            ))}
          </div>
        )}

        {status === "idle" && shown !== null && shown.length === 0 && (
          <div className="col-span-full flex flex-col items-center gap-2 py-10 text-brand-muted/90 stagger-in">
            <i className="fa-solid fa-folder-open text-3xl text-brand-muted/90"></i>
            <p>{resultSource === "cardPayments" ? "No matching card payments found" : "No matching orders found"}</p>
          </div>
        )}

        {status === "idle" &&
          results !== null &&
          resultSource === "cardPayments" &&
          results.map((payment, i) => (
            <TiltCard key={payment.PaymentIntentId || i} maxDeg={4} className="glass-card p-5 stagger-in" delayMs={i * 70}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-brand-navy font-semibold break-all">
                  <i className="fa-solid fa-receipt"></i> {payment.InvoiceId || "No Order ID"}
                </span>
                <span className="text-sm text-brand-muted/90 whitespace-nowrap">
                  <i className="fa-solid fa-calendar-days"></i> {formatLongDate(payment.Date)} {payment.Time}
                </span>
              </div>
              <div className="space-y-1.5 text-sm text-brand-navydeep">
                {payment.Name && (
                  <p>
                    <i className="fa-solid fa-user text-brand-gold w-5"></i> {payment.Name}
                  </p>
                )}
                {payment.Phone && (
                  <p>
                    <i className="fa-solid fa-phone text-brand-teal w-5"></i> {payment.Phone}
                  </p>
                )}
                {payment.Email && (
                  <p className="break-all">
                    <i className="fa-solid fa-envelope text-brand-teal w-5"></i> {payment.Email}
                  </p>
                )}
              </div>
              {(() => {
                const { items, note } = parseCardPaymentOrder(payment);
                if (!items.length && !note) return null;
                return (
                  <div className="mt-3 text-sm text-brand-navydeep">
                    {items.length > 0 && (
                      <>
                        <p className="text-xs uppercase tracking-widest text-brand-teal font-semibold mb-1">
                          <i className="fa-solid fa-clipboard-list"></i> Items
                        </p>
                        <ul className="divide-y divide-brand-navydeep/10">
                          {items.map((item, idx) => (
                            <li key={idx} className="flex justify-between gap-3 py-1">
                              <span>{item.label}</span>
                              <span className="whitespace-nowrap">{item.price != null ? formatMoney(item.price) : "—"}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {note && (
                      <p className="mt-2 text-brand-navydeep/80">
                        <span className="font-semibold">Note:</span> {note}
                      </p>
                    )}
                  </div>
                );
              })()}
              <div className="mt-4 pt-3 border-t border-brand-navydeep/10 text-sm space-y-1">
                <div className="flex justify-between text-brand-navydeep/80">
                  <span>Amount</span>
                  <span>{formatMoney(payment.Amount)}</span>
                </div>
                <div className="flex justify-between text-brand-navydeep/80">
                  <span>Card fee</span>
                  <span>{formatMoney(payment.Fee)}</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs uppercase tracking-wide text-brand-muted/90">
                    <i className="fa-solid fa-credit-card"></i> {payment.Card ? `${payment.Card} · ` : ""}
                    {payment.Funding === "debit" ? "Debit" : "Credit"}
                  </span>
                  <span className="text-lg font-bold text-brand-navy">{formatMoney(payment.Total)}</span>
                </div>
              </div>
              <div className="flex flex-col gap-2 mt-4">
                {/* Plain-number ids are invoice payments, so their order invoice exists. */}
                {/^\d+$/.test(payment.InvoiceId || "") && (
                  <Link
                    to={`/invoice?id=${encodeURIComponent(payment.InvoiceId)}`}
                    target="_blank"
                    rel="noopener"
                    className="btn-3d w-full justify-center !py-2 text-sm"
                  >
                    <i className="fa-solid fa-file-invoice-dollar"></i> View Invoice
                  </Link>
                )}
                {/* Demo payments were never sent to Stripe, so there's no receipt to fetch. */}
                {!isDemo() && /^pi_[A-Za-z0-9]+$/.test(payment.PaymentIntentId || "") && (
                  <a
                    href={`/api/receipt-url?pi=${encodeURIComponent(payment.PaymentIntentId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-3d w-full justify-center !py-2 text-sm"
                  >
                    <i className="fa-solid fa-receipt"></i> View Receipt
                  </a>
                )}
              </div>
            </TiltCard>
          ))}

        {status === "idle" &&
          results !== null &&
          resultSource === "orders" &&
          shown.map((order, i) => (
            <TiltCard key={order.Id ?? i} maxDeg={4} className="glass-card p-5 stagger-in" delayMs={i * 70}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-brand-navy font-semibold">
                  <i className="fa-solid fa-hashtag"></i> {order.Id ?? ""}
                </span>
                <span className="text-sm text-brand-muted/90">
                  <i className="fa-solid fa-calendar-days"></i> {orderDay(order) ? `Due ${formatLongDate(orderDay(order))}` : ""}
                </span>
              </div>
              <div className="space-y-1.5 text-sm text-brand-navydeep">
                <p>
                  <i className="fa-solid fa-user text-brand-gold w-5"></i> {order.Name ?? ""}
                </p>
                <p>
                  <i className="fa-solid fa-phone text-brand-teal w-5"></i> {order.Contact ?? ""}
                </p>
                <p>
                  <i className="fa-solid fa-location-dot text-brand-coral w-5"></i> {order.Address ?? ""}
                </p>
                <p>
                  <i className="fa-solid fa-gift text-brand-gold w-5"></i> {orderHoliday(order) ? <strong>{orderHoliday(order)}</strong> : "Regular order"}
                </p>
                {order.PickupDelivery && (
                  <p>
                    <i className="fa-solid fa-truck-fast text-brand-teal w-5"></i> {order.PickupDelivery}
                    {order.DueTime ? ` · ${order.DueTime}` : ""}
                  </p>
                )}
                {/* One line per item, quantity first, like the invoice */}
                {splitItems(order.Items).length > 0 && (
                  <div className="pt-1">
                    <p className="text-xs uppercase tracking-widest text-brand-terracotta font-semibold mb-1">
                      <i className="fa-solid fa-clipboard-list"></i> Items
                    </p>
                    <ul className="divide-y divide-brand-navydeep/10">
                      {splitItems(order.Items).map((item, idx) => (
                        <li key={idx} className="flex gap-3 py-1">
                          <span className="min-w-[2rem] shrink-0 text-right font-semibold tabular-nums whitespace-nowrap">{formatQty(item.qty)}×</span>
                          <span className="min-w-0 [overflow-wrap:anywhere]">
                            <ItemText text={item.text} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between mt-4 pt-3 border-t border-brand-navydeep/10">
                <span className="text-xs uppercase tracking-wide text-brand-muted/90">
                  <i className="fa-solid fa-wallet"></i> {order.Payment ?? ""}
                </span>
                <span className="text-lg font-bold text-brand-navy">{formatMoney(order.Cost) || order.Cost || "$0"}</span>
              </div>
              <Link
                to={`/invoice?id=${encodeURIComponent(order.Id ?? "")}`}
                target="_blank"
                rel="noopener"
                className="btn-3d w-full justify-center mt-4 !py-2 text-sm"
              >
                <i className="fa-solid fa-file-invoice-dollar"></i> Generate Invoice
              </Link>
            </TiltCard>
          ))}
      </div>
    </Layout>
  );
}
