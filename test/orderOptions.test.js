import { describe, expect, it } from "vitest";
import { formatLongDate, time12Hour, toTimeInput } from "../src/lib/format.js";
import { isCatering, isSetupCatering, orderDay, orderHoliday } from "../src/lib/orderOptions.js";

describe("order form options", () => {
  it("drop-off time round-trips between the time input and the sheet", () => {
    for (const t of ["00:05", "09:30", "12:00", "14:45", "23:59"]) expect(toTimeInput(time12Hour(t))).toBe(t);
    expect(toTimeInput("2:30 pm")).toBe("14:30");
    expect(toTimeInput("")).toBe("");
    expect(toTimeInput("noon")).toBe("");
  });

  it("knows the catering types, old and new", () => {
    expect(isCatering("Catering")).toBe(true);
    expect(isCatering("Catering - Drop-off")).toBe(true);
    expect(isCatering("Delivery")).toBe(false);
    expect(isSetupCatering("Catering - Setup & pickup later")).toBe(true);
    expect(isSetupCatering("Catering - Drop-off")).toBe(false);
  });

  it("dates read with the month in words", () => {
    expect(formatLongDate("11/13/2026")).toBe("November 13, 2026");
    expect(formatLongDate("1/5/2027")).toBe("January 5, 2027");
    expect(formatLongDate("13/01/2026")).toBe("13/01/2026");
    expect(formatLongDate("")).toBe("");
  });
});

describe("orderDay", () => {
  it("uses the due date, or the old order date for older orders", () => {
    expect(orderDay({ DueDate: "11/20/2026", Date: "11/01/2026" })).toBe("11/20/2026");
    expect(orderDay({ Date: "01/10/2025" })).toBe("01/10/2025");
    expect(orderDay({})).toBe("");
  });
});

describe("orderHoliday", () => {
  it("names the holiday; regular and older orders have none", () => {
    expect(orderHoliday({ Holiday: "Christmas Eve" })).toBe("Christmas Eve");
    expect(orderHoliday({ Holiday: "Regular" })).toBe("");
    expect(orderHoliday({ Holiday: " " })).toBe("");
    expect(orderHoliday({})).toBe("");
  });
});

describe("depositOwed", () => {
  it("is the deposit asked for, less what's been paid, never more than the balance", async () => {
    const { depositOwed } = await import("../src/lib/totals.js");
    expect(depositOwed({ Cost: "1720", Deposit: "0", DepositDue: "1400" }, [])).toBe(1400);
    expect(depositOwed({ Cost: "1720", Deposit: "200", DepositDue: "1400" }, [{ Amount: "300" }])).toBe(900);
    expect(depositOwed({ Cost: "1720", Deposit: "0", DepositDue: "1400" }, [{ Amount: "1500" }])).toBe(0);
    expect(depositOwed({ Cost: "100", Deposit: "0", DepositDue: "500" }, [])).toBe(100);
    expect(depositOwed({ Cost: "1720", Deposit: "0", DepositDue: "" }, [])).toBe(0);
  });
});
