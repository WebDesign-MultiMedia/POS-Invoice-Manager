import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Layout, { PageHeader } from "../components/Layout.jsx";
import TiltCard from "../components/TiltCard.jsx";
import { SiteNav } from "../components/NavFab.jsx";
import ZelleQrCard from "../components/ZelleQrCard.jsx";
import { deleteOrder, fetchAllOrders, restoreOrder, submitOrder, updateOrder } from "../api/sheetdb.js";
import { setWeekendStatus } from "../api/weekend.js";
import { friendlyMessage } from "../lib/errors.js";
import { formatDate, formatLongDate, formatMoney, getCurrentDateTime, splitItems, formatQty, toNumber } from "../lib/format.js";
import { PAYMENT_OPTIONS, isWeekendOrder, orderDay } from "../lib/orderOptions.js";
import { findSubmittedOrder, ordersNewestFirst } from "../lib/recentOrder.js";
import {
  BLANK_WEEKEND_FORM,
  isBlankWeekendForm,
  nextWeekday,
  orderToWeekendForm,
  qtyKey,
  readWeekendDraft,
  weekdayOf,
  weekendFormItems,
  weekendFormMissing,
  weekendFormToOrder,
  weekendMenu,
  writeWeekendDraft,
} from "../lib/weekendForm.js";

// The Weekend order form: its own form for Saturday/Sunday orders, apart
// from the everyday customer order form. "Make order & invoice" on the
// Weekend orders page opens it filled in from the website's order; staff
// can also start one here for a weekend order taken by phone. Orders save
// to the Orders tab with a "Weekend - …" type, so invoices and payments
// work like any other order, and they're listed here, not under the
// customer order form.

const ALERT = { theme: "dark", confirmButtonColor: "#2563eb" };
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function fieldClass(bad) {
  return `input-3d text-center ${bad ? "field-error" : ""}`;
}

