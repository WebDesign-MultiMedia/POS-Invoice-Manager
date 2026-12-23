// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

const swalFire = vi.hoisted(() => vi.fn());
vi.mock("sweetalert2", () => ({ default: { fire: swalFire } }));
const { deliverPrintPdf, isHomeScreenApp, openPrintTab } = await import("../src/lib/printDelivery.js");

const fakePdf = () => ({ output: vi.fn((kind) => (kind === "blob" ? new Blob(["%PDF"], { type: "application/pdf" }) : "blob:pdf")), save: vi.fn() });
const homeScreen = (on) => {
  window.matchMedia = vi.fn(() => ({ matches: on }));
};

afterEach(() => {
  vi.restoreAllMocks();
  swalFire.mockReset();
  delete navigator.share;
  delete navigator.canShare;
});

describe("printing from Safari vs the Home Screen app", () => {
  it("in Safari opens a tab and shows the PDF there", async () => {
    homeScreen(false);
    const tab = { document: { write: vi.fn() }, location: {} };
    vi.spyOn(window, "open").mockReturnValue(tab);
    expect(openPrintTab("Preparando…")).toBe(tab);
    const pdf = fakePdf();
    await deliverPrintPdf(pdf, "x.pdf", tab);
    expect(tab.location.href).toBe("blob:pdf");
  });

  it("in the Home Screen app opens no tab and hands the PDF to the share sheet's Print", async () => {
    homeScreen(true);
    expect(isHomeScreenApp()).toBe(true);
    const open = vi.spyOn(window, "open");
    expect(openPrintTab("Preparando…")).toBeNull();
    expect(open).not.toHaveBeenCalled();

    navigator.canShare = vi.fn(() => true);
    navigator.share = vi.fn(() => Promise.resolve());
    swalFire.mockImplementation(async (opts) => {
      await opts.preConfirm();
      return { isConfirmed: true };
    });
    const pdf = fakePdf();
    await deliverPrintPdf(pdf, "invoice-1-es-en.pdf", null, { duplex: true });
    expect(swalFire.mock.calls[0][0].text).toMatch(/Double-sided/);
    const shared = navigator.share.mock.calls[0][0].files[0];
    expect(shared.name).toBe("invoice-1-es-en.pdf");
    expect(shared.type).toBe("application/pdf");
    expect(pdf.save).not.toHaveBeenCalled();
  });

  it("downloads the PDF when sharing files isn't possible", async () => {
    homeScreen(true);
    const pdf = fakePdf();
    await deliverPrintPdf(pdf, "x.pdf", null);
    expect(pdf.save).toHaveBeenCalledWith("x.pdf");
  });
});
