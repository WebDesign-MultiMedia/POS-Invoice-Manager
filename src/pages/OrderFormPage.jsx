import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Layout, { PageHeader } from "../components/Layout.jsx";
import TiltCard from "../components/TiltCard.jsx";
import { SiteNav } from "../components/NavFab.jsx";
import { deleteOrder, fetchAllOrders, fetchDeletedOrders, restoreOrder, submitOrder, updateOrder } from "../api/sheetdb.js";
import { getCurrentDateTime, getTotalQuantity, formatQty, formatDate, formatLongDate, formatMoney, time12Hour, toDateInput, toNumber, toTimeInput } from "../lib/format.js";
import { HOLIDAY_OPTIONS, ORDER_TYPES, PAYMENT_OPTIONS, REGULAR_ORDER, isCatering, isSetupCatering, isWeekendOrder, orderDay, orderHoliday } from "../lib/orderOptions.js";
import { findSubmittedOrder, ordersNewestFirst } from "../lib/recentOrder.js";
import { getBrand } from "../lib/brand.js";
import { costWithFee, deliveryFee, itemsCost } from "../lib/totals.js";
import { useAuth } from "../lib/auth.jsx";
import ZelleQrCard from "../components/ZelleQrCard.jsx";
import { readDraft, writeDraft, readDraftSource, readDraftWeekend, isBlankForm } from "../lib/orderDraft.js";
import { setWeekendStatus } from "../api/weekend.js";
import { friendlyMessage } from "../lib/errors.js";

const INITIAL_FORM = {
  Name: "",
  Contact: "",
  Address: "",
  PickupDelivery: "",
  Holiday: REGULAR_ORDER,
  Cost: "",
  Payment: "",
  Deposit: "0",
  DepositDue: "",
  DeliveryFee: "",
  Items: "",
  DueDate: "",
  DueTime: "",
  Notes: "",
};

const ALERT_BASE = {
  showDenyButton: false,
  showConfirmButton: false,
  theme: "dark",
  backdrop: `
    rgba(9, 8, 9, 0.87)
    left top
    no-repeat
  `,
};

// A saved order's fields, as the form shows them.
function orderToForm(order) {
  const form = {};
  for (const key of Object.keys(INITIAL_FORM)) form[key] = String(order[key] ?? "");
  // Older orders only have the day they were taken; start from that.
  form.DueDate = toDateInput(orderDay(order));
  form.DueTime = toTimeInput(order.DueTime);
  form.Holiday = orderHoliday(order) || REGULAR_ORDER;
  // The sheet's Cost includes the delivery fee; the form shows them apart.
  if (deliveryFee(order) > 0) form.Cost = String(itemsCost(order));
  return form;
}

// A select's options, plus the order's current value if it isn't one of
// them (e.g. an older order paid another way), so editing doesn't blank it.
function withCurrent(options, value) {
  return value && !options.includes(value) ? [...options, value] : options;
}

// What the Zelle QR shows: the cost minus any deposit, or the whole cost.
function zelleAmount(form) {
  const cost = toNumber(costWithFee(form.Cost, form.DeliveryFee));
  const deposit = toNumber(form.Deposit);
  return deposit > 0 && deposit < cost ? Math.round((cost - deposit) * 100) / 100 : cost;
}

function loadDraft() {
  const saved = readDraft();
  return saved ? { ...INITIAL_FORM, ...saved } : null;
}

// The order just saved, for the success alert's "View invoice". The sheet
// gives new orders their Id, so it's looked up after saving (the demo
// returns it directly). Null if it can't be found; the order is still saved.
async function lookUpSavedOrder(data, created) {
  if (created?.id) return { ...data, Id: String(created.id) };
  try {
    return findSubmittedOrder(await fetchAllOrders(), data);
  } catch (err) {
    console.error("Couldn't look up the saved order:", err);
    return null;
  }
}

function fieldClass(value, validated) {
  if (!validated) return "input-3d text-center";
  return value.trim() ? "input-3d text-center field-valid" : "input-3d text-center field-error";
}