export default function WeekendOrderFormPage() {
  const navigate = useNavigate();
  const menu = useMemo(() => weekendMenu(), []);
  const [initial] = useState(readWeekendDraft);
  const [form, setForm] = useState(initial?.form || BLANK_WEEKEND_FORM);
  const [code, setCode] = useState(initial?.code || null);
  const [editing, setEditing] = useState(null);
  const [missing, setMissing] = useState([]);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const formRef = useRef(null);
  const [saved, setSaved] = useState({ orders: [], loading: true, error: false });

  useEffect(() => {
    let live = true;
    fetchAllOrders()
      .then((rows) => live && setSaved({ orders: ordersNewestFirst(rows).filter(isWeekendOrder), loading: false, error: false }))
      .catch((err) => {
        console.error("Couldn't load weekend orders:", err);
        if (live) setSaved({ orders: [], loading: false, error: true });
      });
    return () => {
      live = false;
    };
  }, []);

  // The new-order draft is kept while a saved order is being edited.
  useEffect(() => {
    if (editing) return;
    writeWeekendDraft(form, code);
    if (isBlankWeekendForm(form)) setCode(null);
  }, [form, code, editing]);

  const { items, total } = weekendFormItems(form, menu);
  const bad = (name) => missing.includes(name);
  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));
  const setQty = (key, n) => setForm((f) => ({ ...f, Qty: { ...f.Qty, [key]: Math.max(0, n) } }));

  const reset = () => {
    setForm(BLANK_WEEKEND_FORM);
    setCode(null);
    setMissing([]);
  };

  const startEdit = (order) => {
    setEditing(order);
    setForm(orderToWeekendForm(order, menu));
    setMissing([]);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const stopEdit = () => {
    const draft = readWeekendDraft();
    setEditing(null);
    setForm(draft?.form || BLANK_WEEKEND_FORM);
    setCode(draft?.code || null);
    setMissing([]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    const gaps = weekendFormMissing(form, menu);
    setMissing(gaps);
    if (gaps.length) {
      Swal.fire({ ...ALERT, title: "Fill in the blanks", text: gaps.includes("Items") ? "Add at least one dish." : "", icon: "error", timer: 1400, showConfirmButton: false });
      return;
    }
    const data = weekendFormToOrder(form, menu);
    if (!data.DueTime && !editing?.DueTime) delete data.DueTime;

    savingRef.current = true;
    setSaving(true);
    try {
      if (editing) {
        await updateOrder(editing.Id, data);
        const updated = { ...editing, ...data };
        setSaved((s) => ({ ...s, orders: s.orders.map((o) => (String(o.Id) === String(updated.Id) ? updated : o)) }));
        stopEdit();
        Swal.fire({ ...ALERT, title: `Order #${updated.Id} updated`, icon: "success", timer: 1500, showConfirmButton: false });
        return;
      }
      const { date, time } = getCurrentDateTime();
      const row = { ...data, Date: date, Time: time, Deposit: "0", DepositDue: "" };
      const created = await submitOrder(row);
      let order = created?.id ? { ...row, Id: String(created.id) } : null;
      if (!order) {
        try {
          order = findSubmittedOrder(await fetchAllOrders(), row);
        } catch (err) {
          console.error("Couldn't look up the saved order:", err);
        }
      }
      if (code && order) {
        // The order is saved either way; if this fails the website order
        // just stays "new" on the Weekend orders page.
        setWeekendStatus(code, `Orden #${order.Id}`).catch((err) => console.error("Couldn't mark the weekend order:", err));
      }
      reset();
      if (!order) {
        Swal.fire({ ...ALERT, title: "Weekend order saved", icon: "success", timer: 1500, showConfirmButton: false });
        return;
      }
      setSaved((s) => ({ ...s, orders: [order, ...s.orders.filter((o) => String(o.Id) !== String(order.Id))] }));
      const { isConfirmed } = await Swal.fire({
        ...ALERT,
        title: "Weekend order saved",
        text: `Order #${order.Id} for ${order.Name} is saved.`,
        icon: "success",
        confirmButtonText: '<i class="fa-solid fa-file-invoice-dollar"></i> View invoice',
        showCancelButton: true,
        cancelButtonText: "New weekend order",
      });
      if (isConfirmed) navigate(`/invoice?id=${encodeURIComponent(order.Id)}`);
    } catch (err) {
      console.error("Weekend order save failed:", err);
      const gone = editing && err?.status === 404;
      if (gone) setSaved((s) => ({ ...s, orders: s.orders.filter((o) => String(o.Id) !== String(editing.Id)) }));
      Swal.fire({
        ...ALERT,
        title: editing ? "Changes not saved" : "Order not saved",
        text: gone ? `Order #${editing.Id} isn't in the sheet any more.` : `${friendlyMessage(err, "Couldn't save the order.")} Everything you typed is still here, so press Save again.`,
        icon: "error",
      });
      if (gone) stopEdit();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = async (order) => {
    const { isConfirmed } = await Swal.fire({
      ...ALERT,
      title: `Delete order #${order.Id}?`,
      text: `${order.Name || "This order"} will be hidden from the app. You can bring it back with Undo, or from Recently deleted on the order form.`,
      icon: "warning",
      confirmButtonText: '<i class="fa-solid fa-trash"></i> Delete',
      confirmButtonColor: "#dc2626",
      showCancelButton: true,
      cancelButtonText: "Keep it",
      focusCancel: true,
    });
    if (!isConfirmed) return;
    try {
      await deleteOrder(order.Id);
    } catch (err) {
      if (err?.status !== 404) {
        Swal.fire({ ...ALERT, title: "Order not deleted", text: friendlyMessage(err, "Couldn't delete the order."), icon: "error" });
        return;
      }
    }
    setSaved((s) => ({ ...s, orders: s.orders.filter((o) => String(o.Id) !== String(order.Id)) }));
    if (editing && String(editing.Id) === String(order.Id)) stopEdit();
    const { isConfirmed: undo } = await Swal.fire({
      ...ALERT,
      title: `Order #${order.Id} deleted`,
      icon: "success",
      confirmButtonText: '<i class="fa-solid fa-rotate-left"></i> Undo',
      showCancelButton: true,
      cancelButtonText: "OK",
    });
    if (!undo) return;
    try {
      await restoreOrder(order.Id);
      setSaved((s) => ({ ...s, orders: ordersNewestFirst([order, ...s.orders]) }));
    } catch (err) {
      Swal.fire({ ...ALERT, title: "Order not restored", text: friendlyMessage(err, "Couldn't restore the order."), icon: "error" });
    }
  };

  const day = weekdayOf(form.DueDate);
  const notWeekend = day !== null && day !== 0 && day !== 6;
  const sat = nextWeekday(6);
  const sun = nextWeekday(0);
  const zelleAmount = toNumber(form.Cost);

  return (
    <Layout blobs={["bg-brand-gold w-72 h-72 -top-10 -left-10 animate-float-slow", "bg-brand-pink w-80 h-80 top-1/2 -right-16 animate-float"]}>
      <PageHeader title="Weekend order form" subtitle="Saturday & Sunday orders • kept apart from customer orders" />
      <SiteNav className="mb-6" />

      <div className="w-full max-w-3xl mb-4 flex justify-center">
        <Link to="/weekend" className="underline font-semibold text-sm text-brand-navy">
          <i className="fa-solid fa-arrow-left" aria-hidden="true"></i> Weekend orders from the website
        </Link>
      </div>

      <div ref={formRef} className="w-full max-w-3xl scroll-mt-4">
        <TiltCard maxDeg={3} as="form" wrapClassName="w-full" className={`glass-card p-6 sm:p-10 stagger-in ${editing ? "ring-2 ring-brand-gold" : ""}`} onSubmit={handleSubmit}>
          <div className="flex items-center gap-2 mb-6 justify-center">
            <i className={`fa-solid ${editing ? "fa-pen-to-square" : "fa-calendar-week"} text-brand-gold text-xl`} aria-hidden="true"></i>
            <h2 className="text-xl sm:text-2xl font-semibold text-brand-navy">{editing ? `Edit Weekend Order #${editing.Id}` : "Weekend Order"}</h2>
          </div>

          {!editing && (code || !isBlankWeekendForm(form)) && (
            <p role="status" className="glass-panel p-3 mb-5 text-sm text-center">
              <i className={`fa-solid ${code ? "fa-globe" : "fa-clock-rotate-left"}`} aria-hidden="true"></i>{" "}
              {code ? `Filled in from website order #${code}. Check it, add the phone and price, then save.` : "Your unsaved weekend order."}{" "}
              <button type="button" className="underline font-semibold" onClick={reset}>
                Start over
              </button>
            </p>
          )}

          <div className="grid sm:grid-cols-2 gap-4 mb-5">
            <div className="field-group">
              <label htmlFor="wName" className="field-label">
                <i className="fa-solid fa-user" aria-hidden="true"></i> Name
              </label>
              <input id="wName" type="text" placeholder="Customer name" className={fieldClass(bad("Name"))} value={form.Name} onChange={set("Name")} />
            </div>
            <div className="field-group">
              <label htmlFor="wContact" className="field-label">
                <i className="fa-solid fa-phone" aria-hidden="true"></i> Phone
              </label>
              <input id="wContact" type="tel" placeholder="Customer phone" className={fieldClass(bad("Contact"))} value={form.Contact} onChange={set("Contact")} />
            </div>
          </div>

          {/* The day: its own full-width row (native date inputs overflow
              side by side on phones), with quick picks for this weekend. */}
          <div className="field-group mb-5">
            <label htmlFor="wDueDate" className="field-label">
              <i className="fa-solid fa-calendar-days" aria-hidden="true"></i> Day
            </label>
            <div className="grid grid-cols-2 gap-2 mb-2">
              {[
                [sat, "Saturday"],
                [sun, "Sunday"],
              ].map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, DueDate: value }))}
                  aria-pressed={form.DueDate === value}
                  className={`rounded-full px-3 py-2 text-sm font-semibold transition-colors ${form.DueDate === value ? "bg-brand-gold text-white" : "glass-panel text-brand-navydeep"}`}
                >
                  {label}, {formatLongDate(formatDate(value)).replace(/, \d{4}$/, "")}
                </button>
              ))}
            </div>
            <input id="wDueDate" type="date" className={`input-3d w-full ${bad("DueDate") ? "field-error" : ""}`} value={form.DueDate} onChange={set("DueDate")} />
            {form.DueDate && (
              <p className={`mt-1 text-sm text-center font-semibold ${notWeekend ? "text-brand-error" : "text-brand-navy"}`}>
                {DAY_NAMES[day]}, {formatLongDate(formatDate(form.DueDate))}
                {notWeekend ? " (not a weekend day)" : ""}
              </p>
            )}
          </div>

          <div className="field-group mb-5">
            <span className="field-label">
              <i className="fa-solid fa-truck-fast" aria-hidden="true"></i> Pick-up or delivery
            </span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Pick-up or delivery">
              {[
                ["Pick-up", "fa-bag-shopping"],
                ["Delivery", "fa-truck"],
              ].map(([value, icon]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, Service: value }))}
                  aria-pressed={form.Service === value}
                  className={`rounded-full px-3 py-2 text-sm font-semibold transition-colors ${form.Service === value ? "bg-brand-gold text-white" : "glass-panel text-brand-navydeep"}`}
                >
                  <i className={`fa-solid ${icon}`} aria-hidden="true"></i> {value}
                </button>
              ))}
            </div>
          </div>

          {form.Service === "Delivery" ? (
            <div className="field-group mb-5">
              <label htmlFor="wAddress" className="field-label">
                <i className="fa-solid fa-location-dot" aria-hidden="true"></i> Delivery address
              </label>
              <input id="wAddress" type="text" placeholder="Where to deliver" className={fieldClass(bad("Address"))} value={form.Address} onChange={set("Address")} />
            </div>
          ) : (
            <div className="field-group mb-5">
              <label htmlFor="wPlace" className="field-label">
                <i className="fa-solid fa-location-dot" aria-hidden="true"></i> Pick-up place <span className="normal-case text-brand-muted/90">(optional)</span>
              </label>
              <input id="wPlace" type="text" placeholder="Where they pick it up" className="input-3d text-center" value={form.Place} onChange={set("Place")} />
            </div>
          )}

          <div className="field-group mb-5">
            <span className={`field-label ${bad("Items") ? "text-brand-error" : ""}`}>
              <i className="fa-solid fa-utensils" aria-hidden="true"></i> Dishes
            </span>
            <ul className={`glass-panel divide-y divide-brand-navydeep/10 px-3 sm:px-4 ${bad("Items") ? "ring-2 ring-brand-error" : ""}`}>
              {menu.map(({ dish, units }) => (
                <li key={dish} className="py-3 flex flex-col gap-2">
                  <p className="font-semibold text-brand-navy">{dish}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {units.map(({ key, label, price }) => {
                      const k = qtyKey(dish, key);
                      const n = Number(form.Qty[k]) || 0;
                      return (
                        <div key={key} className={`flex items-center justify-between gap-2 rounded-xl px-2 py-1 ${n ? "bg-brand-gold/20" : "bg-brand-navydeep/5"}`}>
                          <span className="text-sm text-brand-navydeep">
                            {label}
                            {price ? <span className="text-brand-muted/90"> · {formatMoney(price)}</span> : null}
                          </span>
                          <span className="flex items-center gap-1">
                            <button type="button" className="w-9 h-9 rounded-full glass-panel font-bold disabled:opacity-40" onClick={() => setQty(k, n - 1)} disabled={!n} aria-label={`One less ${dish} ${label}`}>
                              −
                            </button>
                            <span className="w-7 text-center font-semibold tabular-nums" aria-live="polite">
                              {n}
                            </span>
                            <button type="button" className="w-9 h-9 rounded-full glass-panel font-bold" onClick={() => setQty(k, n + 1)} aria-label={`One more ${dish} ${label}`}>
                              +
                            </button>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="field-group mb-5">
            <label htmlFor="wExtra" className="field-label">
              <i className="fa-solid fa-clipboard-list" aria-hidden="true"></i> Other items <span className="normal-case text-brand-muted/90">(optional)</span>
            </label>
            <textarea id="wExtra" rows="2" placeholder={"Anything not listed above, one per line\ne.g. 2x Tortillas"} className="input-3d resize-none" value={form.Extra} onChange={set("Extra")}></textarea>
          </div>

          {items && (
            <div className="glass-panel p-3 mb-5 text-sm">
              <p className="field-label !mb-1">
                <i className="fa-solid fa-receipt" aria-hidden="true"></i> On the invoice
              </p>
              <ul className="divide-y divide-brand-navydeep/10">
                {splitItems(items).map((item, idx) => (
                  <li key={idx} className="flex gap-3 py-1">
                    <span className="min-w-[2rem] shrink-0 text-right font-semibold tabular-nums">{formatQty(item.qty)}×</span>
                    <span className="min-w-0 [overflow-wrap:anywhere]">{item.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 mb-2">
            <div className="field-group">
              <label htmlFor="wCost" className="field-label">
                <i className="fa-solid fa-dollar-sign" aria-hidden="true"></i> Cost
              </label>
              <input id="wCost" type="text" inputMode="decimal" placeholder="Total" className={fieldClass(bad("Cost"))} value={form.Cost} onChange={set("Cost")} />
            </div>
            <div className="field-group">
              <label htmlFor="wPayment" className="field-label">
                <i className="fa-solid fa-wallet" aria-hidden="true"></i> Payment
              </label>
              <select id="wPayment" className={fieldClass(bad("Payment"))} value={form.Payment} onChange={set("Payment")}>
                {(PAYMENT_OPTIONS.includes(form.Payment) || !form.Payment ? PAYMENT_OPTIONS : [...PAYMENT_OPTIONS, form.Payment]).map((v) => (
                  <option key={v} value={v}>
                    {v === "Pending" ? "Not paid yet" : v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {total && toNumber(form.Cost) !== toNumber(total) && (
            <p className="mb-5 text-sm text-center">
              The dishes add up to <strong>{formatMoney(Number(total))}</strong>.{" "}
              <button type="button" className="underline font-semibold" onClick={() => setForm((f) => ({ ...f, Cost: total }))}>
                Use it
              </button>
            </p>
          )}
          {!total && items && <p className="mb-5 text-xs text-center text-brand-muted/90">Type the total: not every dish has a price yet.</p>}

          {form.Payment === "Zelle" && zelleAmount > 0 && <ZelleQrCard amount={zelleAmount} className="mb-5 mx-auto w-full max-w-sm" />}
          {form.Payment === "Card" && (
            <p className="glass-panel p-3 mb-5 text-sm text-center">
              <i className="fa-solid fa-credit-card" aria-hidden="true"></i> Paying by card? Save the order, then charge it on Pay with Card or send the pay link from there.
            </p>
          )}

          <div className="field-group mb-5 mt-3">
            <label htmlFor="wDueTime" className="field-label">
              <i className="fa-solid fa-clock" aria-hidden="true"></i> Ready by <span className="normal-case text-brand-muted/90">(optional)</span>
            </label>
            <input id="wDueTime" type="time" className="input-3d w-full" value={form.DueTime} onChange={set("DueTime")} />
          </div>

          <div className="field-group mb-8">
            <label htmlFor="wNotes" className="field-label">
              <i className="fa-solid fa-note-sticky" aria-hidden="true"></i> Notes <span className="normal-case text-brand-muted/90">(optional)</span>
            </label>
            <textarea id="wNotes" rows="2" placeholder="Anything else about this order" className="input-3d resize-none" value={form.Notes} onChange={set("Notes")}></textarea>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            {editing && (
              <button type="button" className="btn-3d !bg-none !bg-transparent border border-brand-navy/40 text-brand-navy" onClick={stopEdit} disabled={saving}>
                <i className="fa-solid fa-xmark" aria-hidden="true"></i> Cancel
              </button>
            )}
            <button type="submit" className="btn-3d disabled:opacity-60" disabled={saving} aria-busy={saving}>
              <i className={`fa-solid ${saving ? "fa-spinner fa-spin" : editing ? "fa-floppy-disk" : "fa-paper-plane"}`} aria-hidden="true"></i>{" "}
              {saving ? "Saving…" : editing ? "Save changes" : "Save weekend order"}
            </button>
          </div>
        </TiltCard>
      </div>

      <SavedWeekendOrders {...saved} editingId={editing?.Id} onEdit={startEdit} onDelete={handleDelete} />
    </Layout>
  );
}

const PAGE = 5;

// Weekend orders already saved, newest first: invoice, edit, delete.
function SavedWeekendOrders({ orders, loading, error, editingId, onEdit, onDelete }) {
  const [shown, setShown] = useState(PAGE);
  if (loading || (!error && !orders.length)) return null;
  return (
    <section className="glass-card w-full max-w-3xl mt-8 p-5 sm:p-6 stagger-in" aria-label="Saved weekend orders">
      <h2 className="field-label !mb-3 justify-center">
        <i className="fa-solid fa-calendar-week" aria-hidden="true"></i> Saved weekend orders
      </h2>
      {error ? (
        <p className="text-center text-sm text-brand-navydeep/80">Couldn&apos;t load the saved weekend orders. They&apos;ll show next time the page opens.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-brand-navydeep/15">
          {orders.slice(0, shown).map((order) => {
            const isEditing = String(order.Id) === String(editingId);
            return (
              <li key={order.Id} className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between py-3 first:pt-0 last:pb-0">
                <div className="text-center sm:text-left min-w-0">
                  <p className="font-semibold text-brand-navy truncate">
                    #{order.Id} · {order.Name || "No name"}
                  </p>
                  <p className="text-sm text-brand-navydeep/80">
                    {orderDay(order) ? `For ${formatLongDate(orderDay(order))}` : "No day"}
                    {` · ${/deliver/i.test(order.PickupDelivery) ? "Delivery" : "Pick-up"}`}
                    {order.Cost !== undefined && order.Cost !== "" ? ` · ${formatMoney(toNumber(order.Cost))}` : ""}
                    {/^pending$/i.test(String(order.Payment || "")) ? " · not paid yet" : order.Payment ? ` · ${order.Payment}` : ""}
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2 w-full sm:flex sm:w-auto shrink-0 self-center [&>*]:justify-center">
                  <Link to={`/invoice?id=${encodeURIComponent(order.Id)}`} className="btn-3d !py-2 !px-2 sm:!px-4 text-sm">
                    <i className="fa-solid fa-file-invoice-dollar" aria-hidden="true"></i> Invoice
                  </Link>
                  <button
                    type="button"
                    className="btn-3d !py-2 !px-2 sm:!px-4 text-sm !bg-none !bg-transparent border border-brand-navy/40 text-brand-navy disabled:opacity-60"
                    onClick={() => onEdit(order)}
                    disabled={isEditing}
                    aria-label={`Edit order #${order.Id}`}
                  >
                    <i className="fa-solid fa-pen" aria-hidden="true"></i> {isEditing ? "Editing" : "Edit"}
                  </button>
                  <button
                    type="button"
                    className="btn-3d !py-2 !px-2 sm:!px-4 text-sm !bg-none !bg-transparent border border-brand-error/60 text-brand-error"
                    onClick={() => onDelete(order)}
                    aria-label={`Delete order #${order.Id}`}
                  >
                    <i className="fa-solid fa-trash" aria-hidden="true"></i> Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {orders.length > shown && (
        <div className="flex justify-center mt-4">
          <button type="button" className="underline font-semibold text-sm text-brand-navy" onClick={() => setShown((n) => n + PAGE * 2)}>
            Show more ({orders.length - shown} older)
          </button>
        </div>
      )}
    </section>
  );
}
