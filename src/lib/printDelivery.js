import Swal from "sweetalert2";

// How the invoice's Print / Print ES + EN PDF reaches the printer.
//  - In Safari (and computers): a new tab, opened on the tap while it still
//    counts, shows the PDF with its print window.
//  - In the app added to the Home Screen: a new tab can't show a PDF made in
//    the app (it got stuck on "Preparando la factura…"), so no tab is
//    opened. When the PDF is ready, a "Print" button opens the iPhone's
//    share sheet with the PDF, and its Print option opens the real print
//    screen (with Double-sided) inside the app.
//  - Anything else: the PDF is downloaded.

export function isHomeScreenApp() {
  try {
    return window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
  } catch {
    return false;
  }
}

// The tab to show the PDF in, opened right away with a "getting ready"
// note; null in the Home Screen app (or if the browser blocked it).
export function openPrintTab(text) {
  if (isHomeScreenApp()) return null;
  const tab = window.open("", "_blank");
  try {
    tab?.document.write(
      `<title>${text}</title><body style="margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#8e0f20;color:#fff;font:600 18px system-ui,sans-serif">${text}</body>`,
    );
  } catch {
    // A tab we can't write to still gets the PDF.
  }
  return tab;
}

export async function deliverPrintPdf(pdf, fileName, tab, { duplex = false } = {}) {
  if (tab) {
    tab.location.href = pdf.output("bloburl");
    return;
  }
  if (isHomeScreenApp()) {
    const file = new File([pdf.output("blob")], fileName, { type: "application/pdf" });
    if (navigator.canShare?.({ files: [file] })) {
      await Swal.fire({
        title: "Ready to print",
        text: duplex ? "Tap Print, then Print in the menu, and turn on Double-sided." : "Tap Print, then Print in the menu.",
        icon: "success",
        theme: "dark",
        showCancelButton: true,
        confirmButtonText: "Print",
        cancelButtonText: "Close",
        // Runs right in the tap, which iPhone needs to open the share sheet.
        preConfirm: () =>
          navigator.share({ files: [file] }).catch((err) => {
            if (err?.name !== "AbortError") pdf.save(fileName);
          }),
      });
      return;
    }
  }
  pdf.save(fileName);
}
