import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Layout, { PageHeader } from "../components/Layout.jsx";
import { SiteNav } from "../components/NavFab.jsx";
import { fetchWeekendOrders, setWeekendStatus } from "../api/weekend.js";
import { friendlyMessage } from "../lib/errors.js";
import { isWeekendDelivery, weekendDay, weekendDueDate, weekendItemsText, weekendPayLabel, weekendStatus } from "../lib/weekendOrders.js";
import { readWeekendDraft, weekendRowToForm, writeWeekendDraft } from "../lib/weekendForm.js";
import { formatLongDate, splitItems, formatQty } from "../lib/format.js";

// Weekend orders sent from the restaurant website (the "Pedidos" tab of
// its own sheet, see api/_lib/weekend.js). The restaurant owner's login
// only. "Make order" opens the Weekend order form (WeekendOrderFormPage,
// separate from the customer order form) filled in from it; saving that
// order marks this one "Orden #<id>", and from then on it has an invoice
// and can be paid like any other order.

const TABS = [
  { key: "new", label: "New", icon: "fa-bell" },
  { key: "done", label: "Made into orders", icon: "fa-file-invoice-dollar" },
  { key: "cancelled", label: "Cancelled", icon: "fa-ban" },
];

const ALERT = { theme: "dark", confirmButtonColor: "#2563eb" };

