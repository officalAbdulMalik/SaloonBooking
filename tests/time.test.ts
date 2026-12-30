import { describe, expect, it } from "vitest";
import { addDays, clock, isDate, length, longDay, money, toInstant, toLocal } from "@/lib/time";

describe("time", () => {
  it("round-trips wall-clock time through a time zone", () => {
    for (const tz of ["America/New_York", "Asia/Karachi", "Europe/London"])
      for (const date of ["2027-01-14", "2027-07-14", "2027-03-14", "2027-11-07"])
        expect(toLocal(toInstant(date, 780, tz), tz)).toEqual({ date, min: 780 });
  });
  it("accounts for summer time", () => {
    expect(toInstant("2027-03-13", 540, "America/New_York").toISOString()).toBe("2027-03-13T14:00:00.000Z");
    expect(toInstant("2027-03-14", 540, "America/New_York").toISOString()).toBe("2027-03-14T13:00:00.000Z");
  });
  it("writes times, lengths and money the way the design does", () => {
    expect(clock(780)).toBe("1:00");
    expect(clock(725)).toBe("12:05");
    expect(length(165)).toBe("2 h 45 min");
    expect(length(120)).toBe("2 h");
    expect(money(15800)).toBe("$158");
    expect(money(124050)).toBe("$1,240.50");
    expect(longDay("2027-01-14")).toBe("Thursday 14 January");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(isDate("2027-02-30")).toBe(false);
  });
});
