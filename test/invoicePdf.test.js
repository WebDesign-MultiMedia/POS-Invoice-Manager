import { describe, expect, it } from "vitest";
import { pickCut } from "../src/lib/invoicePdf.js";

// Lines of text 20px tall with 4px gaps: 0-20, 24-44, 48-68, ...
const lines = (n, from = 0) => Array.from({ length: n }, (_, i) => ({ top: from + i * 24, bottom: from + i * 24 + 20, keep: false }));
const cutsThrough = (zones, y) => zones.some((z) => z.top < y - 0.5 && z.bottom > y + 0.5);

describe("pickCut: printed pages never cut through a line or picture", () => {
  it("cuts in the gap just above the limit", () => {
    const zones = lines(20);
    const y = pickCut(zones, 1, 100);
    expect(y).toBeLessThanOrEqual(100);
    expect(cutsThrough(zones, y)).toBe(false);
    expect(y).toBeGreaterThanOrEqual(92); // the bottom of the last line that fits
  });

  it("keeps an item row (or the sign block) whole when it fits on the page", () => {
    const zones = [...lines(10), { top: 70, bottom: 140, keep: true }];
    const y = pickCut(zones, 1, 120);
    expect(y).toBeLessThanOrEqual(70);
    expect(cutsThrough(zones, y)).toBe(false);
  });

  it("splits a kept block between its lines when it's taller than the page", () => {
    const zones = [...lines(30), { top: 0, bottom: 720, keep: true }];
    const y = pickCut(zones, 1, 300);
    expect(cutsThrough(lines(30), y)).toBe(false);
    expect(y).toBeGreaterThan(250);
  });

  it("never cuts through a picture", () => {
    const zones = [...lines(3), { top: 80, bottom: 260, keep: false }];
    const y = pickCut(zones, 1, 200);
    expect(y).toBeLessThanOrEqual(80);
  });

  it("cuts at the limit only when one thing is taller than the page", () => {
    expect(pickCut([{ top: 0, bottom: 2000, keep: false }], 1, 900)).toBe(900);
  });
});

describe("Print ES + EN fits each language on one page", () => {
  it("shrinks a slightly long invoice onto one page, but not a very long one", async () => {
    const { fitsOnePage } = await import("../src/lib/invoicePdf.js");
    expect(fitsOnePage(700)).toBe(true);
    expect(fitsOnePage(1200)).toBe(true);
    expect(fitsOnePage(3000)).toBe(false);
  });
});
