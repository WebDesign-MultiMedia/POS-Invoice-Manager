import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Swal from "sweetalert2";
import html2canvas from "html2canvas";
import Layout from "../components/Layout.jsx";
import { SiteNav } from "../components/NavFab.jsx";
import { getInvoiceById, getCardPaymentsForInvoice, getShareToken, getSharedInvoice } from "../api/sheetdb.js";
import { toNumber, formatMoney, splitItems, formatQty, itemPrice } from "../lib/format.js";
import ItemText from "../components/ItemText.jsx";
import TextMeInvoice from "../components/TextMeInvoice.jsx";
import { PDF_SCALE, buildDuplexPdf, buildPrintPdf, composeChristmasPage, savePdf } from "../lib/invoicePdf.js";
import { flushSync } from "react-dom";
import { DEFAULT_INVOICE_LANG, INVOICE_LANGS, INVOICE_TEXT, holidayIn, invoiceDate, orderTypeIn, paymentIn } from "../lib/invoiceText.js";
import { getBrand } from "../lib/brand.js";
import { copyText } from "../lib/clipboard.js";
import { friendlyMessage } from "../lib/errors.js";
import { TAP_TO_PAY_LABEL } from "../lib/tapToPay.js";
import { cardPaymentKinds, deliveryFee, depositOwed, invoiceBalance, itemsCost } from "../lib/totals.js";
import { orderHoliday } from "../lib/orderOptions.js";
import ChristmasNight from "../components/ChristmasNight.jsx";