export default function OrderFormPage() {
  const [initialDraft] = useState(loadDraft);
  const [form, setForm] = useState(initialDraft || INITIAL_FORM);
  const [validated, setValidated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [restored, setRestored] = useState(Boolean(initialDraft));
  // A ref as well as state: two quick taps can land before React re-renders
  // the disabled button, and the ref stops the second one immediately.
  const savingRef = useRef(false);
  const navigate = useNavigate();
  const { can } = useAuth() || {};
  const canManage = !can || can("manage");
  const canPay = !can || can("pay");
  // The saved order being edited, or null when the form makes a new order.
  const [editing, setEditing] = useState(null);
  const formRef = useRef(null);

  // Saved orders, newest first, listed under the form for quick access.
  const [recent, setRecent] = useState({ orders: [], loading: true, error: false });
  useEffect(() => {
    let live = true;
    fetchAllOrders()
      .then((rows) => live && setRecent({ orders: ordersNewestFirst(rows), loading: false, error: false }))
      .catch((err) => {
        console.error("Couldn't load recent orders:", err);
        if (live) setRecent({ orders: [], loading: false, error: true });
      });
    return () => {
      live = false;
    };
  }, []);

  // Set when the draft was filled in from a Catering Calculator quote.
  const [draftSource] = useState(() => (initialDraft ? readDraftSource() : null));
  // Set when this draft came from a website weekend order (Weekend orders
  // page): saving the order marks that weekend order "Orden #<id>".
  const [weekendCode, setWeekendCode] = useState(() => (initialDraft ? readDraftWeekend() : null));

  // The new-order draft is kept while an order is being edited, and comes
  // back when the edit is saved or cancelled.
  useEffect(() => {
    if (editing) return;
    writeDraft(form);
    // A cleared form is no longer that weekend order.
    if (isBlankForm(form)) setWeekendCode(null);
  }, [form, editing]);

  const startEdit = (order) => {
    setEditing(order);
    setForm(orderToForm(order));
    setValidated(false);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const stopEdit = () => {
    const draft = loadDraft();
    setEditing(null);
    setForm(draft || INITIAL_FORM);
    setRestored(Boolean(draft));
    setValidated(false);
  };

  const removeFromRecent = (id) =>
    setRecent((r) => ({ ...r, orders: r.orders.filter((o) => String(o.Id) !== String(id)) }));

  // Deleted orders (only hidden in the sheet), read when the list is opened.
  const [deleted, setDeleted] = useState({ open: false, orders: [], loading: false, error: false, loaded: false });
  const loadDeleted = () => {
    setDeleted((d) => ({ ...d, loading: true, error: false }));
    fetchDeletedOrders()
      .then((rows) => setDeleted((d) => ({ ...d, orders: ordersNewestFirst(rows), loading: false, loaded: true })))
      .catch((err) => {
        console.error("Couldn't load deleted orders:", err);
        setDeleted((d) => ({ ...d, loading: false, error: true }));
      });
  };
  const toggleDeleted = () => {
    if (!deleted.open && !deleted.loaded && !deleted.loading) loadDeleted();
    setDeleted((d) => ({ ...d, open: !d.open }));
  };

  // Puts a deleted order back: same number, same everything.
  const handleRestore = async (order) => {
    try {
      await restoreOrder(order.Id);
    } catch (err) {
      console.error("restoreOrder failed:", err);
      Swal.fire({ ...ALERT_BASE, showConfirmButton: true, title: "Order not restored", text: friendlyMessage(err, "Couldn't restore the order."), icon: "error" });
      if (err?.status === 404) loadDeleted();
      return;
    }
    const back = { ...order, Deleted: "" };
    setDeleted((d) => ({ ...d, orders: d.orders.filter((o) => String(o.Id) !== String(order.Id)) }));
    setRecent((r) => ({ ...r, orders: ordersNewestFirst([back, ...r.orders.filter((o) => String(o.Id) !== String(order.Id))]) }));
    Swal.fire({ ...ALERT_BASE, title: `Order #${order.Id} restored`, icon: "success", timer: 1500 });
  };

  const handleDelete = async (order) => {
    const { isConfirmed } = await Swal.fire({
      ...ALERT_BASE,
      title: `Delete order #${order.Id}?`,
      text: `${order.Name || "This order"} will be hidden from the app. You can bring it back with Undo or from Recently deleted. Card payments already logged for it stay in Card Payments.`,
      icon: "warning",
      showConfirmButton: true,
      confirmButtonText: '<i class="fa-solid fa-trash"></i> Delete',
      confirmButtonColor: "#dc2626",
      showCancelButton: true,
      cancelButtonText: "Keep it",
      focusCancel: true,
    });
    if (!isConfirmed) return;
    let result = null;
    try {
      result = await deleteOrder(order.Id);
    } catch (err) {
      if (err?.status !== 404) {
        console.error("deleteOrder failed:", err);
        Swal.fire({ ...ALERT_BASE, showConfirmButton: true, title: "Order not deleted", text: friendlyMessage(err, "Couldn't delete the order."), icon: "error" });
        return;
      }
      // Already deleted (or gone from the sheet): just drop it from the list.
    }
    removeFromRecent(order.Id);
    if (editing && String(editing.Id) === String(order.Id)) stopEdit();
    if (!result) return;
    const gone = { ...order, Deleted: result.Deleted || "Just now" };
    setDeleted((d) => ({ ...d, orders: ordersNewestFirst([gone, ...d.orders]) }));
    const { isConfirmed: undo } = await Swal.fire({
      ...ALERT_BASE,
      title: `Order #${order.Id} deleted`,
      icon: "success",
      showConfirmButton: true,
      confirmButtonText: '<i class="fa-solid fa-rotate-left"></i> Undo',
      showCancelButton: true,
      cancelButtonText: "OK",
    });
    if (undo) await handleRestore(gone);
  };

  const setField = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;

    // Date and Time are stamped automatically: when the order (and its
    // invoice) was made. An edit keeps the original ones.
    const data = {
      Name: form.Name,
      Contact: form.Contact,
      Address: form.Address,
      PickupDelivery: form.PickupDelivery,
      Holiday: form.Holiday || REGULAR_ORDER,
      Items: form.Items,
      Quantity: getTotalQuantity(form.Items),
      // Cost is the order's total: food + delivery fee.
      Cost: costWithFee(form.Cost, form.DeliveryFee),
      DeliveryFee: toNumber(form.DeliveryFee) > 0 ? form.DeliveryFee.trim() : "",
      Deposit: form.Deposit,
      DepositDue: form.DepositDue.trim(),
      Payment: form.Payment,
      DueDate: form.DueDate ? formatDate(form.DueDate) : "",
      Notes: form.Notes,
    };
    // Sent only when set, or when clearing it on an edit.
    if (form.DueTime || editing?.DueTime) data.DueTime = form.DueTime ? time12Hour(form.DueTime) : "";

    // DueTime, Notes and Deposit due are optional, so they're excluded from the required-fields check.
    const { DueTime: _dueTime, Notes: _notes, DepositDue: _depositDue, DeliveryFee: _deliveryFee, ...requiredData } = data;
    const hasBlank = Object.values(requiredData).some((v) => !v);

    if (hasBlank) {
      setValidated(true);
      Swal.fire({ ...ALERT_BASE, title: "Fill in Blanks", icon: "error", timer: 1000 });
      return;
    }

    if (editing) {
      await saveEdit(data);
      return;
    }

    const { date, time } = getCurrentDateTime();
    data.Date = date;
    data.Time = time;

    savingRef.current = true;
    setSaving(true);
    let saved = null;
    try {
      const created = await submitOrder(data);
      saved = await lookUpSavedOrder(data, created);
    } catch (err) {
      // The form (and its draft) stay as they are, so nothing is retyped.
      console.error("submitOrder failed:", err);
      Swal.fire({
        ...ALERT_BASE,
        showConfirmButton: true,
        title: "Order not saved",
        text: `${friendlyMessage(err, "Couldn't save the order.")} Your order is still here — press Submit Order again.`,
        icon: "error",
      });
      return;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }

    if (weekendCode && saved) {
      // The order is saved either way; if this fails the weekend order just
      // stays "new" on the Weekend orders page.
      setWeekendStatus(weekendCode, `Orden #${saved.Id}`).catch((err) => console.error("Couldn't mark the weekend order:", err));
    }
    setWeekendCode(null);
    setForm(INITIAL_FORM);
    setValidated(false);
    setRestored(false);
    if (saved) setRecent((r) => ({ ...r, orders: [saved, ...r.orders.filter((o) => String(o.Id) !== String(saved.Id))] }));

    if (!saved) {
      Swal.fire({ ...ALERT_BASE, title: "Successfully Stored", icon: "success", timer: 1500 });
      return;
    }
    const { isConfirmed } = await Swal.fire({
      ...ALERT_BASE,
      title: "Successfully Stored",
      text: `Order #${saved.Id} for ${saved.Name} is saved.`,
      icon: "success",
      showConfirmButton: true,
      confirmButtonText: '<i class="fa-solid fa-file-invoice-dollar"></i> View invoice',
      showCancelButton: true,
      cancelButtonText: "New order",
    });
    if (isConfirmed) navigate(`/invoice?id=${encodeURIComponent(saved.Id)}`);
  };

  // Saves changes to the order being edited. Its Id stays.
  async function saveEdit(fields) {
    savingRef.current = true;
    setSaving(true);
    try {
      await updateOrder(editing.Id, fields);
    } catch (err) {
      console.error("updateOrder failed:", err);
      const gone = err?.status === 404;
      if (gone) removeFromRecent(editing.Id);
      Swal.fire({
        ...ALERT_BASE,
        showConfirmButton: true,
        title: "Changes not saved",
        text: gone ? `Order #${editing.Id} isn't in the sheet any more.` : `${friendlyMessage(err, "Couldn't save the changes.")} Your changes are still here — press Save changes again.`,
        icon: "error",
      });
      if (gone) stopEdit();
      return;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    const updated = { ...editing, ...fields };
    setRecent((r) => ({ ...r, orders: r.orders.map((o) => (String(o.Id) === String(updated.Id) ? updated : o)) }));
    stopEdit();
    Swal.fire({ ...ALERT_BASE, title: `Order #${updated.Id} updated`, icon: "success", timer: 1500 });
  }

  const brand = getBrand();
  // The sheet numbers orders counting up, so the next one is shown ahead
  // of time when the saved orders have loaded.
  const nextId = recent.loading || recent.error ? null : recent.orders.length ? Number(recent.orders[0].Id) + 1 : null;

  return (
    <Layout blobs={["bg-brand-gold w-72 h-72 -top-10 -left-10 animate-float-slow", "bg-brand-cactus w-80 h-80 top-1/3 -right-16 animate-float", "bg-brand-pink w-64 h-64 bottom-0 left-1/4 animate-float-slow"]}>
      <PageHeader logoSize="w-36 h-36 sm:w-44 sm:h-44" title={brand.name} subtitle={brand.tagline} />

      <SiteNav className="mb-8" />

      <div ref={formRef} className="w-full max-w-3xl scroll-mt-4">
      <TiltCard maxDeg={3} as="form" wrapClassName="w-full" className={`glass-card p-6 sm:p-10 stagger-in ${editing ? "ring-2 ring-brand-gold" : ""}`} onSubmit={handleSubmit}>
        <div className="flex items-center gap-2 mb-6 justify-center">
          <i className={`fa-solid ${editing ? "fa-pen-to-square" : "fa-utensils"} text-brand-gold text-xl`}></i>
          <h2 className="text-xl sm:text-2xl font-semibold text-brand-navy">{editing ? `Edit Order #${editing.Id}` : "Customer Order"}</h2>
        </div>

        {editing && (
          <p role="status" className="glass-panel p-3 mb-5 text-sm text-center">
            <i className="fa-solid fa-pen" aria-hidden="true"></i> Editing order #{editing.Id}{orderDay(editing) ? `, due ${formatLongDate(orderDay(editing))}` : ""}. Change what you need, then press Save changes.
          </p>
        )}

        <OrderStamp editing={editing} nextId={nextId} />

        {restored && !editing && (
          <p role="status" className="glass-panel p-3 mb-5 text-sm text-center">
            {draftSource ? (
              <>
                <i className="fa-solid fa-calculator" aria-hidden="true"></i> Filled in from {draftSource}. Check the details, fill in anything missing, then submit.{" "}
              </>
            ) : (
              <>
                <i className="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> Restored your unsaved order.{" "}
              </>
            )}
            <button
              type="button"
              className="underline font-semibold"
              onClick={() => {
                setForm(INITIAL_FORM);
                setValidated(false);
                setRestored(false);
              }}
            >
              Start over
            </button>
          </p>
        )}

        <div className="grid sm:grid-cols-3 gap-4 mb-5">
          <div className="field-group">
            <label htmlFor="Name" className="field-label">
              <i className="fa-solid fa-user"></i> Name
            </label>
            <input type="text" name="Name" id="Name" placeholder="Customer name" className={fieldClass(form.Name, validated)} value={form.Name} onChange={setField("Name")} />
          </div>
          <div className="field-group">
            <label htmlFor="Contact" className="field-label">
              <i className="fa-solid fa-phone"></i> Phone
            </label>
            <input type="text" name="Contact" id="Contact" placeholder="Customer phone" className={fieldClass(form.Contact, validated)} value={form.Contact} onChange={setField("Contact")} />
          </div>
          <div className="field-group">
            <label htmlFor="Address" className="field-label">
              <i className="fa-solid fa-location-dot"></i> Address
            </label>
            <input type="text" name="Address" id="Address" placeholder="Customer address" className={fieldClass(form.Address, validated)} value={form.Address} onChange={setField("Address")} />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
          <div className="field-group">
            <label htmlFor="PickupDelivery" className="field-label">
              <i className="fa-solid fa-truck-fast"></i> Type
            </label>
            <select name="PickupDelivery" id="PickupDelivery" className={fieldClass(form.PickupDelivery, validated)} value={form.PickupDelivery} onChange={setField("PickupDelivery")}>
              <option value="">Type</option>
              {withCurrent(ORDER_TYPES, form.PickupDelivery).map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field-group">
            <label htmlFor="Cost" className="field-label">
              <i className="fa-solid fa-dollar-sign"></i> Cost
            </label>
            <input type="text" name="Cost" id="Cost" placeholder="Total" className={fieldClass(form.Cost, validated)} value={form.Cost} onChange={setField("Cost")} />
          </div>
          <div className="field-group">
            <label htmlFor="Payment" className="field-label">
              <i className="fa-solid fa-wallet"></i> Payment
            </label>
            <select id="Payment" name="Payment" className={fieldClass(form.Payment, validated)} value={form.Payment} onChange={setField("Payment")}>
              <option value="">Paid w/</option>
              {withCurrent(PAYMENT_OPTIONS, form.Payment).map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field-group">
            <label htmlFor="Deposit" className="field-label">
              <i className="fa-solid fa-hand-holding-dollar"></i> Deposit
            </label>
            <input type="text" name="Deposit" id="Deposit" placeholder="Deposit" className={fieldClass(form.Deposit, validated)} value={form.Deposit} onChange={setField("Deposit")} />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 mb-5">
        <div className="field-group">
          <label htmlFor="Holiday" className="field-label">
            <i className="fa-solid fa-gift"></i> Holiday
          </label>
          <select
            name="Holiday"
            id="Holiday"
            className={`input-3d text-center w-full ${form.Holiday && form.Holiday !== REGULAR_ORDER ? "ring-2 ring-brand-gold" : ""}`}
            value={form.Holiday || REGULAR_ORDER}
            onChange={setField("Holiday")}
          >
            {withCurrent(HOLIDAY_OPTIONS, form.Holiday).map((v) => (
              <option key={v} value={v}>
                {v === REGULAR_ORDER ? "Regular order (not a holiday)" : v}
              </option>
            ))}
          </select>
          {form.Holiday === "Other holiday" && <p className="mt-1 text-sm text-center text-brand-muted/90">Write which holiday in Notes.</p>}
        </div>
        {/* The deposit to ask the customer for (e.g. 1400). Not the
            Deposit box above, which is money already received. The pay
            link offers this deposit or the full balance. */}
        <div className="field-group">
          <label htmlFor="DepositDue" className="field-label">
            <i className="fa-solid fa-piggy-bank"></i> Deposit due <span className="normal-case text-brand-muted/90">(optional)</span>
          </label>
          <input type="text" inputMode="decimal" name="DepositDue" id="DepositDue" placeholder="Deposit to ask for" className="input-3d text-center" value={form.DepositDue} onChange={setField("DepositDue")} />
        </div>
        {/* Delivery fee: added to Cost, so the order's total (and its
            balance, pay link and invoice) includes it. */}
        <div className="field-group sm:col-span-2">
          <label htmlFor="DeliveryFee" className="field-label">
            <i className="fa-solid fa-truck"></i> Delivery fee <span className="normal-case text-brand-muted/90">(optional)</span>
          </label>
          <input type="text" inputMode="decimal" name="DeliveryFee" id="DeliveryFee" placeholder="Delivery fee" className="input-3d text-center" value={form.DeliveryFee} onChange={setField("DeliveryFee")} />
          {toNumber(form.DeliveryFee) > 0 && toNumber(form.Cost) > 0 && (
            <p className="mt-1 text-sm text-center text-brand-muted/90">
              Total with delivery: <span className="font-semibold text-brand-navy">{formatMoney(toNumber(costWithFee(form.Cost, form.DeliveryFee)))}</span>
            </p>
          )}
        </div>
        </div>

        {/* Paying by Zelle: the QR for the customer to scan, with what's
            left to pay (cost minus deposit), or the cost when no deposit. */}
        {form.Payment === "Zelle" && (
          <ZelleQrCard amount={zelleAmount(form)} className="mb-5 mx-auto w-full max-w-sm" />
        )}
        {form.Payment === "Card" && (
          <p className="glass-panel p-3 mb-5 text-sm text-center">
            <i className="fa-solid fa-credit-card" aria-hidden="true"></i> Paying by card? Save the order, then charge it on{" "}
            {canPay ? (
              <Link to="/pay" className="underline font-semibold">
                Pay with Card
              </Link>
            ) : (
              "Pay with Card"
            )}
            .
          </p>
        )}
        {form.Payment === "Pending" && (
          <p className="glass-panel p-3 mb-5 text-sm text-center">
            <i className="fa-solid fa-hourglass-half" aria-hidden="true"></i> Not paid yet. Edit the order and pick how they paid once the money comes in.
          </p>
        )}
        {isSetupCatering(form.PickupDelivery) && (
          <p className="glass-panel p-3 mb-5 text-sm text-center">
            <i className="fa-solid fa-fire-burner" aria-hidden="true"></i> We set up and come back later for the chafing racks, trays, utensils and chafing covers. Add the pickup time in Notes.
          </p>
        )}

        {/* Stacked on phones: side-by-side date/time inputs overflow there. */}
        <div className="grid sm:grid-cols-2 gap-4 mb-5">
          <div className="field-group">
            <label htmlFor="DueDate" className="field-label">
              <i className="fa-solid fa-calendar-days"></i> Due Date
            </label>
            <input type="date" name="DueDate" id="DueDate" className="input-3d w-full" value={form.DueDate} onChange={setField("DueDate")} aria-describedby="DueDateLong" required />
            {form.DueDate && (
              <p id="DueDateLong" className="mt-1 text-sm text-center font-semibold text-brand-navy">
                {formatLongDate(formatDate(form.DueDate))}
              </p>
            )}
          </div>
          <div className="field-group">
            <label htmlFor="DueTime" className="field-label">
              <i className="fa-solid fa-clock"></i> {isCatering(form.PickupDelivery) ? "Drop-off time" : "Ready by"} <span className="normal-case text-brand-muted/90">(optional)</span>
            </label>
            <input type="time" name="DueTime" id="DueTime" className="input-3d w-full" value={form.DueTime} onChange={setField("DueTime")} />
          </div>
        </div>

        <div className="field-group mb-8">
          <label htmlFor="Items" className="field-label">
            <i className="fa-solid fa-clipboard-list"></i> Items
          </label>
          <textarea
            name="Items"
            id="Items"
            rows="3"
            placeholder={"Customer order, one per line\ne.g. 2x Tacos\n1/2x Arroz (half tray)"}
            className={`${fieldClass(form.Items, validated)} resize-none`}
            value={form.Items}
            onChange={setField("Items")}
          ></textarea>
          <p className="mt-1 text-xs text-brand-navydeep/70">
            Put the quantity first with an x: <span className="font-semibold">2x Tacos</span>. Half tray: <span className="font-semibold">1/2x Arroz</span>.
          </p>
        </div>

        <div className="field-group mb-8">
          <label htmlFor="Notes" className="field-label">
            <i className="fa-solid fa-note-sticky"></i> Notes <span className="normal-case text-brand-muted/90">(optional)</span>
          </label>
          <textarea
            name="Notes"
            id="Notes"
            rows="2"
            placeholder="Anything else worth noting about this order"
            className="input-3d resize-none"
            value={form.Notes}
            onChange={setField("Notes")}
          ></textarea>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {editing && (
            <button type="button" className="btn-3d !bg-none !bg-transparent border border-brand-navy/40 text-brand-navy" onClick={stopEdit} disabled={saving}>
              <i className="fa-solid fa-xmark" aria-hidden="true"></i> Cancel
            </button>
          )}
          <button id="addDate" type="submit" className="btn-3d disabled:opacity-60" disabled={saving} aria-busy={saving}>
            <i className={`fa-solid ${saving ? "fa-spinner fa-spin" : editing ? "fa-floppy-disk" : "fa-paper-plane"}`} aria-hidden="true"></i>{" "}
            {saving ? "Saving…" : editing ? "Save changes" : "Submit Order"}
          </button>
        </div>
      </TiltCard>
      </div>

      {/* Weekend orders are listed on the Weekend order form instead. */}
      <RecentOrders {...recent} orders={recent.orders.filter((o) => !isWeekendOrder(o))} editingId={editing?.Id} onEdit={canManage ? startEdit : null} onDelete={canManage ? handleDelete : null} />
      {canManage && <RecentlyDeleted {...deleted} onToggle={toggleDeleted} onRetry={loadDeleted} onRestore={handleRestore} />}
    </Layout>
  );
}

const RECENT_PAGE = 5;

// Under the form: the orders saved, newest first, each one tap from its
// invoice. Shows a few at a time with "Show more" for older ones.
function RecentOrders({ orders, loading, error, editingId, onEdit, onDelete }) {
  const [shown, setShown] = useState(RECENT_PAGE);
  if (loading || (!error && !orders.length)) return null;
  return (
    <section className="glass-card w-full max-w-3xl mt-8 p-5 sm:p-6 stagger-in" aria-label="Recent orders">
      <h2 className="field-label !mb-3 justify-center">
        <i className="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> Recent orders
      </h2>
      {error ? (
        <p className="text-center text-sm text-brand-navydeep/80">Couldn&apos;t load recent orders. They&apos;ll show next time the page opens.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-brand-navydeep/15">
          {orders.slice(0, shown).map((order) => (
            <RecentOrderRow key={order.Id} order={order} editing={String(order.Id) === String(editingId)} onEdit={onEdit} onDelete={onDelete} />
          ))}
        </ul>
      )}
      {orders.length > shown && (
        <div className="flex justify-center mt-4">
          <button type="button" className="underline font-semibold text-sm text-brand-navy" onClick={() => setShown((n) => n + RECENT_PAGE * 2)}>
            Show more ({orders.length - shown} older)
          </button>
        </div>
      )}
    </section>
  );
}

// Orders deleted from the app, newest first, each with a Restore button.
// Closed until tapped, so the sheet is only read when someone looks.
function RecentlyDeleted({ open, orders, loading, error, onToggle, onRetry, onRestore }) {
  const [busyId, setBusyId] = useState(null);
  const restore = async (order) => {
    setBusyId(order.Id);
    try {
      await onRestore(order);
    } finally {
      setBusyId(null);
    }
  };
  return (
    <section className="glass-card w-full max-w-3xl mt-6 p-5 sm:p-6" aria-label="Recently deleted orders">
      <button type="button" className="field-label w-full justify-center" onClick={onToggle} aria-expanded={open}>
        <i className="fa-solid fa-trash-can-arrow-up" aria-hidden="true"></i> Recently deleted
        <i className={`fa-solid ${open ? "fa-chevron-up" : "fa-chevron-down"}`} aria-hidden="true"></i>
      </button>
      {open && (
        <div className="mt-3">
          {loading && <p className="text-center text-sm text-brand-navydeep/80">Loading…</p>}
          {!loading && error && (
            <p className="text-center text-sm text-brand-navydeep/80">
              Couldn&apos;t load deleted orders.{" "}
              <button type="button" className="underline font-semibold" onClick={onRetry}>
                Try again
              </button>
            </p>
          )}
          {!loading && !error && !orders.length && <p className="text-center text-sm text-brand-navydeep/80">No deleted orders.</p>}
          {!loading && !error && orders.length > 0 && (
            <ul className="flex flex-col divide-y divide-brand-navydeep/15">
              {orders.map((order) => (
                <li key={order.Id} className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between py-3 first:pt-0 last:pb-0">
                  <div className="text-center sm:text-left min-w-0">
                    <p className="font-semibold text-brand-navy truncate">
                      #{order.Id} · {order.Name || "No name"}
                    </p>
                    <p className="text-sm text-brand-navydeep/80">
                      Deleted {String(order.Deleted).replace(/^(\d{2}\/\d{2}\/\d{4}) /, (_, day) => `${formatLongDate(day)} at `)}
                      {orderDay(order) ? ` · was due ${formatLongDate(orderDay(order))}` : ""}
                      {order.Cost !== undefined && order.Cost !== "" ? ` · ${formatMoney(toNumber(order.Cost))}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-3d !py-2 !px-4 text-sm justify-center shrink-0 disabled:opacity-60"
                    onClick={() => restore(order)}
                    disabled={busyId !== null}
                    aria-label={`Restore order #${order.Id}`}
                  >
                    <i className="fa-solid fa-rotate-left" aria-hidden="true"></i> {busyId === order.Id ? "Restoring…" : "Restore"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

// The order's Id, Date and Time, filled in automatically: a new order shows
// its next number and the current date and time (stamped again when it's
// submitted); an order being edited shows the ones it was saved with.
function OrderStamp({ editing, nextId }) {
  const [now, setNow] = useState(getCurrentDateTime);
  useEffect(() => {
    if (editing) return undefined;
    const timer = setInterval(() => setNow(getCurrentDateTime()), 15000);
    return () => clearInterval(timer);
  }, [editing]);

  const id = editing ? `#${editing.Id}` : nextId ? `#${nextId}` : "Assigned on submit";
  const date = editing ? editing.Date : now.date;
  const time = editing ? editing.Time : now.time;
  const cells = [
    { icon: "fa-hashtag", label: "Order ID", value: id },
    { icon: "fa-calendar-day", label: "Date", value: date ? formatLongDate(date) : "Not recorded" },
    { icon: "fa-clock", label: "Time", value: time || "Not recorded" },
  ];
  return (
    <div className="mb-5">
      <dl className="grid grid-cols-3 gap-2 sm:gap-4">
        {cells.map((c) => (
          <div key={c.label} className="glass-panel p-2 sm:p-3 text-center min-w-0">
            <dt className="field-label !mb-1 justify-center">
              <i className={`fa-solid ${c.icon}`} aria-hidden="true"></i> {c.label}
            </dt>
            <dd className="font-semibold text-brand-navy text-sm sm:text-base [overflow-wrap:anywhere]">{c.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1 text-xs text-center text-brand-muted/90">
        {editing ? "Saved with the order; editing doesn't change them." : "Filled in automatically when you press Submit Order."}
      </p>
    </div>
  );
}

function HolidayTag({ holiday, className = "" }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-brand-gold/90 px-2 py-0.5 text-xs font-semibold text-brand-navydeep align-middle ${className}`}>
      <i className="fa-solid fa-gift" aria-hidden="true"></i> {holiday}
    </span>
  );
}

function RecentOrderRow({ order, editing, onEdit, onDelete }) {
  const items = getTotalQuantity(order.Items || "");
  return (
    <li className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between py-3 first:pt-0 last:pb-0">
      <div className="text-center sm:text-left min-w-0">
        <p className="font-semibold text-brand-navy truncate">
          #{order.Id} · {order.Name || "No name"}
          {orderHoliday(order) && <HolidayTag holiday={orderHoliday(order)} className="ml-2" />}
        </p>
        <p className="text-sm text-brand-navydeep/80">
          {order.Date ? `Made ${[formatLongDate(order.Date), order.Time].filter(Boolean).join(" at ")} · ` : ""}
          {orderDay(order) ? `Due ${formatLongDate(orderDay(order))}` : "No due date"}
          {order.PickupDelivery ? ` · ${order.PickupDelivery}` : ""}
          {items ? ` · ${formatQty(items)} item${items === 1 ? "" : "s"}` : ""}
          {order.Cost !== undefined && order.Cost !== "" ? ` · ${formatMoney(toNumber(order.Cost))}` : ""}
        </p>
      </div>
      <div className={`grid ${onEdit ? "grid-cols-3" : "grid-cols-1"} gap-2 w-full sm:flex sm:w-auto shrink-0 self-center [&>*]:justify-center`}>
        <Link to={`/invoice?id=${encodeURIComponent(order.Id)}`} className="btn-3d !py-2 !px-2 sm:!px-4 text-sm">
          <i className="fa-solid fa-file-invoice-dollar" aria-hidden="true"></i> <span className="sm:hidden">Invoice</span>
          <span className="hidden sm:inline">View invoice</span>
        </Link>
        {onEdit && onDelete && (
          <>
            <button
              type="button"
              className="btn-3d !py-2 !px-2 sm:!px-4 text-sm !bg-none !bg-transparent border border-brand-navy/40 text-brand-navy disabled:opacity-60"
              onClick={() => onEdit(order)}
              disabled={editing}
              aria-label={`Edit order #${order.Id}`}
            >
              <i className="fa-solid fa-pen" aria-hidden="true"></i> {editing ? "Editing" : "Edit"}
            </button>
            <button
              type="button"
              className="btn-3d !py-2 !px-2 sm:!px-4 text-sm !bg-none !bg-transparent border border-brand-error/60 text-brand-error"
              onClick={() => onDelete(order)}
              aria-label={`Delete order #${order.Id}`}
            >
              <i className="fa-solid fa-trash" aria-hidden="true"></i> Delete
            </button>
          </>
        )}
      </div>
    </li>
  );
}
