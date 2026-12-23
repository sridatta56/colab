import { describe, expect, it } from "vitest";
import { addMonth, financialYear, isInstituteOpen } from "./settings";

const settings = { id: "default", commissionBps: 500, gstBps: 1800, monthlyFeePaise: 100000, graceDays: 7, updatedAt: new Date() };

describe("addMonth", () => {
  it("clamps to month end", () => {
    expect(addMonth(new Date("2027-01-31T00:00:00Z")).toISOString()).toBe("2027-02-28T00:00:00.000Z");
    expect(addMonth(new Date("2026-12-15T10:00:00Z")).toISOString()).toBe("2027-01-15T10:00:00.000Z");
  });
});

describe("financialYear", () => {
  it("rolls over on 1 April IST", () => {
    expect(financialYear(new Date("2027-03-31T18:00:00Z"))).toBe("2026-27"); // 31 Mar 23:30 IST
    expect(financialYear(new Date("2027-03-31T18:31:00Z"))).toBe("2027-28"); // 1 Apr 00:01 IST
  });
});

describe("isInstituteOpen", () => {
  const now = new Date("2026-12-14T00:00:00Z");
  it("stays open during the grace period", () => {
    expect(isInstituteOpen({ status: "ACTIVE", subscriptionPaidUntil: new Date("2026-12-10T00:00:00Z") }, settings, now)).toBe(true);
  });
  it("closes after the grace period", () => {
    expect(isInstituteOpen({ status: "ACTIVE", subscriptionPaidUntil: new Date("2026-12-01T00:00:00Z") }, settings, now)).toBe(false);
  });
  it("is closed when suspended", () => {
    expect(isInstituteOpen({ status: "SUSPENDED", subscriptionPaidUntil: new Date("2027-12-01T00:00:00Z") }, settings, now)).toBe(false);
  });
});
