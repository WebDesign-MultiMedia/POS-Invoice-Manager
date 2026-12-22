import { describe, expect, it } from "vitest";
import { readWalkupLink, walkupUrl } from "../src/lib/walkupLink.js";

describe("walk-up QR pay link", () => {
  it("round-trips the signed fields through the page address", () => {
    const fields = { id: "CP-261222-101500", amt: 2000, exp: 1766400000000, name: "María", note: "2 tacos", token: "abc" };
    const url = new URL(walkupUrl(fields, "https://pos.example.com"));
    expect(url.pathname).toBe("/pay");
    expect(url.searchParams.get("walkup")).toBe("1");
    expect(readWalkupLink(url.searchParams)).toEqual(fields);
  });

  it("is null for anything that isn't a walk-up link", () => {
    expect(readWalkupLink(new URLSearchParams("id=713&amt=2000&exp=1&token=x"))).toBeNull();
    expect(readWalkupLink(new URLSearchParams("id=CP-261222-101500&amt=10&exp=1&token=x"))).toBeNull();
    expect(readWalkupLink(new URLSearchParams("id=CP-261222-101500&amt=2000&exp=1"))).toBeNull();
  });
});