// "2026-12-17 10:12" -> "Dec 17, 10:12 AM"
function sentAt(fecha) {
  const m = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})/.exec(String(fecha || ""));
  if (!m) return fecha || "";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export default function WeekendOrdersPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("new");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setOrders(await fetchWeekendOrders());
    } catch (err) {
      setError(friendlyMessage(err, "Couldn't load the weekend orders."));
      setOrders((o) => o || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (row, estado) => {
    setBusy(row.Pedido);
    try {
      await setWeekendStatus(row.Pedido, estado);
      setOrders((list) => list.map((r) => (r.Pedido === row.Pedido ? { ...r, Estado: estado } : r)));
    } catch (err) {
      Swal.fire({ ...ALERT, title: "Not saved", text: friendlyMessage(err, "Couldn't change the weekend order."), icon: "error" });
    } finally {
      setBusy("");
    }
  };

  const makeOrder = async (row) => {
    if (readWeekendDraft()) {
      const { isConfirmed } = await Swal.fire({
        ...ALERT,
        title: "Replace the order you started?",
        text: "The weekend order form has an order that isn't saved yet. Making this one replaces it.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Replace it",
      });
      if (!isConfirmed) return;
    }
    writeWeekendDraft(weekendRowToForm(row), row.Pedido || null);
    navigate("/weekend/new");
  };

  const counts = Object.fromEntries(TABS.map((t) => [t.key, (orders || []).filter((r) => weekendStatus(r).key === t.key).length]));
  const shown = (orders || []).filter((r) => weekendStatus(r).key === tab);

  return (
    <Layout blobs={["bg-brand-gold w-72 h-72 -top-10 -left-10 animate-float-slow", "bg-brand-pink w-80 h-80 top-1/2 -right-16 animate-float"]}>
      <PageHeader title="Weekend orders" subtitle="Sent from the website • Saturday & Sunday" />
      <SiteNav className="mb-8" />

      <div className="w-full max-w-3xl flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-center gap-2" role="tablist" aria-label="Weekend order lists">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-full px-4 py-2 text-sm font-semibold flex items-center gap-2 transition-colors ${tab === t.key ? "bg-brand-gold text-white" : "glass-panel text-brand-navydeep"}`}
            >
              <i className={`fa-solid ${t.icon}`} aria-hidden="true"></i> {t.label}
              {orders && <span className="tabular-nums opacity-80">({counts[t.key]})</span>}
            </button>
          ))}
          <Link to="/weekend/new" className="btn-3d !py-2 !px-4 text-sm">
            <i className="fa-solid fa-calendar-plus" aria-hidden="true"></i> Weekend order form
          </Link>
          <button type="button" className="btn-3d !py-2 !px-4 text-sm" onClick={() => { setOrders(null); load(); }} aria-label="Check for new weekend orders">
            <i className="fa-solid fa-arrows-rotate" aria-hidden="true"></i> Refresh
          </button>
        </div>

        {error && (
          <p role="alert" className="glass-panel p-4 text-center font-semibold text-brand-error">
            <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i> {error}
          </p>
        )}

        {orders === null && (
          <p className="glass-panel p-6 text-center text-brand-navydeep/80">
            <i className="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Loading weekend orders…
          </p>
        )}

        {orders && shown.length === 0 && !error && (
          <p className="glass-panel p-6 text-center text-brand-navydeep/80">
            {tab === "new" ? "No new weekend orders right now." : tab === "done" ? "No weekend orders made into orders yet." : "No cancelled weekend orders."}
          </p>
        )}

        {shown.map((row, i) => (
          <WeekendCard key={row.Pedido || `${row.Fecha}-${i}`} row={row} busy={busy === row.Pedido} onMake={() => makeOrder(row)} onStatus={(estado) => setStatus(row, estado)} />
        ))}
      </div>
    </Layout>
  );
}

function WeekendCard({ row, busy, onMake, onStatus }) {
  const status = weekendStatus(row);
  const { label, place } = weekendDay(row.Dia);
  const delivery = isWeekendDelivery(row);
  const due = weekendDueDate(row.Fecha, row.Dia);
  const items = splitItems(weekendItemsText(row.Platillos));
  const canMark = Boolean(row.Pedido);

  return (
    <article className="glass-panel p-4 sm:p-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-brand-navy truncate">{row.Nombre || "No name"}</h2>
          <p className="text-sm text-brand-navydeep/80">
            {row.Pedido ? `#${row.Pedido} · ` : ""}Sent {sentAt(row.Fecha)}
            {row.Enviado ? ` by ${row.Enviado === "Texto" ? "text" : row.Enviado}` : ""}
          </p>
        </div>
        {status.key === "done" && (
          <span className="rounded-full bg-brand-teal/15 text-brand-teal px-3 py-1 text-xs font-bold">
            <i className="fa-solid fa-check" aria-hidden="true"></i> Order #{status.orderId}
          </span>
        )}
        {status.key === "cancelled" && <span className="rounded-full bg-brand-error/15 text-brand-error px-3 py-1 text-xs font-bold">Cancelled</span>}
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        <span className="rounded-full bg-brand-gold/20 px-3 py-1 font-semibold text-brand-navydeep">
          <i className="fa-solid fa-calendar-day" aria-hidden="true"></i> {label}
          {due ? `, ${formatLongDate(`${due.slice(5, 7)}/${due.slice(8, 10)}/${due.slice(0, 4)}`)}` : ""}
        </span>
        <span className="rounded-full bg-brand-navydeep/10 px-3 py-1 font-semibold text-brand-navydeep">
          <i className={`fa-solid ${delivery ? "fa-truck" : "fa-bag-shopping"}`} aria-hidden="true"></i> {delivery ? "Delivery" : `Pick-up${place ? ` · ${place}` : ""}`}
        </span>
        {row.Pago && (
          <span className="rounded-full bg-brand-navydeep/10 px-3 py-1 font-semibold text-brand-navydeep">
            <i className="fa-solid fa-wallet" aria-hidden="true"></i> Will pay: {weekendPayLabel(row.Pago)}
          </span>
        )}
      </div>

      <ul className="divide-y divide-brand-navydeep/10 text-sm">
        {items.map((item, idx) => (
          <li key={idx} className="flex gap-3 py-1">
            <span className="min-w-[2rem] shrink-0 text-right font-semibold tabular-nums">{formatQty(item.qty)}×</span>
            <span className="min-w-0 [overflow-wrap:anywhere]">{item.text}</span>
          </li>
        ))}
      </ul>

      {delivery && row.Direccion && (
        <p className="text-sm">
          <i className="fa-solid fa-location-dot text-brand-teal" aria-hidden="true"></i> {row.Direccion}
        </p>
      )}
      {row.Telefono && (
        <p className="text-sm">
          <i className="fa-solid fa-phone text-brand-teal" aria-hidden="true"></i> <a href={`tel:${row.Telefono.replace(/[^\d+]/g, "")}`} className="underline">{row.Telefono}</a>
        </p>
      )}
      {row.Notas && (
        <p className="text-sm whitespace-pre-line">
          <i className="fa-solid fa-note-sticky text-brand-gold" aria-hidden="true"></i> {row.Notas}
        </p>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        {status.key === "new" && (
          <>
            <button type="button" className="btn-3d !py-2 !px-4 text-sm" onClick={onMake} disabled={busy}>
              <i className="fa-solid fa-file-circle-plus" aria-hidden="true"></i> Make order &amp; invoice
            </button>
            {canMark && (
              <button type="button" className="rounded-full glass-panel px-4 py-2 text-sm font-semibold text-brand-error" onClick={() => onStatus("Cancelado")} disabled={busy}>
                <i className="fa-solid fa-ban" aria-hidden="true"></i> Cancel
              </button>
            )}
          </>
        )}
        {status.key === "done" && (
          <>
            <Link className="btn-3d !py-2 !px-4 text-sm" to={`/invoice?id=${encodeURIComponent(status.orderId)}`}>
              <i className="fa-solid fa-file-invoice-dollar" aria-hidden="true"></i> View invoice
            </Link>
            <Link className="btn-3d !py-2 !px-4 text-sm" to={`/pay?id=${encodeURIComponent(status.orderId)}`}>
              <i className="fa-solid fa-credit-card" aria-hidden="true"></i> Take payment
            </Link>
          </>
        )}
        {status.key === "cancelled" && canMark && (
          <button type="button" className="rounded-full glass-panel px-4 py-2 text-sm font-semibold text-brand-navydeep" onClick={() => onStatus("Nuevo")} disabled={busy}>
            <i className="fa-solid fa-rotate-left" aria-hidden="true"></i> Back to new
          </button>
        )}
      </div>
    </article>
  );
}