export default function InvoicePage() {
  const [searchParams] = useSearchParams();
  const preselectedId = searchParams.get("id");
  const shareToken = searchParams.get("token");
  const isShareView = searchParams.get("share") === "1";

  const [invoice, setInvoice] = useState(null);
  const [cardPayments, setCardPayments] = useState([]);
  const [popupOpen, setPopupOpen] = useState(false);
  const [popupValue, setPopupValue] = useState("");
  // Shown in place of a blank invoice when a customer's link can't load.
  const [loadError, setLoadError] = useState("");
  // The invoice's language: always Spanish when the page opens; the EN/ES
  // switch changes it for this visit only (it isn't remembered).
  const [lang, setLang] = useState(DEFAULT_INVOICE_LANG);

  const wrapRef = useRef(null);
  const cardRef = useRef(null);

  const loadInvoice = async (invoiceId) => {
    try {
      const row = await getInvoiceById(invoiceId);
      if (!row) {
        console.warn("No invoice found for Id:", invoiceId);
        Swal.fire({ title: "Invoice not found", text: `No order matches #${invoiceId}`, icon: "warning", theme: "dark", timer: 2200, showConfirmButton: false });
        return;
      }
      setInvoice(row);
      // Best-effort: if this lookup fails the invoice still shows, just
      // without the card payment lines.
      try {
        setCardPayments(await getCardPaymentsForInvoice(row.Id));
      } catch (err) {
        console.error("Error loading card payments:", err);
        setCardPayments([]);
      }
    } catch (err) {
      console.error("Error loading invoice:", err);
      Swal.fire({ title: "Couldn't load the invoice", text: friendlyMessage(err, "The invoice couldn't be loaded."), icon: "error", theme: "dark" });
    }
  };

  useEffect(() => {
    if (!preselectedId) {
      // Demo: open on a sample order instead of a blank invoice.
      if (brand.demo) loadInvoice("1001");
      return;
    }
    if (isShareView) {
      // Customer links carry a server-signed token for this one invoice;
      // the server refuses the request if the id or token was changed.
      getSharedInvoice(preselectedId, shareToken)
        .then((shared) => {
          if (!shared) {
            console.warn("Invalid or missing share token for invoice:", preselectedId);
            setLoadError(`This invoice link isn't valid. Please ask ${getBrand().name} to send it again.`);
            return;
          }
          setInvoice(shared.invoice);
          setCardPayments(shared.cardPayments || []);
        })
        .catch((err) => {
          console.error("Error loading shared invoice:", err);
          setLoadError(friendlyMessage(err, "This invoice couldn't be loaded right now."));
        });
    } else {
      loadInvoice(preselectedId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedId, isShareView, shareToken]);

  // Font Awesome's icon glyphs (the location pin, phone, etc.) sometimes
  // haven't finished loading the very first time a page prints, which prints
  // them as blank space instead of the icon — waiting on document.fonts.ready
  // avoids that race.
  // Print: iPhone printing always adds white margins the page can't remove,
  // so Print makes letter-size PDF pages in the app (Christmas red to every
  // edge, breaking between lines) and opens them ready to print. The new
  // tab is opened right away, while the tap still counts (iPhone blocks it
  // after waiting); if it's blocked, the PDF is downloaded instead. The
  // browser's own print (Ctrl+P) still uses the print styles.
  const [printing, setPrinting] = useState(false);
  const handlePrint = async () => {
    if (printing) return;
    setPrinting(true);
    const tab = window.open("", "_blank");
    try {
      tab?.document.write(`<title>${t.printing}</title><body style="margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#8e0f20;color:#fff;font:600 18px system-ui,sans-serif">${t.printing}</body>`);
    } catch {
      // A tab we can't write to still gets the PDF below.
    }
    try {
      const zones = [];
      const cardCanvas = await captureCard({ framed: false, zones });
      if (!cardCanvas) {
        tab?.close();
        return;
      }
      const pdf = await buildPrintPdf(cardCanvas, document.querySelector(".xmas-sky"), zones);
      if (tab) {
        tab.location.href = pdf.output("bloburl");
      } else {
        pdf.save(`invoice-${invoice?.Id || "order"}-print.pdf`);
      }
    } catch (err) {
      tab?.close();
      console.error("Print PDF failed:", err);
      Swal.fire({ title: "Couldn't get the invoice ready to print", text: "Please try again.", icon: "error", theme: "dark" });
    } finally {
      setPrinting(false);
    }
  };

  // Print ES + EN: the invoice in Spanish, then in English, each fitted to
  // one page, for double-sided printing (front Spanish, back English). The
  // card is switched to each language on screen just long enough to
  // capture it, then back to the language it was in.
  const [printingBoth, setPrintingBoth] = useState(false);
  const handlePrintBoth = async () => {
    if (printing || printingBoth) return;
    setPrintingBoth(true);
    const tab = window.open("", "_blank");
    try {
      tab?.document.write(`<title>${t.printing}</title><body style="margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#8e0f20;color:#fff;font:600 18px system-ui,sans-serif">${t.printing}</body>`);
    } catch {
      // A tab we can't write to still gets the PDF below.
    }
    const shownLang = lang;
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    try {
      const copies = [];
      for (const code of ["es", "en"]) {
        flushSync(() => setLang(code));
        await nextFrame();
        const zones = [];
        const cardCanvas = await captureCard({ framed: false, zones });
        if (!cardCanvas) throw new Error("No invoice to capture");
        copies.push({ cardCanvas, zones });
      }
      const pdf = await buildDuplexPdf(copies, document.querySelector(".xmas-sky"));
      if (tab) {
        tab.location.href = pdf.output("bloburl");
      } else {
        pdf.save(`invoice-${invoice?.Id || "order"}-es-en.pdf`);
      }
    } catch (err) {
      tab?.close();
      console.error("Print ES + EN failed:", err);
      Swal.fire({ title: "Couldn't get the invoice ready to print", text: "Please try again.", icon: "error", theme: "dark" });
    } finally {
      flushSync(() => setLang(shownLang));
      setPrintingBoth(false);
    }
  };

  // SAVE AS IMAGE — html2canvas renders CSS 3D transforms/perspective very
  // poorly (gradient/clipped text in particular can come out as a solid,
  // unreadable block). The invoice card's entrance animation is often still
  // live (or its ancestor's `perspective` still active) when this is clicked,
  // so briefly neutralize both, capture, then restore.
  // The invoice card as a picture (html2canvas). framed: the saved image's
  // teal border; without it the card's own corners stay see-through (for
  // the Save PDF page, which draws the Christmas scene around it).
  // zones: when given, filled with where the card must not be cut into
  // printed pages (every line of text, picture and item row).
  const captureCard = async ({ framed, zones = null }) => {
    const card = cardRef.current;
    const wrap = wrapRef.current;
    if (!card || !wrap) return null;

    const prevAnimation = card.style.animation;
    const prevTransform = card.style.transform;
    const prevPerspective = wrap.style.perspective;
    card.style.animation = "none";
    card.style.transform = "none";
    wrap.style.perspective = "none";
    // Webfonts and images must be ready, or the image gets fallback text
    // and blank picture slots.
    await document.fonts?.ready;
    await Promise.all(
      [...card.querySelectorAll("img")].map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))),
    );

    // html2canvas measures where text sits using a 1x1 GIF placed inline in
    // the live page; Tailwind's base `img { display: block }` knocks it onto
    // its own line, and every line of text then gets drawn a few pixels low
    // (through the rules). This style matches only that measuring image and
    // is removed right after the capture.
    const metricsFix = document.createElement("style");
    metricsFix.textContent = 'img[src^="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP"] { display: inline !important; }';
    document.head.appendChild(metricsFix);

    try {
      // windowWidth forces html2canvas to lay the card out as if the
      // browser were this wide, regardless of the actual device — without
      // it, a phone-width capture renders the card cramped (its sm:
      // breakpoint padding never kicks in, text is tiny relative to the
      // image), so the saved image fills the recipient's whole screen
      // edge-to-edge instead of looking like a normal, easy-to-read
      // document. This makes every device produce the same well-
      // proportioned, desktop-quality image.
      // The design frames the receipt on the snowy night teal (#0e4452):
      // capture the wrapper with that border so the saved image matches.
      return await html2canvas(wrap, {
        backgroundColor: framed ? "#0e4452" : null,
        scale: PDF_SCALE,
        windowWidth: 900,
        useCORS: true,
        onclone: (doc) => {
          // Only affects html2canvas's copy of the page: entrance animations
          // restart in the copy and would be caught mid-fade (a washed-out
          // card), so pin everything fully shown; staff-only controls (the
          // lookup button) stay out of the customer's image.
          const fix = doc.createElement("style");
          fix.textContent = `*, *::before, *::after { animation: none !important; transition: none !important; }
            .stagger-in, .animate-unfold, .paper-card, .tilt-wrap { opacity: 1 !important; transform: none !important; translate: none !important; }
            .no-print { display: none !important; }`;
          doc.head.appendChild(fix);
          const w = doc.querySelector("[data-receipt-wrap]");
          if (w && framed) {
            // The border is added outside the card's full desktop width
            // (703px + 2 × 32px) so the card isn't squeezed by it.
            w.style.padding = "32px";
            w.style.maxWidth = "767px";
            w.style.background = "#0e4452";
          }
          if (w && !framed) {
            w.style.padding = "0";
            w.style.maxWidth = "703px";
            w.style.background = "transparent";
          }
          if (w && zones) {
            // Where the printed pages must not be cut (CSS px from the
            // card's top): every line of text and every picture, plus whole
            // item rows and the blocks kept together on screen too (the
            // sign, terms and QR). See pickCut in lib/invoicePdf.js.
            const top = w.getBoundingClientRect().top;
            const add = (rect, keep) => {
              if (rect.height > 0) zones.push({ top: rect.top - top, bottom: rect.bottom - top, keep });
            };
            for (const el of w.querySelectorAll("tr, .break-inside-avoid, .receipt-balance, thead")) add(el.getBoundingClientRect(), true);
            for (const el of w.querySelectorAll("img, svg, i")) add(el.getBoundingClientRect(), false);
            const walker = doc.createTreeWalker(w, NodeFilter.SHOW_TEXT);
            const range = doc.createRange();
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              if (!node.textContent.trim()) continue;
              range.selectNodeContents(node);
              for (const rect of range.getClientRects()) add(rect, false);
            }
          }
        },
      });
    } finally {
      metricsFix.remove();
      card.style.animation = prevAnimation;
      card.style.transform = prevTransform;
      wrap.style.perspective = prevPerspective;
    }
  };

  const handleDownload = async () => {
    const canvas = await captureCard({ framed: true });
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `invoice-${invoice?.Id || "order"}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  // Save PDF: one tall page, Christmas red to every edge (iPhone printing
  // always adds white margins). See lib/invoicePdf.js.
  const [savingPdf, setSavingPdf] = useState(false);
  const handleSavePdf = async () => {
    if (savingPdf) return;
    setSavingPdf(true);
    try {
      const cardCanvas = await captureCard({ framed: false });
      if (!cardCanvas) return;
      const page = await composeChristmasPage(cardCanvas, document.querySelector(".xmas-sky"));
      await savePdf(page, `invoice-${invoice?.Id || "order"}.pdf`);
    } catch (err) {
      console.error("Save PDF failed:", err);
      Swal.fire({ title: "PDF not saved", text: "Something went wrong making the PDF. Please try again.", icon: "error", theme: "dark" });
    } finally {
      setSavingPdf(false);
    }
  };

  const handleShare = async () => {
    const invoiceId = invoice?.Id;
    if (!invoiceId) {
      Swal.fire({ title: "Load an invoice first", icon: "warning", theme: "dark", timer: 1600, showConfirmButton: false });
      return;
    }

    let token;
    try {
      token = await getShareToken(invoiceId);
    } catch {
      Swal.fire({ title: "Couldn't make a share link", text: "Check your connection and try again.", icon: "error", theme: "dark" });
      return;
    }
    const shareUrl = `${window.location.origin}${window.location.pathname}?id=${encodeURIComponent(invoiceId)}&token=${token}&share=1`;

    // In the demo the link only works in this browser (the sample data
    // lives here), so say so instead of implying a customer could open it.
    const demoNote = getBrand().demo ? " (Demo: this link only opens in this browser.)" : "";
    if (await copyText(shareUrl)) {
      Swal.fire({ title: "Read-only link copied!", text: shareUrl + demoNote, icon: "success", theme: "dark", timer: 2600, showConfirmButton: false });
    } else {
      Swal.fire({ title: "Copy this link", text: shareUrl + demoNote, icon: "info", theme: "dark" });
    }
  };

  const handlePopupLoad = () => {
    const value = popupValue.trim();
    if (!value) {
      Swal.fire({ title: "Enter an invoice number", icon: "warning", theme: "dark", timer: 1400, showConfirmButton: false });
      return;
    }
    loadInvoice(value);
    setPopupOpen(false);
    setPopupValue("");
  };

  const brand = getBrand();
  const itemList = invoice ? splitItems(invoice.Items) : [];
  // When every line carries its own amount (website weekend orders, Event
  // Sales), each row shows it; otherwise the total sits on the first row.
  const pricedLines = itemList.length > 0 && itemList.every((item) => itemPrice(item.text).amount !== null);
  // Card payments reduce the balance by their base Amount; the processing
  // fee was paid on top and never counts toward the order (lib/totals.js).
  const { cost, deposit, hasDeposit, balanceDue: totalDue } = invoiceBalance(invoice, cardPayments);
  const hasPayments = hasDeposit || cardPayments.length > 0;
  const cardKinds = cardPaymentKinds(invoice, cardPayments);
  // Cost is the total; the delivery fee (if any) gets its own line.
  const fee = deliveryFee(invoice);
  const foodCost = fee > 0 ? itemsCost(invoice) : cost;
  const t = INVOICE_TEXT[lang];
  const stillOwed = depositOwed(invoice, cardPayments);
  // The order's payment type (Cash, Zelle, Card), shown in the totals: on
  // the Deposit line, or above the balance before anything is paid.
  // "Pending" (not paid yet) isn't a way of paying, so it isn't shown.
  const paidWith = /^pending$/i.test(String(invoice?.Payment ?? "").trim()) ? "" : paymentIn(invoice?.Payment, lang);

  return (
    <Layout showTheme={false} backdrop={<ChristmasNight logo={brand.demo ? null : "/imgs/invoice/blfm-logo.png"} />}>
      {!isShareView && (
        <SiteNav className="no-print mb-6" />
      )}
      {!isShareView && (
        <div className="no-print flex gap-4 mb-2 flex-wrap justify-center stagger-in">
          <button className="btn-3d disabled:opacity-60" onClick={handlePrint} disabled={printing}>
            <i className="fa-solid fa-print"></i> {printing ? "Getting ready…" : "Print"}
          </button>
          <button className="btn-3d disabled:opacity-60" onClick={handlePrintBoth} disabled={printingBoth} title="Spanish on the front, English on the back: turn on Double-sided when printing">
            <i className="fa-solid fa-language"></i> {printingBoth ? "Getting ready…" : "Print ES + EN"}
          </button>
          <button className="btn-3d" onClick={handleDownload}>
            <i className="fa-solid fa-download"></i> Save as Image
          </button>
          <button className="btn-3d disabled:opacity-60" onClick={handleSavePdf} disabled={savingPdf}>
            <i className="fa-solid fa-file-pdf"></i> {savingPdf ? "Making PDF…" : "Save PDF"}
          </button>
          <button className="btn-3d" onClick={handleShare}>
            <i className="fa-solid fa-share-nodes"></i> Share
          </button>
        </div>
      )}
      {isShareView && (
        <p className="no-print text-xs uppercase tracking-widest text-white/85 mb-3">
          <i className="fa-solid fa-lock"></i> {t.viewOnly(brand.name)}
        </p>
      )}
      {/* The customer's invoice link: a balance still owed on an order can be
          paid by card right from here (the pay link, CustomerPayPage). */}
      {isShareView && invoice && /^\d+$/.test(String(preselectedId || "")) && totalDue >= 0.5 && (
        <Link
          to={`/pay?share=1&id=${encodeURIComponent(preselectedId)}&token=${encodeURIComponent(shareToken || "")}`}
          className="no-print mb-3 inline-flex items-center justify-center gap-2 rounded-full bg-[#a22532] px-6 py-3 text-base font-bold text-white shadow-depth-md"
        >
          <i className="fa-solid fa-credit-card" aria-hidden="true"></i> {t.payTitle} · {formatMoney(totalDue)}
        </Link>
      )}
      {isShareView && invoice && (
        <TextMeInvoice invoiceId={preselectedId} token={shareToken} lang={lang} brandName={brand.demo ? brand.name : "Buffet Lucia’s Fiesta Mexicana"} className="paper-card xmas-paper no-print p-4 mb-3 w-full max-w-[368px] sm:max-w-md" />
      )}

      {/* EN/ES: always opens in Spanish (also on the customer's link). */}
      <div role="group" aria-label="Idioma / Language" className="no-print flex justify-center gap-1 p-1 mt-3 mb-4 rounded-full bg-white/90 shadow-depth-md">
        {INVOICE_LANGS.map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => setLang(code)}
            aria-pressed={lang === code}
            className={`min-w-[3.25rem] px-4 py-1.5 rounded-full text-sm font-bold tracking-wider transition-colors ${lang === code ? "bg-[#a22532] text-white" : "text-[#0e4452] hover:bg-[#0e4452]/10"}`}
          >
            {code.toUpperCase()}
          </button>
        ))}
      </div>

      {loadError && (
        <p role="alert" className="no-print glass-panel w-full max-w-3xl p-4 mb-6 text-center font-semibold text-brand-error">
          <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i> {loadError}
        </p>
      )}

      {/* Receipt layout from the Figma file "POS Invoice Manager": phones
          follow the iPhone frame (node 41:3); sm: and up (desktop, and Save as
          Image, which renders at 900px wide) follow the Desktop frame
          (node 42:10). Printing always uses the Desktop frame, sized to the
          printed page: every length has a print: twin in cqw (a share of
          the printed width; 100cqw = the 703px design), so the invoice fills
          the page width on any device. Phones measure px, rem and vw against
          their screen, not the page, so only cqw fits there. */}
      <div ref={wrapRef} data-receipt-wrap className="receipt-wrap tilt-wrap w-full max-w-[368px] sm:max-w-[703px] stagger-in print:w-full print:max-w-[100cqw]">
        <div ref={cardRef} className="paper-card receipt-card animate-unfold font-receipt px-4 pt-3.5 pb-0.5 sm:px-7 sm:pt-[19px] sm:pb-1 overflow-hidden print:px-[3.9829cqw] print:pt-[2.7027cqw] print:pb-[0.569cqw]">
          {/* Header: logo top-left; name, then tagline over a centred hairline.
              On the wide layout (and print, Save as Image, PDFs) the name
              keeps the logo's width free on both sides, so it stays centred
              and never runs into the logo; it stays on one line, shrinking
              just enough to fit (FitText). */}
          <header className="relative">
            {brand.demo ? (
              <span className="absolute left-[-7px] top-0 sm:left-[-6px] w-[57px] h-[49px] sm:w-[100px] sm:h-[86px] flex items-center justify-center print:left-[-0.8535cqw] print:top-[0cqw] print:w-[14.2248cqw] print:h-[12.2333cqw]" aria-hidden="true">
                <i className="fa-solid fa-mug-saucer text-3xl sm:text-5xl receipt-accent print:text-[6.8279cqw] print:leading-none"></i>
              </span>
            ) : (
              <span className="absolute left-[-7px] top-0 sm:left-[-6px] w-[57px] h-[49px] sm:w-[100px] sm:h-[86px] overflow-hidden print:left-[-0.8535cqw] print:top-[0cqw] print:w-[14.2248cqw] print:h-[12.2333cqw]">
                <img
                  src="/imgs/invoice/blfm-logo.png"
                  alt={`${brand.name} logo`}
                  className="absolute max-w-none h-[106.51%] w-[121.83%] left-[-7.11%] top-[-5.33%] print:h-[106.51%] print:w-[121.83%] print:left-[-7.11%] print:top-[-5.33%]"
                />
              </span>
            )}
            <p className="relative flex pl-[49px] sm:px-[92px] mt-1 sm:mt-3 text-center font-receipt-title receipt-title text-[19px] sm:text-[28px] leading-tight print:px-[13.0868cqw] print:mt-[1.707cqw] print:text-[3.983cqw]">
              <FitText>{brand.demo ? brand.name : "Buffet Lucia’s Fiesta Mexicana"}</FitText>
            </p>
            <p className="relative mx-[29px] sm:mx-[58px] mt-0.5 sm:mt-1.5 pb-1.5 sm:pb-[7px] text-center text-[10px] sm:text-[15px] uppercase sm:tracking-wider receipt-teal receipt-rule print:mx-[8.2504cqw] print:mt-[0.8535cqw] print:pb-[0.9957cqw] print:text-[2.1337cqw]">
              {brand.shortTagline} &bull; {brand.location}
            </p>
            <p aria-hidden="true" className="receipt-flakes relative mt-0.5 sm:mt-1 text-center text-[9px] sm:text-[13px] tracking-[0.6em] print:mt-[0.569cqw] print:text-[1.8492cqw]">
              ❅ ❆ ❅ ❆ ❅
            </p>
          </header>

          {/* Receipt #, order type, due date and time (Figma 42:10): label
              over the bold value. The day the order was taken stays in the
              sheet, not here. */}
          <dl
            className="relative grid grid-cols-4 gap-1 ml-6 mr-[30px] sm:ml-[30px] sm:mr-[20px] mt-[5px] sm:mt-2 text-[10px] sm:text-[15px] text-center uppercase print:gap-[0.569cqw] print:ml-[4.2674cqw] print:mr-[2.845cqw] print:mt-[1.138cqw] print:text-[2.1337cqw]"
          >
            {[
              [t.receipt, invoice?.Id, "receipt"],
              [t.orderType, orderTypeIn(invoice?.PickupDelivery, lang) || (invoice ? "—" : "")],
              [t.dueDate, invoice?.DueDate ? invoiceDate(invoice.DueDate, lang) : invoice ? "—" : ""],
              [t.time, invoice?.DueTime || (invoice ? "—" : "")],
            ].map(([label, value, key]) => (
              <div key={label} className="flex flex-col items-center">
                <dt className="leading-tight">
                  {label}
                  {key === "receipt" && !isShareView && (
                    <button
                      type="button"
                      className="no-print ml-1 hover:text-[#a22532] print:ml-[0.569cqw]"
                      title="Look up another invoice"
                      aria-label="Look up another invoice"
                      aria-expanded={popupOpen}
                      onClick={() => setPopupOpen((v) => !v)}
                    >
                      <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                    </button>
                  )}
                </dt>
                <dd className="min-h-[1.4em] mt-0.5 px-1 font-bold normal-case receipt-teal whitespace-pre-line print:mt-[0.2845cqw] print:px-[0.569cqw]">{value ?? ""}</dd>
              </div>
            ))}
            {popupOpen && (
              <div className="no-print absolute z-20 top-full mt-2 left-0 glass-card !bg-white/95 p-3 flex flex-col gap-2 items-center shadow-depth-md font-form normal-case print:top-full print:mt-[1.138cqw] print:left-[0cqw] print:p-[1.707cqw] print:gap-[1.138cqw]">
                <input
                  type="text"
                  className="w-28 text-base text-black text-center placeholder:text-gray-600 rounded-lg border border-black/10 px-2 py-1 print:w-[15.9317cqw] print:text-[2.276cqw] print:px-[1.138cqw] print:py-[0.569cqw]"
                  placeholder="Invoice #"
                  aria-label="Invoice number"
                  value={popupValue}
                  onChange={(e) => setPopupValue(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handlePopupLoad()}
                />
                <button className="btn-3d !py-1.5 !px-4 text-sm print:text-[1.9915cqw]" onClick={handlePopupLoad}>
                  Load
                </button>
              </div>
            )}
          </dl>

          {/* Holiday orders say so under the header row; regular orders
              show nothing extra. */}
          {orderHoliday(invoice) && (
            <p className="mt-2 mx-6 sm:mx-[30px] text-center text-[11px] sm:text-[16px] font-bold uppercase receipt-accent print:mt-[1.138cqw] print:mx-[4.2674cqw] print:text-[2.276cqw]">
              <i className="fa-solid fa-gift" aria-hidden="true"></i> {t.holidayOrder}: {holidayIn(orderHoliday(invoice), lang)}
            </p>
          )}

          {/* Bill to (indented, left) and, for the real restaurant, the SMS
              sign-up QR with its text beside it (right) */}
          <div className="flex items-start gap-3 sm:gap-6 mt-2 sm:mt-3 print:gap-[3.4139cqw] print:mt-[1.707cqw]">
            <div className="flex-1 min-w-0 ml-10 sm:ml-[79px] text-[10px] sm:text-[15px] print:ml-[11.2376cqw] print:text-[2.1337cqw]">
              <p className="font-bold uppercase receipt-accent tracking-wider">{t.billTo}</p>
              {invoice?.Name && (
                <p className="flex">
                  <FitText className="font-bold">{invoice.Name}</FitText>
                </p>
              )}
              <p className="flex items-start gap-1.5 mt-0.5 sm:mt-1 print:gap-[0.8535cqw] print:mt-[0.569cqw]">
                <span className="relative w-[10px] h-[10px] sm:w-[19px] sm:h-4 shrink-0 flex justify-center print:w-[2.7027cqw] print:h-[2.276cqw]">
                  <span className="relative h-full w-[60%] sm:w-[11px] overflow-hidden print:h-full print:w-[1.5647cqw]">
                    <img
                      src="/imgs/invoice/pin.png"
                      alt="Address"
                      className="absolute max-w-none h-full w-[166.67%] left-[-33.33%] sm:w-[145.45%] sm:left-[-22.73%] top-0 print:h-full print:w-[145.45%] print:left-[-22.73%] print:top-[0cqw]"
                    />
                  </span>
                </span>
                {/* The whole address, on as many lines as it needs, always
                    beside the pin (never cut off). Long words wrap only if
                    they don't fit on a line. */}
                <span className="min-w-0 flex-1 [overflow-wrap:break-word]">{invoice?.Address ?? ""}</span>
              </p>
              <p className="flex items-center gap-1.5 mt-0.5 sm:mt-1 print:gap-[0.8535cqw] print:mt-[0.569cqw]">
                <span className="relative w-[10px] h-[10px] sm:w-[19px] sm:h-4 shrink-0 overflow-hidden print:w-[2.7027cqw] print:h-[2.276cqw]">
                  <img
                    src="/imgs/invoice/phone.png"
                    alt="Phone"
                    className="absolute max-w-none w-full h-full left-0 top-0 sm:h-[118.75%] sm:top-[-9.375%] print:w-full print:h-[118.75%] print:left-[0cqw] print:top-[-9.375%]"
                  />
                </span>
                <FitText>{invoice?.Contact ?? ""}</FitText>
              </p>
            </div>
            {/* Promo texts only go to customers who opt in on the website's
                sign-up page, so the invoice points them there. */}
            {!brand.demo && (
              <a
                href="https://buffetluciasfiestamexicana.com/sms-consent/"
                className="flex items-start gap-[5px] sm:gap-[9px] shrink-0 mr-2 sm:-mr-1 text-[7px] sm:text-[10px] print:gap-[1.2802cqw] print:mr-[-0.569cqw] print:text-[1.4225cqw]"
              >
                <img src="/imgs/sms-signup-qrCode.png" alt="SMS specials sign-up QR code" className="w-9 h-9 sm:w-[63px] sm:h-[63px] shrink-0 print:w-[8.9616cqw] print:h-[8.9616cqw]" />
                <span className="block w-[134px] sm:w-[256px] sm:text-center [overflow-wrap:anywhere] print:w-[36.4154cqw] print:text-center">
                  <span className="block font-bold uppercase receipt-accent sm:text-[12px] print:text-[1.707cqw]">{t.smsTitle}</span>
                  <span className="sm:text-[11px] print:text-[1.5647cqw]">{t.smsText}</span>
                  <span className="sm:block sm:mt-1 sm:font-bold sm:text-[13px] sm:text-[#0e4452] print:block print:mt-[0.569cqw] print:font-bold print:text-[1.8492cqw] print:text-[#0e4452]">{t.smsScan}</span>
                  <span className="sm:block sm:text-[11px] print:block print:text-[1.5647cqw]">buffetluciasfiestamexicana.com/sms-consent {t.smsOptional}</span>
                </span>
              </a>
            )}
          </div>

          {/* Items: Qty | Description | Amount with hairline column rules */}
          <table className="w-[calc(100%-8px)] sm:w-[calc(100%-18px)] mt-5 sm:mt-8 text-[11px] sm:text-[15px] border-collapse print:w-[calc(100%-2.5605cqw)] print:mt-[4.5519cqw] print:text-[2.1337cqw]">
            <thead>
              <tr className="text-left receipt-head-row sm:text-[18px] print:text-[2.56cqw]">
                <th className="font-normal pt-0.5 pb-0.5 pl-1.5 sm:pl-3 pr-1 w-[52px] sm:w-[68px] print:pb-[0.2845cqw] print:pl-[1.707cqw] print:pr-[0.569cqw] print:w-[9.6728cqw]">{t.qty}</th>
                <th className="font-normal pt-0.5 pb-0.5 px-1 print:pt-[0.2845cqw] print:pb-[0.2845cqw] print:px-[0.569cqw]">{t.description}</th>
                <th className="font-normal pt-0.5 pb-0.5 pl-1 sm:pr-1.5 text-right w-[52px] sm:w-[110px] print:pb-[0.2845cqw] print:pl-[0.569cqw] print:pr-[0.8535cqw] print:w-[15.6472cqw]">{t.amount}</th>
              </tr>
            </thead>
            <tbody>
              {invoice &&
                (itemList.length > 0 ? itemList : [{ qty: invoice.Quantity || 1, text: "" }]).map((item, i, rows) => (
                  <tr key={i}>
                    <td className={`pl-1.5 sm:pl-3 pr-1 align-top print:pl-[1.707cqw] print:pr-[0.569cqw] ${i === 0 ? "pt-2 print:pt-[1.138cqw]" : "pt-0.5 print:pt-[0.2845cqw]"} ${i === rows.length - 1 ? "pb-4 print:pb-[2.276cqw]" : ""}`}>{formatQty(item.qty)}</td>
                    <td
                      className={`px-2 align-top border-x-[0.5px] receipt-cell-rule print:px-[1.138cqw] ${i === 0 ? "pt-2 print:pt-[1.138cqw]" : "pt-0.5 print:pt-[0.2845cqw]"} ${i === rows.length - 1 ? "pb-4 print:pb-[2.276cqw]" : ""}`}
                    >
                      <ItemText text={pricedLines ? itemPrice(item.text).text : item.text} />
                    </td>
                    {/* The total sits on the first row only (not one cell
                        spanning every row), so a long list can break across
                        printed pages instead of jumping whole to the next.
                        Priced lines show their own amount on each row. */}
                    <td className={`pl-1 sm:pr-1.5 text-right align-top receipt-teal print:pl-[0.569cqw] print:pr-[0.8535cqw] ${pricedLines ? "" : "font-bold"} ${i === 0 ? "pt-2 print:pt-[1.138cqw]" : "pt-0.5 print:pt-[0.2845cqw]"}`}>
                      {pricedLines ? formatMoney(itemPrice(item.text).amount) : i === 0 ? formatMoney(foodCost) : ""}
                    </td>
                  </tr>
                ))}
              {!invoice && (
                <tr>
                  <td className="h-[63px] sm:h-[100px] print:h-[14.2248cqw]"></td>
                  <td className="border-x-[0.5px] receipt-cell-rule"></td>
                  <td></td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Notes + totals: labels on the left, full-width rule above the balance */}
          {invoice && (
            <div className="mt-3 sm:mt-4 mr-2 sm:mr-[18px] text-[11px] sm:text-[15px] print:mt-[2.276cqw] print:mr-[2.5605cqw] print:text-[2.1337cqw]">
              {invoice.Notes && (
                <div className="mb-2 px-1.5 sm:px-3 print:mb-[1.138cqw] print:px-[1.707cqw]">
                  <p className="font-bold receipt-accent sm:text-[17px] print:text-[2.4182cqw]">{t.notes}</p>
                  <p className="whitespace-pre-line">{invoice.Notes}</p>
                </div>
              )}
              <div className="flex justify-between py-0.5 px-1.5 sm:px-3 print:py-[0.2845cqw] print:px-[1.707cqw]">
                <span>{t.subtotal}</span>
                <span>{formatMoney(foodCost)}</span>
              </div>
              {fee > 0 && (
                <>
                  <div className="flex justify-between py-0.5 px-1.5 sm:px-3 print:py-[0.2845cqw] print:px-[1.707cqw]">
                    <span>{t.deliveryFee}</span>
                    <span>{formatMoney(fee)}</span>
                  </div>
                  <div className="flex justify-between py-0.5 px-1.5 sm:px-3 font-semibold print:py-[0.2845cqw] print:px-[1.707cqw]">
                    <span>{t.orderTotal}</span>
                    <span>{formatMoney(cost)}</span>
                  </div>
                </>
              )}
              {hasDeposit && (
                <div className="flex justify-between py-0.5 px-1.5 sm:px-3 print:py-[0.2845cqw] print:px-[1.707cqw]">
                  <span>
                    {t.deposit}
                    {paidWith ? ` · ${paidWith}` : ""}
                  </span>
                  <span>-{formatMoney(deposit)}</span>
                </div>
              )}
              {cardPayments.map((p, i) => {
                const kind = t.cardKind[cardKinds[i]] || t.cardKind.payment;
                const cardFee = toNumber(p.Fee) || 0;
                return (
                  <div key={p.PaymentIntentId || `${p.Date}-${p.Time}`} className="py-0.5 px-1.5 sm:px-3 print:py-[0.2845cqw] print:px-[1.707cqw]">
                    <div className="flex justify-between gap-2 print:gap-[1.138cqw]">
                      <span>
                        {kind} · {p.Card === TAP_TO_PAY_LABEL ? TAP_TO_PAY_LABEL : `${p.Funding === "debit" ? t.debitCard : t.creditCard}${p.Card ? ` (${p.Card})` : ""}`} · {invoiceDate(p.Date, lang)}
                      </span>
                      <span>-{formatMoney(p.Amount)}</span>
                    </div>
                    <p className="text-[9px] sm:text-xs text-black/70 print:text-[1.707cqw] print:leading-[1.333]">
                      {cardFee > 0 ? t.chargedWithFee(formatMoney(p.Total), formatMoney(cardFee)) : t.chargedNoFee(formatMoney(p.Total))}
                    </p>
                  </div>
                );
              })}
              {/* The deposit asked for (Deposit due), and how much of it
                  is still owed after what's been paid. */}
              {toNumber(invoice?.DepositDue) > 0 && (
                <div className="flex justify-between py-0.5 px-1.5 sm:px-3 receipt-accent font-semibold print:py-[0.2845cqw] print:px-[1.707cqw]">
                  <span>
                    {t.depositDue}
                    {stillOwed > 0 && stillOwed < totalDue ? ` · ${t.depositStillDue(formatMoney(stillOwed))}` : ""}
                  </span>
                  <span>{formatMoney(invoice.DepositDue)}</span>
                </div>
              )}
              {/* No payment received yet: how it will be paid, just above
                  the balance (with a deposit it's on the Deposit line). */}
              {paidWith && !hasPayments && (
                <div className="flex justify-between py-0.5 px-1.5 sm:px-3 print:py-[0.2845cqw] print:px-[1.707cqw]">
                  <span>{t.paymentMethod}</span>
                  <span className="font-semibold">{paidWith}</span>
                </div>
              )}
              <div className="receipt-balance flex justify-between py-1 sm:py-1.5 mt-1 px-1.5 sm:px-3 rounded-lg font-bold sm:text-[17px] print:py-[0.8535cqw] print:mt-[0.569cqw] print:px-[1.707cqw] print:text-[2.4182cqw]">
                <span>{hasPayments ? t.balanceDue : t.totalDue}</span>
                <span>{formatMoney(totalDue)}</span>
              </div>
            </div>
          )}

          {/* Footer. Phones (iPhone frame 41:3): terms beside the review
              quote + QR, the Welcome to the Bronx sign below. sm: and print
              (Desktop frame 42:10): the sign on the left; terms, quote and
              QR stacked on the right. The demo's café has no sign or QR. */}
          {brand.demo ? (
            <>
              <div className="mt-5 sm:mt-7 mx-auto max-w-[294px] text-[10px] sm:text-[15px] text-center print:mt-[3.9829cqw] print:max-w-[41.8208cqw] print:text-[2.1337cqw]">
                <p className="font-bold uppercase receipt-accent">{t.terms}</p>
                <p>{t.termsText} {t.thanksOrder}</p>
              </div>
              <p className="mt-8 mb-4 text-center text-[10px] sm:text-xs print:mt-[4.5519cqw] print:mb-[2.276cqw] print:text-[1.707cqw] print:leading-[1.333]">{t.demoNote}</p>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-x-2 justify-items-center items-start mt-5 text-[10px] text-center sm:grid-cols-[352px_minmax(0,1fr)] sm:gap-x-3 sm:-ml-2.5 sm:mt-4 sm:mb-4 sm:text-[15px] print:grid-cols-[50.0711cqw_minmax(0,1fr)] print:gap-x-[1.707cqw] print:ml-[-1.4225cqw] print:mt-[2.276cqw] print:mb-[2.276cqw] print:text-[2.1337cqw]">
              <div className="col-start-1 row-start-1 w-full max-w-[154px] sm:col-start-2 sm:max-w-[294px] print:col-start-2 print:max-w-[41.8208cqw]">
                <p className="font-bold uppercase receipt-accent">{t.terms}</p>
                <p>{t.termsText} {t.thanksBusiness}</p>
              </div>
              <div className="break-inside-avoid col-start-2 row-start-1 w-full max-w-[163px] flex flex-col items-center sm:row-start-2 sm:max-w-[311px] sm:mt-6 print:row-start-2 print:max-w-[44.239cqw] print:mt-[3.4139cqw]">
                <p className="font-bold uppercase receipt-accent sm:text-[14px] print:text-[1.9915cqw]">
                  {t.review}
                </p>
                <a href="https://g.page/r/CRSDyjL1S-KyEBM/review" className="block mt-0.5 leading-[0] bg-[#fefdfd] sm:mt-4 sm:p-1 print:mt-[2.276cqw] print:p-[0.569cqw]">
                  <img src="/imgs/google-review-qrCode.png" alt="Google review QR code" className="w-[51px] h-[51px] sm:w-[75px] sm:h-[74px] print:w-[10.6686cqw] print:h-[10.5263cqw]" />
                </a>
              </div>
              <span className="break-inside-avoid relative block col-span-2 row-start-2 mt-1.5 w-[205px] h-[126px] overflow-hidden sm:col-span-1 sm:col-start-1 sm:row-start-1 sm:row-span-2 sm:mt-0.5 sm:w-[352px] sm:h-[210px] print:col-span-1 print:col-start-1 print:row-start-1 print:row-span-2 print:mt-[0.2845cqw] print:w-[50.0711cqw] print:h-[29.872cqw]">
                <img
                  src="/imgs/invoice/welcome-bronx.png"
                  alt="Welcome to the Bronx: Buffet Lucia's Fiesta Mexicana"
                  className="absolute max-w-none left-0 w-full h-[162.77%] top-[-39.36%] sm:w-[102.27%] sm:h-[171.29%] sm:top-[-41.42%] print:left-[0cqw] print:w-[102.27%] print:h-[171.29%] print:top-[-41.42%]"
                />
              </span>
            </div>
          )}

          {/* Christmas message to the customer, the last thing on the
              invoice (prints and saves with it, both languages). */}
          <div className="xmas-note break-inside-avoid mx-auto mt-3 mb-4 max-w-[440px] text-center sm:mt-4 sm:mb-6 sm:max-w-[560px] print:mt-[2.276cqw] print:mb-[3.4139cqw] print:max-w-[79.6586cqw]">
            <p className="xmas-note-rule text-[11px] sm:text-[14px] print:text-[1.9915cqw]" aria-hidden="true">
              <span>❅</span> <span>❆</span> <span>❅</span>
            </p>
            <p className="font-xmas-script receipt-accent leading-tight text-[34px] sm:text-[46px] print:text-[6.5434cqw]">
              <span className="font-receipt align-[0.12em] text-[24px] sm:text-[32px] print:text-[4.5519cqw]" aria-hidden="true">🎄</span> {t.xmasGreeting}
            </p>
            <p className="mt-0.5 text-[12px] font-bold sm:text-[16px] print:text-[2.276cqw]">{brand.demo ? t.xmasFromDemo : t.xmasFrom}</p>
            <p className="text-[11px] sm:text-[15px] print:text-[2.1337cqw]">{t.xmasThanks}</p>
            {brand.website && (
              <div className="mt-3 sm:mt-4 print:mt-[2.276cqw]">
                <p className="font-receipt-title receipt-accent uppercase tracking-wide text-[13px] sm:text-[18px] print:text-[2.5605cqw]">
                  <i className="fa-solid fa-utensils mr-1.5 text-[#e7961e]" aria-hidden="true"></i>
                  {t.weCater}
                </p>
                <a href={brand.website.url} target="_blank" rel="noopener noreferrer" className="inline-block mt-0.5 font-bold underline decoration-[#e7961e] decoration-2 underline-offset-4 text-[12px] sm:text-[16px] print:text-[2.276cqw] text-[#0e4452]">
                  {brand.website.label}
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Room under the invoice so the snowy town behind it shows (on
          screen and on the last printed page). */}
      <div className="xmas-town-room" aria-hidden="true"></div>
    </Layout>
  );
}

// One line of text that never wraps: a long name or phone shrinks
// its font just enough to fit the space it has (down to half size, then
// "…"). Re-fits when the space changes, e.g. rotating the phone or printing.
const FIT_MIN = 0.5;
function FitText({ children, className = "" }) {
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return undefined;
    const fit = () => {
      // Fractional widths (not the rounded clientWidth/scrollWidth), less a
      // hair, so a line that only just fits doesn't end in "…".
      inner.style.fontSize = "1em";
      const room = outer.getBoundingClientRect().width - 1;
      const needed = inner.getBoundingClientRect().width;
      if (room > 0 && needed > room) {
        // Text doesn't shrink perfectly evenly (letter shapes snap to
        // pixels), so check and step down a little more until it fits.
        let size = Math.max(FIT_MIN, Math.floor((room / needed) * 1000) / 1000);
        inner.style.fontSize = `${size}em`;
        for (let i = 0; i < 12 && size > FIT_MIN && inner.getBoundingClientRect().width > room; i++) {
          size = Math.max(FIT_MIN, Math.round((size - 0.01) * 1000) / 1000);
          inner.style.fontSize = `${size}em`;
        }
      }
    };
    fit();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
    observer?.observe(outer);
    // Printing changes the font size, not the width: watch the text too.
    observer?.observe(inner);
    const print = window.matchMedia?.("print");
    print?.addEventListener?.("change", fit);
    window.addEventListener("beforeprint", fit);
    window.addEventListener("afterprint", fit);
    // Web fonts (the title's Titan One) arrive after the first fit and are
    // wider than the stand-in font, so fit again once they're in.
    let live = true;
    document.fonts?.ready.then(() => live && fit());
    document.fonts?.addEventListener?.("loadingdone", fit);
    return () => {
      live = false;
      document.fonts?.removeEventListener?.("loadingdone", fit);
      observer?.disconnect();
      print?.removeEventListener?.("change", fit);
      window.removeEventListener("beforeprint", fit);
      window.removeEventListener("afterprint", fit);
    };
  }, [children]);
  return (
    <span ref={outerRef} className={`block flex-1 min-w-0 overflow-hidden whitespace-nowrap text-ellipsis ${className}`}>
      <span ref={innerRef}>{children}</span>
    </span>
  );
}

